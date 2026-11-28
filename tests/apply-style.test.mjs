import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

async function setup({ user = 'owner', owner = 'owner', sourceExists = true, targetDays = [2, 3] } = {}) {
  let update;
  const source = { day: 1, title: 'private message', content: 'keep private', imageUrl: 'https://example.com/image.png', fontFamily: 'Inter', textColor: '#000000', isPoem: true };
  const tx = { calendarEntry: {
    findUnique: async () => sourceExists ? source : null,
    findMany: async () => targetDays.map((day) => ({ day })),
    updateMany: async (args) => { update = args; return { count: targetDays.length }; },
  } };
  const mocks = {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/auth': { auth: async () => user ? { user: { id: user } } : null },
    '@/lib/prisma': { prisma: { calendar: { findUnique: async () => ({ userId: owner }) }, $transaction: async (callback) => callback(tx) } },
  };
  const code = readFileSync(new URL('../src/app/api/calendars/[id]/apply-entry-style/route.ts', import.meta.url), 'utf8');
  const context = vm.createContext({ console });
  const routeModule = new vm.SourceTextModule(ts.transpile(code, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }), { context });
  await routeModule.link(async (name) => {
    const values = mocks[name];
    if (!values) throw new Error(`Unexpected import ${name}`);
    return new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
  });
  await routeModule.evaluate();
  return { post: (body) => routeModule.namespace.POST({ json: async () => body }, { params: Promise.resolve({ id: 'calendar' }) }), update: () => update };
}

test('formatting updates require the calendar owner and valid distinct days', async () => {
  const visitor = await setup({ user: 'visitor' });
  assert.equal((await visitor.post({ sourceDay: 1, targetDays: [2] })).status, 403);
  assert.equal(visitor.update(), undefined);
  const owner = await setup();
  assert.equal((await owner.post({ sourceDay: 1, targetDays: [2, 2] })).status, 400);
  assert.equal((await owner.post({ sourceDay: 1, targetDays: [1] })).status, 400);
  assert.equal(owner.update(), undefined);
});

test('only formatting is applied and only when all targets exist', async () => {
  const missing = await setup({ targetDays: [2] });
  assert.equal((await missing.post({ sourceDay: 1, targetDays: [2, 3] })).status, 400);
  assert.equal(missing.update(), undefined);
  const owner = await setup();
  const response = await owner.post({ sourceDay: 1, targetDays: [2, 3] });
  assert.equal(response.status, 200);
  assert.equal(response.body.updated, 2);
  assert.equal(owner.update().data.fontFamily, 'Inter');
  assert.equal(owner.update().data.isPoem, true);
  assert.equal('title' in owner.update().data, false);
  assert.equal('content' in owner.update().data, false);
  assert.equal('contentFormat' in owner.update().data, false);
  assert.equal('imageUrl' in owner.update().data, false);
  assert.equal('decorationType' in owner.update().data, false);
});
