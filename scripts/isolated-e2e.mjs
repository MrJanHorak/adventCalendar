/** Full local smoke test: no production database, credentials, or email are used. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { chromium } from 'playwright';

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function run(command, args, env) {
  const process = spawn(command, args, { env, stdio: 'inherit' });
  const [code] = await once(process, 'exit');
  if (code !== 0) throw new Error(`Command failed with exit code ${code}: ${args.join(' ')}`);
}

async function checkMobileFit(page, label) {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const sizes = await page.evaluate(() => { window.scrollTo(0, window.scrollY); return { viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }; });
    if (sizes.page > sizes.viewport) console.log('Overflow causes', await page.evaluate(() => Array.from(document.querySelectorAll('*')).filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0,18).map((e) => ({ tag: e.tagName, text: e.textContent?.slice(0, 40), cls: String(e.className).slice(0, 100), width: e.clientWidth, scroll: e.scrollWidth, right: Math.round(e.getBoundingClientRect().right) }))));
    assert.ok(sizes.page <= sizes.viewport, `${label} overflows at ${width}px: ${JSON.stringify(sizes)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function checkLegacyMigrations() {
  const database = await PGlite.create();
  const port = await availablePort();
  const server = new PGLiteSocketServer({ db: database, host: '127.0.0.1', port, maxConnections: 10 });
  try {
    await database.exec(await readFile('prisma/migrations/20251203221412_init/migration.sql', 'utf8'));
    await database.exec(`INSERT INTO "User" (id,email,password,"updatedAt") VALUES ('owner','owner@example.test','test',NOW());
      INSERT INTO "Calendar" (id,title,"shareId","userId","createdAt","updatedAt") VALUES ('calendar','Old calendar','share','owner','2025-11-15',NOW());
      INSERT INTO "CalendarEntry" (id,day,title,content,"calendarId","updatedAt") VALUES ('entry',1,'A day','**literal**','calendar',NOW());`);
    await server.start();
    const env = { ...process.env, DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable` };
    // The test itself created the exact baseline schema above, so it can safely
    // record that known baseline before exercising Prisma's normal deploy path.
    await run(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'resolve', '--applied', '20251203221412_init'], env);
    await run(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], env);
    const result = await database.query('SELECT c."seasonYear", c."timeZone", e.content, e."contentFormat" FROM "Calendar" c JOIN "CalendarEntry" e ON e."calendarId"=c.id');
    const row = result.rows[0];
    assert.equal(row.seasonYear, 2025);
    assert.equal(row.timeZone, 'UTC');
    assert.equal(row.content, '**literal**');
    assert.equal(row.contentFormat, 'plain');
    console.log('✓ Existing calendar content and migration defaults');
  } finally { await server.stop(); await database.close(); }
}

async function main() {
  await checkLegacyMigrations();
  const dbPort = await availablePort();
  let appPort = await availablePort();
  while (appPort === dbPort) appPort = await availablePort();
  const base = `http://127.0.0.1:${appPort}`;
  const env = {
    ...process.env,
    DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${dbPort}/postgres?sslmode=disable`,
    NEXTAUTH_SECRET: 'isolated-test-secret-only-123456789',
    AUTH_SECRET: 'isolated-test-secret-only-123456789',
    NEXTAUTH_URL: base,
    AUTH_URL: base,
    AUTH_TRUST_HOST: 'true',
    RESEND_API_KEY: 'test-key-not-used', RESET_EMAIL_FROM: 'test@example.test', APP_URL: base,
  };
  const database = await PGlite.create();
  const dbServer = new PGLiteSocketServer({ db: database, host: '127.0.0.1', port: dbPort, maxConnections: 30 });
  let app; let browser;
  try {
    await dbServer.start();
    await run(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], env);
    await run(process.execPath, ['node_modules/next/dist/bin/next', 'build'], env);
    app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(appPort)], { env, stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((resolve, reject) => {
      let output = '';
      app.stdout.on('data', (chunk) => { output += chunk; if (output.includes('Ready')) resolve(); });
      app.once('error', reject);
      app.once('exit', (code) => reject(new Error(`Application stopped before it was ready (${code})`)));
    });
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const owner = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await owner.addInitScript(() => localStorage.setItem('cookie-consent', 'declined'));
    const page = await owner.newPage();
    page.setDefaultTimeout(20_000);
    await page.goto(`${base}/auth/signup`);
    await page.locator('#name').fill('Test Owner');
    await page.locator('#email').fill('owner@example.test');
    await page.locator('#password').fill('A-secure-test-password');
    await page.locator('#confirmPassword').fill('A-secure-test-password');
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('heading', { name: 'My Calendars' }).waitFor();
    console.log('✓ Account signup, sign-in, and dashboard');
    const throttle = await browser.newContext();
    const throttlePage = await throttle.newPage();
    const created = await throttle.request.post(`${base}/api/register`, { data: { email: 'limit@example.test', password: 'correct-password' } });
    assert.equal(created.status(), 201);
    await throttlePage.goto(`${base}/auth/signin`);
    await throttlePage.locator('#email').fill('limit@example.test');
    await throttlePage.locator('#password').fill('wrong-password');
    for (let i = 0; i < 10; i++) {
      await throttlePage.getByRole('button', { name: 'Sign In', exact: true }).click();
      await throttlePage.getByRole('alert').waitFor();
    }
    await throttlePage.locator('#password').fill('correct-password');
    await throttlePage.getByRole('button', { name: 'Sign In', exact: true }).click();
    await throttlePage.getByRole('alert').waitFor();
    assert.match(throttlePage.url(), /auth\/signin/);
    await database.query(`UPDATE "AuthRateLimit" SET "expiresAt" = NOW() - INTERVAL '1 minute'`);
    await throttlePage.getByRole('button', { name: 'Sign In', exact: true }).click();
    await throttlePage.waitForURL('**/dashboard');
    await throttle.close();
    console.log('✓ Shared sign-in limit blocks attempts and expires');


    await page.goto(`${base}/calendar/create`);
    await page.locator('#title').fill('A Test Calendar');
    await page.getByLabel('Calendar year').fill('2025');
    await page.getByLabel('Opening time zone').fill('UTC');
    await page.getByRole('button', { name: 'Create Calendar' }).click();
    await page.waitForURL(/\/calendar\/[^/]+\/edit/);
    const calendarId = new URL(page.url()).pathname.split('/')[2];
    await page.getByRole('button', { name: 'Day 1: empty' }).click();
    await page.getByPlaceholder('Enter a title').fill('A Surprise');
    const editor = page.locator('#entry-content');
    await editor.fill('Merry Christmas\n  Second line\n\nVisit');
    await editor.evaluate((element) => { element.focus(); element.setSelectionRange(0, 15); });
    await page.getByRole('button', { name: 'Bold selected text' }).click();
    // The toolbar restores the selection on the next animation frame.
    await page.waitForTimeout(150);
    await editor.evaluate((element) => { const start = element.value.indexOf('Second line'); element.focus(); element.setSelectionRange(start, start + 11); });
    await page.getByRole('button', { name: 'Italicize selected text' }).click();
    await page.waitForTimeout(150);
    await editor.evaluate((element) => { const start = element.value.indexOf('Visit'); element.focus(); element.setSelectionRange(start, start + 5); });
    await page.locator('#inline-link').fill('https://example.com');
    await page.getByRole('button', { name: 'Add link', exact: true }).click();
    assert.equal(await editor.inputValue(), '**Merry Christmas**\n  *Second line*\n\n[Visit](https://example.com/)');
    await page.getByLabel('Font Family').selectOption('Lora');
    await page.getByRole('button', { name: 'Right', exact: true }).click();
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    assert.equal(await page.locator('[aria-label="Message preview"] strong').textContent(), 'Merry Christmas');
    assert.equal(await page.locator('[aria-label="Message preview"] em').textContent(), 'Second line');
    await checkMobileFit(page, 'Editor');
    await page.getByRole('button', { name: 'Save Entry' }).click();
    await page.getByText('1 of 25 doors ready').waitFor();
    console.log('✓ Mobile formatting toolbar, preview, alignment, and save');

    await page.getByRole('button', { name: 'Day 2: empty' }).click();
    await page.getByPlaceholder('Enter a title').fill('Unsaved change');
    await page.getByRole('button', { name: 'Day 3: empty' }).click();
    await page.getByText('Save or cancel the current entry before choosing another day.').waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await page.getByRole('dialog', { name: 'Discard unsaved changes?' }).getByRole('button', { name: 'Keep editing' }).click();
    assert.equal(await page.getByPlaceholder('Enter a title').inputValue(), 'Unsaved change');
    await page.getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await page.getByRole('dialog', { name: 'Discard unsaved changes?' }).getByRole('button', { name: 'Discard changes' }).click();
    console.log('✓ Unsaved edits require an explicit discard');

    await page.getByRole('button', { name: 'Day 1: ready' }).click();
    await page.locator('#copy-day').selectOption('2');
    await page.getByRole('button', { name: 'Copy entry' }).click();
    await page.getByPlaceholder('Enter a title').fill('Second Surprise');
    await page.getByRole('button', { name: 'Save Entry' }).click();
    await page.getByText('2 of 25 doors ready').waitFor();
    await page.getByRole('button', { name: 'Day 1: ready' }).click();
    await page.getByText('Apply this day’s formatting to other saved days').click();
    await page.getByLabel('Day 2', { exact: true }).check();
    await page.getByRole('button', { name: 'Apply to 1 day' }).click();
    await page.getByText('Formatting applied to 1 day.').waitFor();
    console.log('✓ Copy entry and apply formatting to another day');

    const previewPath = await page.getByRole('link', { name: 'Preview Calendar' }).getAttribute('href');
    const sharePath = previewPath.split('?')[0];
    const shareId = sharePath.split('/').pop();
    const guest = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await guest.addInitScript(() => localStorage.setItem('cookie-consent', 'declined'));
    const visitor = await guest.newPage();
    visitor.setDefaultTimeout(20_000);
    await visitor.goto(`${base}${sharePath}`);
    await visitor.getByRole('button', { name: 'Day 1: ready to open' }).click();
    const dialog = visitor.getByRole('dialog');
    assert.equal(await dialog.locator('strong').textContent(), 'Merry Christmas');
    assert.equal(await dialog.locator('em').textContent(), 'Second line');
    assert.match(await dialog.locator('.entry-markdown').evaluate((element) => getComputedStyle(element).fontFamily), /Lora Variable/);
    assert.ok(await visitor.evaluate(async () => (await document.fonts.load('16px "Lora Variable"')).length > 0));
    assert.equal(await dialog.getByRole('link', { name: 'Visit' }).getAttribute('href'), 'https://example.com/');
    assert.equal(await dialog.locator('.entry-markdown').evaluate((element) => getComputedStyle(element).textAlign), 'right');
    await dialog.getByRole('button', { name: 'Close entry' }).click();
    await visitor.reload();
    await visitor.getByRole('button', { name: 'Day 1: opened' }).waitFor();
    await checkMobileFit(visitor, 'Shared calendar');
    console.log('✓ Guest display, progress persistence, and mobile fit');

    const changed = await owner.request.patch(`${base}/api/calendars/${calendarId}`, { data: { seasonYear: 2099 } });
    assert.equal(changed.status(), 200);
    await visitor.reload();
    assert.equal(await visitor.getByRole('button', { name: /Day 1: opens December/ }).isDisabled(), true);
    const metadata = await guest.request.get(`${base}/api/share/${shareId}`);
    assert.equal((await metadata.text()).includes('Merry Christmas'), false);
    const forbidden = await guest.request.post(`${base}/api/share/${shareId}/open`, { data: { day: 1, preview: true } });
    assert.equal(forbidden.status(), 403);
    const unauthorizedEdit = await guest.request.patch(`${base}/api/calendars/${calendarId}`, { data: { seasonYear: 2025 } });
    assert.equal(unauthorizedEdit.status(), 401);
    await page.goto(`${base}${previewPath}`);
    await page.getByText('Owner Preview Mode').waitFor();
    await page.getByRole('button', { name: 'Day 1: ready to open' }).click();
    await page.getByRole('dialog').waitFor();
    const opened = await database.query('SELECT COUNT(*)::int AS count FROM "OpenedDoor"');
    assert.equal(opened.rows[0].count, 0);
    console.log('✓ Future-door protection and read-only owner preview');

    const unknownReset = await guest.request.post(`${base}/api/auth/forgot-password`, { data: { email: 'missing@example.test' } });
    assert.equal(unknownReset.status(), 200);
    const token = 'a'.repeat(64);
    const hash = createHash('sha256').update(token).digest('hex');
    const ownerId = (await database.query('SELECT id FROM "User" WHERE email = $1', ['owner@example.test'])).rows[0].id;
    await database.query(`INSERT INTO "PasswordReset" (id, "userId", "tokenHash", "expiresAt") VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes')`, ['reset-test', ownerId, hash]);
    const resetPage = await guest.newPage();
    await resetPage.goto(`${base}/auth/reset-password?token=${token}`);
    await resetPage.locator('#password').fill('new-secure-password');
    await resetPage.locator('#confirm').fill('new-secure-password');
    await resetPage.getByRole('button', { name: 'Update password' }).click();
    await resetPage.getByRole('status').waitFor();
    assert.equal(new URL(resetPage.url()).search, '');
    const replay = await guest.request.post(`${base}/api/auth/reset-password`, { data: { token, password: 'another-secure-password' } });
    assert.equal(replay.status(), 400);
    const previousSession = await owner.request.get(`${base}/api/auth/session`);
    assert.equal((await previousSession.json())?.user, undefined);
    await page.goto(`${base}/auth/signin`);
    await page.locator('#email').fill('owner@example.test');
    await page.locator('#password').fill('new-secure-password');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.waitForURL('**/dashboard');
    await resetPage.close();
    console.log('✓ One-use reset invalidates existing session and new password signs in');

    await page.goto(`${base}/dashboard`);
    await page.getByRole('heading', { name: 'My Calendars' }).waitFor();
    await checkMobileFit(page, 'Dashboard');
    const settingsButton = page.getByRole('button', { name: 'Account settings' });
    await settingsButton.click();
    await page.getByRole('dialog', { name: 'Account Settings' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Account Settings' }).waitFor({ state: 'hidden' });
    assert.equal(await settingsButton.evaluate((element) => element === document.activeElement), true);
    await settingsButton.click();
    const settings = page.getByRole('dialog', { name: 'Account Settings' });
    await settings.getByRole('button', { name: 'Delete Account', exact: true }).click();
    const deleteButton = settings.getByRole('button', { name: 'Delete permanently' });
    assert.equal(await deleteButton.isDisabled(), true);
    await settings.getByLabel('Type DELETE to confirm').fill('DELETE');
    await deleteButton.click();
    await page.waitForURL(`${base}/`);
    const session = await owner.request.get(`${base}/api/auth/session`);
    assert.equal((await session.json())?.user, undefined);
    const remaining = await database.query('SELECT (SELECT COUNT(*) FROM "User")::int AS users, (SELECT COUNT(*) FROM "Calendar")::int AS calendars');
    assert.equal(remaining.rows[0].users, 1);
    assert.equal(remaining.rows[0].calendars, 0);
    console.log('✓ Accessible settings, explicit account deletion, and cascade');
    await guest.close();
    await owner.close();
  } finally {
    if (browser) await browser.close();
    if (app && app.exitCode === null) { app.kill(); await once(app, 'exit'); }
    await dbServer.stop();
    await database.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
