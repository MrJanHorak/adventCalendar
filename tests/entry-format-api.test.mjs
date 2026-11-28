import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

async function setup() {
  let created;
  const mocks = {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/auth': { auth: async () => ({ user: { id: 'owner' } }) },
    '@/lib/prisma': { prisma: { calendar: { findUnique: async () => ({ userId: 'owner' }) }, calendarEntry: { create: async ({ data }) => { created = data; return data; } } } },
    '@/lib/safe-urls': { isSafeWebUrl: () => true, isSafeVideoUrl: () => true },
  };
  const code = readFileSync(new URL('../src/app/api/calendars/[id]/entries/route.ts', import.meta.url), 'utf8');
  const context = vm.createContext({ console });
  const route = new vm.SourceTextModule(ts.transpile(code, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }), { context });
  await route.link(async (name) => {
    const values = mocks[name];
    if (!values) throw new Error(`Unexpected import ${name}`);
    return new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
  });
  await route.evaluate();
  return { post: (body) => route.namespace.POST({ json: async () => body }, { params: Promise.resolve({ id: 'calendar' }) }), created: () => created };
}

test('new entry API preserves compatibility and accepts explicit formatted text', async () => {
  const api = await setup();
  const base = { day: 1, title: 'Day one', content: '**hello**' };
  assert.equal((await api.post(base)).status, 201);
  assert.equal(api.created().contentFormat, 'plain');
  assert.equal((await api.post({ ...base, contentFormat: 'markdown' })).status, 201);
  assert.equal(api.created().contentFormat, 'markdown');
  assert.equal((await api.post({ ...base, contentFormat: 'html' })).status, 400);
});

test('updates change text format only when explicitly requested', async () => {
  let updated;
  const mocks = {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/auth': { auth: async () => ({ user: { id: 'owner' } }) },
    '@/lib/prisma': { prisma: { calendarEntry: {
      findUnique: async () => ({ calendar: { userId: 'owner' } }),
      update: async ({ data }) => { updated = data; return data; },
    } } },
    '@/lib/safe-urls': { isSafeWebUrl: () => true, isSafeVideoUrl: () => true },
  };
  const code = readFileSync(new URL('../src/app/api/calendars/[id]/entries/[entryId]/route.ts', import.meta.url), 'utf8');
  const context = vm.createContext({ console });
  const route = new vm.SourceTextModule(ts.transpile(code, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }), { context });
  await route.link(async (name) => {
    const values = mocks[name];
    if (!values) throw new Error(`Unexpected import ${name}`);
    return new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
  });
  await route.evaluate();
  const patch = (body) => route.namespace.PATCH({ json: async () => body }, { params: Promise.resolve({ id: 'calendar', entryId: 'entry' }) });
  assert.equal((await patch({ title: 'Changed' })).status, 200);
  assert.equal('contentFormat' in updated, false);
  assert.equal((await patch({ contentFormat: 'markdown' })).status, 200);
  assert.equal(updated.contentFormat, 'markdown');
  assert.equal((await patch({ contentFormat: 'html' })).status, 400);
});
