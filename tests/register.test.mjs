import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

async function setup() {
  const context = vm.createContext({ console, Buffer });
  let saved;
  const mocks = {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
    '@/lib/prisma': { prisma: { user: { findUnique: async () => null, create: async ({ data }) => { saved = data; return { id: 'user' }; } } } },
    bcryptjs: { default: { hash: async () => 'hashed' } },
  };
  const source = readFileSync(new URL('../src/app/api/register/route.ts', import.meta.url), 'utf8');
  const compiled = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
  const route = new vm.SourceTextModule(compiled, { context });
  await route.link(async (specifier) => {
    const values = mocks[specifier];
    if (!values) throw new Error(`Unexpected import: ${specifier}`);
    return new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
  });
  await route.evaluate();
  return { post: (body) => route.namespace.POST({ json: async () => body }), saved: () => saved };
}

test('registration validates input on the server and accounts for bcrypt byte limit', async () => {
  const api = await setup();
  assert.equal((await api.post({ email: 'bad', password: 'longpassword' })).status, 400);
  assert.equal((await api.post({ email: 'a@example.com', password: 'short' })).status, 400);
  assert.equal((await api.post({ email: 'a@example.com', password: '😀'.repeat(19) })).status, 400);
  assert.equal((await api.post({ email: 'a@example.com', password: 'longpassword', name: { invalid: true } })).status, 400);
  assert.equal(api.saved(), undefined);
});

test('registration trims names and email, and stores a hash', async () => {
  const api = await setup();
  const result = await api.post({ email: '  a@example.com  ', name: '  Alex ', password: 'longpassword' });
  assert.equal(result.status, 201);
  assert.equal(api.saved().email, 'a@example.com');
  assert.equal(api.saved().name, 'Alex');
  assert.equal(api.saved().password, 'hashed');
});
