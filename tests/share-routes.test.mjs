import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

async function loadRoute(path, mocks) {
  const compile = (file) => ts.transpile(readFileSync(new URL(file, import.meta.url), 'utf8'), { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
  const context = vm.createContext({ console, Intl, Date });
  const season = new vm.SourceTextModule(compile('../src/lib/calendar-season.ts'), { context });
  const route = new vm.SourceTextModule(compile(path), { context });
  await route.link(async (specifier) => {
    if (specifier === '@/lib/calendar-season') return season;
    const exports = mocks[specifier];
    if (!exports) throw new Error(`Unexpected import: ${specifier}`);
    return new vm.SyntheticModule(Object.keys(exports), function () { for (const [key, value] of Object.entries(exports)) this.setExport(key, value); }, { context });
  });
  await route.evaluate();
  return route.namespace;
}
const response = { json: (body, options = {}) => ({ body, status: options.status || 200 }) };
const params = Promise.resolve({ shareId: 'secret' });
const calendar = { id: 'calendar', userId: 'owner', seasonYear: 2099, timeZone: 'UTC', entries: [{ day: 1 }], user: { name: 'Creator' } };

test('shared metadata never sends future entry content or owner id', async () => {
  const prisma = { calendar: { findUnique: async (query) => { assert.deepEqual(Object.keys(query.include.entries.select), ['day']); return calendar; } } };
  const api = await loadRoute('../src/app/api/share/[shareId]/route.ts', { 'next/server': { NextResponse: response }, '@/lib/auth': { auth: async () => null }, '@/lib/prisma': { prisma } });
  const res = await api.GET({ nextUrl: new URL('https://example.com') }, { params });
  assert.equal(res.body.entries[0].available, false);
  assert.equal(res.body.entries[0].title, undefined);
  assert.equal(res.body.userId, undefined);
});

test('only the owner can preview early, and preview never records progress', async () => {
  let currentUser = 'visitor';
  let records = 0;
  const prisma = {
    calendar: { findUnique: async () => calendar },
    calendarEntry: { findUnique: async () => ({ day: 1, content: 'surprise' }) },
    openedDoor: { findFirst: async () => null, create: async () => { records++; } },
  };
  const api = await loadRoute('../src/app/api/share/[shareId]/open/route.ts', { 'next/server': { NextResponse: response }, '@/lib/auth': { auth: async () => ({ user: { id: currentUser } }) }, '@/lib/prisma': { prisma } });
  const req = { json: async () => ({ day: 1, preview: true, force: true }) };
  assert.equal((await api.POST(req, { params })).status, 403);
  currentUser = 'owner';
  const res = await api.POST(req, { params });
  assert.equal(res.body.entry.content, 'surprise');
  assert.equal(records, 0);
});
