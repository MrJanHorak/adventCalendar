import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Load the same TypeScript module used by the route handlers without a test runtime dependency.
const source = readFileSync(new URL('../src/lib/calendar-season.ts', import.meta.url), 'utf8');
const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
const { isDoorAvailable, validSeason } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('doors unlock on their date and stay available after the season', () => {
  assert.equal(isDoorAvailable(2026, 'UTC', 1, new Date('2026-11-30T23:59:59Z')), false);
  assert.equal(isDoorAvailable(2026, 'UTC', 1, new Date('2026-12-01T00:00:00Z')), true);
  assert.equal(isDoorAvailable(2026, 'UTC', 2, new Date('2026-12-01T23:59:59Z')), false);
  assert.equal(isDoorAvailable(2026, 'UTC', 25, new Date('2027-01-01T00:00:00Z')), true);
});

test('midnight follows the calendar time zone', () => {
  assert.equal(isDoorAvailable(2026, 'America/New_York', 1, new Date('2026-12-01T04:59:59Z')), false);
  assert.equal(isDoorAvailable(2026, 'America/New_York', 1, new Date('2026-12-01T05:00:00Z')), true);
  assert.equal(isDoorAvailable(2026, 'Pacific/Kiritimati', 1, new Date('2026-11-30T10:00:00Z')), true);
});

test('invalid days, years and zones are rejected', () => {
  assert.equal(isDoorAvailable(2026, 'UTC', 1.5), false);
  assert.equal(isDoorAvailable(2026, 'UTC', 26), false);
  assert.equal(validSeason(2026, 'America/New_York'), true);
  assert.equal(validSeason(2026, 'not-a-zone'), false);
  assert.equal(validSeason('2026', 'UTC'), false);
});
