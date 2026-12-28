import assert from 'node:assert/strict';
import test from 'node:test';
import { dueRunKey, isFinished, nextRun } from '../tgcloud/lib/schedule.js';

/** A Tehran wall-clock time in December 2026, as UTC milliseconds. */
const tehran = (day, hour, minute, second = 0) => Date.UTC(2026, 11, day, hour, minute, second) - 210 * 60_000;
const job = (time, more = {}) => ({ time, enabled: true, ...more });

test('due from the chosen minute until 60 minutes later', () => {
  assert.equal(dueRunKey(job('10:00'), tehran(28, 9, 59, 59)), null);
  assert.equal(dueRunKey(job('10:00'), tehran(28, 10, 0)), '2026-12-28 10:00');
  assert.equal(dueRunKey(job('10:00'), tehran(28, 11, 0)), '2026-12-28 10:00');
  assert.equal(dueRunKey(job('10:00'), tehran(28, 11, 0, 1)), null);
});

test('around midnight the run belongs to the day it was planned for', () => {
  assert.equal(dueRunKey(job('23:58'), tehran(28, 23, 55)), null);
  assert.equal(dueRunKey(job('23:58'), tehran(29, 0, 0)), '2026-12-28 23:58');
  assert.equal(dueRunKey(job('23:58'), tehran(29, 0, 59)), null);
  assert.equal(dueRunKey(job('00:00'), tehran(29, 0, 0)), '2026-12-29 00:00');
  assert.equal(dueRunKey(job('00:00'), tehran(28, 23, 59)), null);
});

test('one run per day and chosen time, at most two tries', () => {
  const key = '2026-12-28 10:00';
  assert.equal(isFinished({}, key), false);
  assert.equal(isFinished({ auto_key: key, auto_tries: 1, auto_ok: true }, key), true);
  assert.equal(isFinished({ auto_key: key, auto_tries: 1, auto_ok: false }, key), false);
  assert.equal(isFinished({ auto_key: key, auto_tries: 2, auto_ok: false }, key), true);
  assert.equal(isFinished({ auto_key: key, auto_tries: 2, auto_ok: true }, '2026-12-29 10:00'), false);
  assert.equal(isFinished({ auto_key: key, auto_tries: 2, auto_ok: true }, '2026-12-28 10:30'), false);
});

test('next run text', () => {
  assert.equal(nextRun(job('10:00'), tehran(28, 9, 0)), 'امروز ساعت ۱۰:۰۰');
  assert.equal(nextRun(job('10:00'), tehran(28, 10, 0)), 'فردا ساعت ۱۰:۰۰');
  assert.equal(nextRun(job('10:00', { enabled: false }), tehran(28, 9, 0)), '—');
});
