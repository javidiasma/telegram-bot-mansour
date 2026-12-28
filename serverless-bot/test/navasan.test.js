import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDollar } from '../tgcloud/lib/format.js';
import { fetchRate, parseDayRates } from '../tgcloud/lib/sources/navasan.js';

const PAGE = `<!doctype html><html><head><title>نرخ دلار &amp; ارز</title>
<style>.a{content:"آخرین نرخ 111,111"}</style><script>var x = "<b>آخرین نرخ</b> 999,999";</script></head><body>
<!-- آخرین نرخ 222,222 -->
<div><span>آخرین نرخ</span>&nbsp;<b>۲۶۵,۴۰۰</b></div><div>-0.45 %</div><div>ساعت ۱۲:۵۲</div>
<ul><li>بیشترین<b>۲۶۶,۰۰۰</b></li><li>کمترین<b>۲۶۴,۱۰۰</b></li><li>شروع بازار<b>265000</b></li></ul></body></html>`;
const NOW = Date.UTC(2026, 11, 28, 9, 30);
const answer = (status, body) => async (url) => ({
  status, url, text: async () => body, json: async () => JSON.parse(body),
});

test('reads the labelled values and ignores scripts, styles and comments', () => {
  const rate = parseDayRates(PAGE);
  assert.deepEqual([rate.price, rate.changePct, rate.updated, rate.high, rate.low, rate.open],
    [265400, -0.45, '12:52', 266000, 264100, 265000]);
});

test('falls back to the last table row that has a time', () => {
  const rate = parseDayRates('<table><tr><th>ساعت</th><th>قیمت</th></tr><tr><td>10:00</td><td>261,000</td></tr>'
    + '<tr><td>۱۱:۳۰</td><td>۲۶۲,۵۰۰</td><td>+0.2%</td></tr><tr><td>جمع</td><td>999,999</td></tr></table>');
  assert.equal(rate.price, 262500);
});

test('message text', () => {
  assert.equal(formatDollar(parseDayRates(PAGE), NOW), [
    '💵 <b>قیمت دلار تهران (فروش)</b>', '📅 دوشنبه ۷ دی ۱۴۰۵', '', '💰 <b>۲۶۵,۴۰۰</b> تومان',
    '🔻 تغییر: \u200e-۰.۴۵٪', '📈 بیشترین امروز: ۲۶۶,۰۰۰', '📉 کمترین امروز: ۲۶۴,۱۰۰',
    '🕒 آخرین بروزرسانی: ۱۲:۵۲', '', 'منبع: navasan.net',
  ].join('\n'));
});

test('a page without a price is described in the error', async () => {
  const page = '<title>Just a moment...</title><p>Checking your browser</p>';
  await assert.rejects(fetchRate(answer(200, page)), (e) => {
    assert.match(e.message, /^قیمت دلار در سایت navasan\.net پیدا نشد/);
    assert.match(e.message, /کد 200، آدرس https:\/\/www\.navasan\.net\/dayRates\.php\?item=usd_sell/);
    assert.match(e.message, /عنوان «Just a moment\.\.\.»/);
    assert.match(e.message, /Checking your browser»$/);
    return true;
  });
  assert.throws(() => parseDayRates('<b>آخرین نرخ</b> 0'), /پیدا نشد/);
});

test('official API', async () => {
  const options = { apiKey: 'k&1', apiUrl: 'http://api.example/latest/' };
  const body = JSON.stringify({ usd_sell: { value: '265400', change: -300, date: '1405-10-07 12:52:10' } });
  const rate = await fetchRate(answer(200, body), options);
  assert.deepEqual([rate.price, rate.changeAbs, rate.updated], [265400, -300, '12:52']);
  await assert.rejects(fetchRate(answer(200, '{}'), options), /برنگرداند/);
  // the key must not reach the error message, which is sent to the admins
  await assert.rejects(fetchRate(answer(403, ''), options), { message: 'HTTP 403 (http://api.example/latest/)' });
});
