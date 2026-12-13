import test from 'node:test';
import assert from 'node:assert/strict';
import { dayPages, barLabel } from '../src/day-pages.js';

const day = i => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), runs: i % 3 === 0 ? 0 : 1 });
const daily = Array.from({ length: 90 }, (_, i) => day(i));
const active = d => d.runs > 0;

test('empty days are skipped and pages hold 25 active days, newest first', () => {
  const p0 = dayPages(daily, active);
  assert.equal(p0.total, 60);
  assert.equal(p0.pages, 3);
  assert.equal(p0.days.length, 25);
  assert.equal(p0.days.at(-1).date, daily.at(-1).date);
  assert.ok(p0.days.every(active));
  assert.deepEqual([p0.first, p0.last], [36, 60]);
  const p2 = dayPages(daily, active, 2);
  assert.equal(p2.days.length, 10);
  assert.equal(p2.days[0].date, daily[1].date);
  assert.equal(dayPages(daily, active, 9).page, 2); // clamped
  assert.deepEqual(dayPages([], active).days, []);
});

test('bar labels name the month where it changes', () => {
  const days = [{ date: '2026-11-30' }, { date: '2026-12-01' }, { date: '2026-12-03' }];
  assert.equal(barLabel(days, 2), '3');
  assert.match(barLabel(days, 1), /дек/);
  assert.match(barLabel(days, 0), /нояб/);
});
