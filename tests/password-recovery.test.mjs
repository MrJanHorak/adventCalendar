import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

async function setup({ user = { id: 'user-id', email: 'owner@example.test' }, fail = false } = {}) {
  let saved; let sent;
  const context = vm.createContext({ console, URL, Date, process: { env: { APP_URL: 'https://calendar.example', RESEND_API_KEY: 'test-key', RESET_EMAIL_FROM: 'test@example.test' } }, fetch: async (url, options) => { if (fail) throw new Error('offline'); sent = { url, ...JSON.parse(options.body) }; return { ok: true }; } });
  const mocks = {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/prisma': { prisma: { user: { findUnique: async () => user }, passwordReset: { upsert: async (args) => { saved = args; } } } },
    '@/lib/auth-security': { hashValue: (value) => `hash:${value}`, makeResetToken: () => 'secret-token', trustedClientIp: () => null, withinRateLimit: async () => true },
  };
  const source = readFileSync(new URL('../src/app/api/auth/forgot-password/route.ts', import.meta.url), 'utf8');
  const compiled = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
  const route = new vm.SourceTextModule(compiled, { context });
  await route.link(async (name) => { const values = mocks[name]; if (!values) throw new Error(name); return new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context }); });
  await route.evaluate();
  return { post: (email) => route.namespace.POST({ json: async () => ({ email }) }), saved: () => saved, sent: () => sent };
}

test('recovery sends a configured-origin link and stores only a token hash', async () => {
  const api = await setup();
  const response = await api.post('owner@example.test');
  assert.equal(response.status, 200);
  assert.equal(api.saved().create.tokenHash, 'hash:secret-token');
  assert.match(api.sent().text, /https:\/\/calendar\.example\/auth\/reset-password\?token=secret-token/);
  assert.equal(api.sent().to[0], 'owner@example.test');
});

test('recovery gives the same response for absent users and mail failures', async () => {
  const missing = await setup({ user: null });
  const failed = await setup({ fail: true });
  const first = await missing.post('missing@example.test');
  const second = await failed.post('owner@example.test');
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.body.message, second.body.message);
  assert.equal(missing.sent(), undefined);
});
