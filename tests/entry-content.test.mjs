import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Compile the actual component and its local URL validator, keeping dependencies real.
const toModule = (source, jsx) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: jsx ? ts.JsxEmit.ReactJSX : undefined } }).outputText;
const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const safeUrls = dataUrl(toModule(readFileSync(new URL('../src/lib/safe-urls.ts', import.meta.url), 'utf8')));
let code = toModule(readFileSync(new URL('../src/components/EntryContent.tsx', import.meta.url), 'utf8'), true);
for (const [name, resolved] of [
  ['react/jsx-runtime', import.meta.resolve('react/jsx-runtime')],
  ['react-markdown', import.meta.resolve('react-markdown')],
  ['remark-breaks', import.meta.resolve('remark-breaks')],
  ['@/lib/safe-urls', safeUrls],
]) code = code.replaceAll(`from "${name}"`, `from "${resolved}"`).replaceAll(`from '${name}'`, `from '${resolved}'`);
const { default: EntryContent } = await import(dataUrl(code));
const render = (content, format) => renderToStaticMarkup(React.createElement(EntryContent, { content, format }));

test('legacy plain text remains literal', () => {
  const html = render('**bold** [link](https://example.com)\nsecond line', 'plain');
  assert.match(html, /\*\*bold\*\*/);
  assert.doesNotMatch(html, /<strong>|<a /);
  assert.match(html, /\nsecond line/);
});

test('formatted text renders emphasis, line breaks and safe links', () => {
  const html = render('**bold** and *italic*\n[Visit](https://example.com)', 'markdown');
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<br\s*\/>/);
  assert.doesNotMatch(html, /<br\s*\/>\n/);
  assert.match(html, /href="https:\/\/example\.com"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('formatted text does not render executable HTML or unsafe links', () => {
  const html = render('<script>alert(1)</script> [bad](javascript:alert\u00281\u0029) [data](data:text/html,hi)', 'markdown');
  assert.doesNotMatch(html, /<script|href="javascript:|href="data:/i);
});

test('formatted poetry keeps line indentation without adding extra breaks', () => {
  const html = render('First line\n  Indented line\n\nNext stanza', 'markdown');
  assert.match(html, /<br\s*\/>\u00a0\u00a0Indented line/);
  assert.match(html, /<p>Next stanza<\/p>/);
});
