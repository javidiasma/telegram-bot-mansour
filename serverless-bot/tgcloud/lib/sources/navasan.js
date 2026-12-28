// Dollar rate from navasan.net.
//
// The home page contains placeholder numbers that JavaScript replaces later, so the daily archive page
// (dayRates.php?item=usd_sell) is read instead: it has the real prices in plain HTML.
// If NAVASAN_API_KEY is set, the official API is used.
import { BROWSER_HEADERS, checkStatus, withQuery } from '../http.js';
import { group, toEn } from '../persian.js';
import { clip, length } from '../text.js';

const PAGE_URL = 'https://www.navasan.net/dayRates.php';

const ITEM_TITLES = {
  usd_sell: 'دلار تهران (فروش)',
  usd_buy: 'دلار تهران (خرید)',
  usd: 'دلار آمریکا (اسکناس)',
  eur: 'یورو',
};

const NUMBER = /(\d{1,3}(?:,\d{3})+|\d{4,})/;            // 265,400 or 265400
const TIME = /(\d{1,2})\s*:\s*(\d{2})/;
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;

const toNumber = (s) => Number(String(s).replaceAll(',', ''));

// ------------------------------------------------------------------ HTML -> text
const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', zwnj: '\u200c', zwj: '\u200d',
  lrm: '\u200e', rlm: '\u200f', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', bull: '•',
  middot: '·', times: '×', copy: '©', reg: '®', minus: '−',
};

export function decodeEntities(text) {
  return text.replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|(\w+));/g, (whole, dec, hex, name) => {
    if (name) return Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : whole;
    const code = dec ? parseInt(dec, 10) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd';
  });
}

const dropCode = (html) => html
  .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
  .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');

/** Visible text, with every tag replaced by `separator`. */
const toText = (html, separator) => decodeEntities(html.replace(/<[a-zA-Z/!?][^>]*>/g, separator));

// ------------------------------------------------------------------ page parser
/** First big number on the line of `label` or in the next few lines, with the index of its line. */
function numberAfter(lines, label) {
  const i = lines.findIndex((line) => line.includes(label));
  if (i < 0) return [null, 0];
  for (let j = i; j < Math.min(i + 4, lines.length); j++) {
    const m = NUMBER.exec(lines[j].replaceAll(label, ''));
    if (m) return [toNumber(m[1]), j];
  }
  return [null, i];
}

/** Fallback: the last row of the intraday table (time | price | change). */
function lastTablePrice(html) {
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/tr\b|<\/table\b|$)/gi)]
    .map((m) => toEn(toText(m[1], ' ')))
    .filter((row) => TIME.test(row));
  for (const row of rows.reverse()) {
    const m = NUMBER.exec(row);
    if (m) return toNumber(m[1]);
  }
  return null;
}

const newRate = (item, price) => ({
  title: ITEM_TITLES[item] || item,
  price,                       // toman
  changePct: null,
  changeAbs: null,
  high: null,
  low: null,
  open: null,
  updated: null,               // "12:52"
  source: 'navasan.net',
});

export function parseDayRates(page, item = 'usd_sell') {
  const html = dropCode(page);
  const lines = toText(html, '\n').split(LINE_BREAK).map((line) => toEn(line.trim())).filter(Boolean);

  let [price, index] = numberAfter(lines, 'آخرین نرخ');
  if (price === null) price = lastTablePrice(html);
  if (price === null || price < 1000) {
    throw new Error('قیمت دلار در سایت navasan.net پیدا نشد (احتمالاً ساختار صفحه تغییر کرده است).');
  }

  const rate = newRate(item, price);
  // change % and update time usually sit right after the latest price
  for (const line of lines.slice(index, index + 4)) {
    if (rate.changePct === null) {
      const m = /(-?\d+(?:\.\d+)?)\s*%/.exec(line);
      if (m) rate.changePct = Number(m[1]);
    }
    if (rate.updated === null) {
      const m = TIME.exec(line);
      if (m) rate.updated = `${m[1].padStart(2, '0')}:${m[2]}`;
    }
  }
  [rate.high] = numberAfter(lines, 'بیشترین');
  [rate.low] = numberAfter(lines, 'کمترین');
  [rate.open] = numberAfter(lines, 'شروع بازار');
  return rate;
}

/** What the site actually returned, so the admin sees why parsing failed (a block page, an empty page, ...). */
export function describePage(status, url, page) {
  const title = /<title\b[^>]*>([\s\S]*?)<\/title/i.exec(page);
  const titleText = title ? clip(decodeEntities(title[1]).trim(), 80) : '';
  const snippet = clip(toText(dropCode(page), ' ').split(/\s+/).filter(Boolean).join(' '), 150);
  return `جزئیات پاسخ سایت: کد ${status}، آدرس ${url}، عنوان «${titleText || '—'}»، `
    + `حجم ${group(length(page))} نویسه، شروع متن: «${snippet || '— خالی —'}»`;
}

// ------------------------------------------------------------------ fetching
export function parseApi(data, item) {
  const entry = data?.[item];
  if (!entry) throw new Error(`وب‌سرویس نوسان مقداری برای «${item}» برنگرداند.`);
  const rate = newRate(item, toNumber(entry.value));
  if (!Number.isFinite(rate.price)) throw new Error(`navasan API: invalid price "${entry.value}"`);
  if (entry.change != null && entry.change !== '') {
    const change = toNumber(entry.change);
    if (Number.isFinite(change)) rate.changeAbs = change;
  }
  rate.updated = String(entry.date || '').slice(-8, -3) || null;
  return rate;
}

export async function fetchRate(fetch, { item = 'usd_sell', apiKey = '', apiUrl = '' } = {}) {
  if (apiKey) {
    const res = await fetch(withQuery(apiUrl, { api_key: apiKey }), { headers: BROWSER_HEADERS });
    checkStatus(res, apiUrl);
    return parseApi(await res.json(), item);
  }
  const url = withQuery(PAGE_URL, { item });
  const res = await fetch(url, { headers: BROWSER_HEADERS });
  checkStatus(res, url);
  const page = await res.text();
  try {
    return parseDayRates(page, item);
  } catch (e) {
    console.warn('navasan page not understood:', res.status, res.url, page.slice(0, 1500));
    throw new Error(`${e.message}\n${describePage(res.status, res.url || url, page)}`);
  }
}
