import assert from 'node:assert/strict';
import test from 'node:test';
import { fmtNum, jalaliDate, toEn, toFa, toJalali } from '../tgcloud/lib/persian.js';

test('Jalali dates', () => {
  assert.deepEqual(toJalali(2026, 12, 28), [1405, 10, 7]);
  assert.deepEqual(toJalali(2026, 3, 20), [1404, 12, 29]);
  assert.deepEqual(toJalali(2026, 3, 21), [1405, 1, 1]);
  assert.deepEqual(toJalali(2025, 3, 20), [1403, 12, 30]);     // leap year
  assert.deepEqual(toJalali(2024, 2, 29), [1402, 12, 10]);
});

test('the date text uses the Tehran day, not the UTC day', () => {
  assert.equal(jalaliDate(Date.UTC(2026, 11, 28, 9, 0)), 'دوشنبه ۷ دی ۱۴۰۵');
  assert.equal(jalaliDate(Date.UTC(2026, 11, 28, 20, 29)), 'دوشنبه ۷ دی ۱۴۰۵');
  assert.equal(jalaliDate(Date.UTC(2026, 11, 28, 20, 30)), 'سه‌شنبه ۸ دی ۱۴۰۵');
});

test('Persian digits and numbers', () => {
  assert.equal(toFa('10:05 a'), '۱۰:۰۵ a');
  assert.equal(toEn('۲۱:۰۰ ٣٤٥'), '21:00 345');
  assert.equal(fmtNum(265400), '۲۶۵,۴۰۰');
  assert.equal(fmtNum(999), '۹۹۹');
  assert.equal(fmtNum(1234567.5), '۱,۲۳۴,۵۶۷.۵۰');
});
