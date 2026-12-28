import assert from 'node:assert/strict';
import test from 'node:test';
import { formatFlights, statusFa } from '../tgcloud/lib/format.js';
import { fetchDepartures, parseDepartures } from '../tgcloud/lib/sources/fr24.js';
import { length } from '../tgcloud/lib/text.js';

const NOW = Date.UTC(2026, 11, 28, 6, 30);                 // 10:00 in Tehran
const at = (minutes) => NOW / 1000 + minutes * 60;

function flight(number, sched, { est, real, generic = 'scheduled', gate = null, city = 'Istanbul' } = {}) {
  return { flight: {
    identification: { number: { default: number }, callsign: null },
    status: { generic: { status: { text: generic } } },
    airline: { name: 'Iran Air' },
    airport: { origin: { info: { terminal: '1', gate } }, destination: { name: 'X', position: { region: { city } } } },
    time: { scheduled: { departure: sched }, estimated: { departure: est ?? null }, real: { departure: real ?? null } },
  } };
}
const wrap = (data) => ({ result: { response: { airport: { pluginData: { schedule: { departures: { data } } } } } } });
const parse = (...items) => parseDepartures(wrap(items), NOW);

test('keeps flights from 1 hour ago to 24 hours ahead, sorted by time', () => {
  const list = parse(flight('C', at(24 * 60)), flight('X', at(24 * 60 + 1)), flight('A', at(-60)),
    flight('Y', at(-61)), flight('B', at(5)), { flight: null }, null);
  assert.deepEqual(list.map((f) => f.flight), ['A', 'B', 'C']);
  assert.equal(list[1].time, '10:05');
  assert.equal(list[1].date, '2026-12-28');
});

test('status, with the 15-minute delay rule', () => {
  const status = (options) => parse(flight('A', at(30), options))[0].status;
  assert.equal(status({}), 'Scheduled');
  assert.equal(status({ est: at(44) }), 'On Time');
  assert.equal(status({ est: at(45) }), 'Delayed');
  assert.equal(status({ real: at(31) }), 'Departed');
  assert.equal(status({ generic: 'canceled' }), 'Cancelled');
  assert.equal(status({ generic: 'diverted' }), 'Diverted');
});

test('the request matches the Python bot; blocked and unreadable answers give Persian errors', async () => {
  let call;
  const answer = (status, json) => async (url, options) => { call = { url, options }; return { status, json }; };
  assert.deepEqual(await fetchDepartures(answer(200, async () => wrap([])), NOW), []);
  assert.equal(decodeURIComponent(call.url), 'https://api.flightradar24.com/common/v1/airport.json?code=ika'
    + '&plugin[]=schedule&plugin-setting[schedule][mode]=departures'
    + `&plugin-setting[schedule][timestamp]=${at(-60)}&page=1&limit=100`);
  assert.equal(call.options.headers.Referer, 'https://www.flightradar24.com/');
  for (const code of [401, 402, 403, 429, 451]) {
    await assert.rejects(fetchDepartures(answer(code), NOW), { message: `Flightradar24 درخواست این سرور را رد کرد (کد ${code}).` });
  }
  await assert.rejects(fetchDepartures(answer(500), NOW), /HTTP 500/);
  await assert.rejects(fetchDepartures(answer(200, async () => JSON.parse('<')), NOW), /قابل خواندن نبود/);
  await assert.rejects(fetchDepartures(answer(200, async () => ({ errors: {} })), NOW), /دریافت نشد/);
});

test('message text', () => {
  const list = parse(flight('IR713', at(30), { est: at(60), gate: '12', city: 'A & B' }), flight('W5 1', at(90)));
  assert.equal(formatFlights(list, NOW, { source: 'Flightradar24', max: 12, signature: '@ch' }), [
    '✈️ <b>پروازهای خروجی فرودگاه امام خمینی (IKA)</b>',
    '📅 دوشنبه ۷ دی ۱۴۰۵',
    '',
    '⏳ <b><s>10:30</s> 11:00</b> | IR713 | Iran Air | A &amp; B',
    '      تأخیر · گیت ۱۲',
    '🕒 <b>11:30</b> | W5 1 | Iran Air | Istanbul',
    '      طبق برنامه',
    '',
    'منبع: Flightradar24',
    '',
    '@ch',
  ].join('\n'));
  assert.match(formatFlights([], NOW, { source: 'x', max: 12 }), /ثبت نشده است\.$/);
});

test('at most 12 flights, and never too long for Telegram', () => {
  const many = parse(...Array.from({ length: 20 }, (_, i) => flight(`F${i}`, at(i))));
  const text = formatFlights(many, NOW, { source: 's', max: 12 });
  assert.equal(text.match(/Istanbul/g).length, 12);
  assert.match(text, /… و ۸ پرواز دیگر/);
  const long = parse(...Array.from({ length: 12 }, (_, i) => flight(`F${i}`, at(i), { city: 'z'.repeat(600) })));
  const trimmed = formatFlights(long, NOW, { source: 's', max: 12 });
  assert.ok(length(trimmed) < 4096);
  assert.match(trimmed, /… و ۷ پرواز دیگر/);
});

test('status translation', () => {
  assert.equal(statusFa('Delayed - Wait for Announce'), 'تأخیر - منتظر اعلام بعدی');
  assert.equal(statusFa('Something new'), 'Something new');
});
