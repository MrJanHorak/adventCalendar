import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source = readFileSync(new URL('../src/lib/safe-urls.ts', import.meta.url), 'utf8');
const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
const { isSafeVideoUrl, isSafeWebUrl } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
test('links accept web URLs and reject executable or malformed URLs', () => {
  assert.equal(isSafeWebUrl('https://example.com/test'), true);
  assert.equal(isSafeWebUrl('javascript:alert(1)'), false);
  assert.equal(isSafeWebUrl('data:text/html,x'), false);
  assert.equal(isSafeWebUrl('not a URL'), false);
});
test('only supported, exact video embed hosts can be embedded', () => {
  assert.equal(isSafeVideoUrl('https://www.youtube.com/embed/abc-123'), true);
  assert.equal(isSafeVideoUrl('https://player.vimeo.com/video/12345'), true);
  assert.equal(isSafeVideoUrl('https://www.youtube.com.evil.test/embed/abc'), false);
  assert.equal(isSafeVideoUrl('javascript:alert(1)'), false);
});
