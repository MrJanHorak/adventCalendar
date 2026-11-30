/** Security checks against a disposable local PostgreSQL-compatible database. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

async function port() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const value = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return value;
}
async function run(args, env) {
  const child = spawn(process.execPath, args, { env, stdio: 'inherit' });
  const [code] = await once(child, 'exit');
  if (code !== 0) throw new Error(`Command failed: ${args.join(' ')}`);
}
const dbPort = await port();
let appPort = await port();
while (appPort === dbPort) appPort = await port();
const base = `http://127.0.0.1:${appPort}`;
const env = { ...process.env, DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${dbPort}/postgres?sslmode=disable`, NEXTAUTH_SECRET: 'test-secret-123456789012345678901', AUTH_SECRET: 'test-secret-123456789012345678901', NEXTAUTH_URL: base, AUTH_URL: base, APP_URL: base, AUTH_TRUST_HOST: 'true', RESEND_API_KEY: 'test-not-used', RESET_EMAIL_FROM: 'test@example.test' };
const database = await PGlite.create();
const server = new PGLiteSocketServer({ db: database, host: '127.0.0.1', port: dbPort, maxConnections: 30 });
let app;
try {
  await server.start();
  await run(['node_modules/prisma/build/index.js', 'migrate', 'deploy'], env);
  await run(['node_modules/next/dist/bin/next', 'build'], env);
  app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(appPort)], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    app.stdout.on('data', (data) => { if (data.toString().includes('Ready')) resolve(); });
    app.once('exit', (code) => reject(new Error(`App exited ${code}`)));
  });
  const post = (url, body, options = {}) => fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...options });
  assert.equal((await post('/api/register', { email: 'owner@example.test', password: 'original-password' })).status, 201);
  async function login(password) {
    const csrf = await fetch(`${base}/api/auth/csrf`);
    const csrfCookie = csrf.headers.getSetCookie().map((v) => v.split(';')[0]).join('; ');
    const { csrfToken } = await csrf.json();
    const result = await fetch(`${base}/api/auth/callback/credentials`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: csrfCookie }, body: new URLSearchParams({ csrfToken, email: 'owner@example.test', password, callbackUrl: `${base}/dashboard` }) });
    return result.headers.getSetCookie().map((v) => v.split(';')[0]).filter((v) => v.startsWith('authjs.session-token=')).join('; ');
  }
  const originalSession = await login('original-password');
  assert.ok(originalSession, 'successful sign-in creates a session');
  const generic = await post('/api/auth/forgot-password', { email: 'missing@example.test' });
  assert.equal(generic.status, 200);
  const token = 'a'.repeat(64);
  const hash = createHash('sha256').update(token).digest('hex');
  const id = (await database.query('SELECT id FROM "User" WHERE email = $1', ['owner@example.test'])).rows[0].id;
  await database.query(`INSERT INTO "PasswordReset" (id, "userId", "tokenHash", "expiresAt") VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes')`, ['reset', id, hash]);
  await database.query(`UPDATE "PasswordReset" SET "expiresAt" = NOW() - INTERVAL '1 minute' WHERE id = 'reset'`);
  assert.equal((await post('/api/auth/reset-password', { token, password: 'new-secure-password' })).status, 400, 'expired link rejected');
  await database.query(`UPDATE "PasswordReset" SET "expiresAt" = NOW() + INTERVAL '30 minutes' WHERE id = 'reset'`);
  const simultaneous = await Promise.all([post('/api/auth/reset-password', { token, password: 'new-secure-password' }), post('/api/auth/reset-password', { token, password: 'new-secure-password' })]);
  assert.deepEqual(simultaneous.map((r) => r.status).sort(), [200, 400], 'concurrent reset is consumed exactly once');
  assert.equal((await post('/api/auth/reset-password', { token, password: 'new-secure-password' })).status, 400);
  const session = await fetch(`${base}/api/auth/session`, { headers: { cookie: originalSession } });
  assert.equal((await session.json())?.user, undefined, 'old session invalidated');
  assert.ok(await login('new-secure-password'), 'new password works');
  console.log('✓ Reset is single-use, invalidates the old session, and permits the new password');
  await database.query('DELETE FROM "AuthRateLimit"');
  for (let i = 0; i < 10; i++) assert.equal(await login('incorrect-password'), '');
  assert.equal(await login('new-secure-password'), '', 'account is limited after ten attempts');
  await database.query(`UPDATE "AuthRateLimit" SET "expiresAt" = NOW() - INTERVAL '1 minute'`);
  assert.ok(await login('new-secure-password'), 'limit expires');
  console.log('✓ Database-backed sign-in limit is enforced and expires');
} finally {
  if (app && app.exitCode === null) { app.kill(); await once(app, 'exit'); }
  await server.stop();
  await database.close();
}
