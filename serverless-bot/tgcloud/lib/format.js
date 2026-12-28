// The dollar and flights messages (Telegram HTML).
import { fmtNum, group, jalaliDate, toFa } from './persian.js';
import { esc, length } from './text.js';

const footer = (signature) => (signature ? `\n\n${signature}` : '');
const signed = (value, decimals) => (value < 0 ? '-' : '+') + group(Math.abs(value), decimals);
const arrow = (value) => (value > 0 ? '🔺' : value < 0 ? '🔻' : '⏺');

export function formatDollar(rate, now, signature = '') {
  const lines = [`💵 <b>قیمت ${rate.title}</b>`, `📅 ${jalaliDate(now)}`, '',
    `💰 <b>${fmtNum(rate.price)}</b> تومان`];
  // \u200e keeps the sign on the correct side of the number in right-to-left text
  if (rate.changePct !== null) {
    lines.push(`${arrow(rate.changePct)} تغییر: \u200e${toFa(signed(rate.changePct, 2).replaceAll(',', ''))}٪`);
  } else if (rate.changeAbs !== null) {
    lines.push(`${arrow(rate.changeAbs)} تغییر: \u200e${toFa(signed(rate.changeAbs, 0))} تومان`);
  }
  if (rate.high && rate.low) {
    lines.push(`📈 بیشترین امروز: ${fmtNum(rate.high)}`);
    lines.push(`📉 کمترین امروز: ${fmtNum(rate.low)}`);
  }
  if (rate.updated) lines.push(`🕒 آخرین بروزرسانی: ${toFa(rate.updated)}`);
  lines.push(`\nمنبع: ${rate.source}`);
  return lines.join('\n') + footer(signature);
}

// ------------------------------------------------------------------ flights
const STATUS_FA = [
  ['cancel', 'لغو شد'], ['departed', 'پرواز کرد'], ['final call', 'آخرین فراخوان'],
  ['boarding', 'در حال سوار شدن'], ['gate closed', 'گیت بسته شد'], ['gate open', 'گیت باز است'],
  ['check-in now', 'در حال پذیرش'], ['check-in closed', 'پذیرش بسته شد'],
  ['wait for announce', 'منتظر اعلام بعدی'], ['delayed', 'تأخیر'], ['on time', 'به‌موقع'],
  ['scheduled', 'طبق برنامه'], ['diverted', 'تغییر مسیر'],
];

/** 'Delayed - Wait for Announce' -> 'تأخیر - منتظر اعلام بعدی' */
export function statusFa(status) {
  return status.split(' - ').map((piece) => {
    const low = piece.toLowerCase().trim();
    const known = STATUS_FA.find(([en]) => low.includes(en));
    return known ? known[1] : piece.trim();
  }).filter(Boolean).join(' - ');
}

const STATUS_ICONS = [
  ['❌', ['cancel', 'لغو', 'باطل']],
  ['⏳', ['delay', 'تاخیر', 'تأخیر']],
  ['🛫', ['depart', 'پرید', 'پرواز کرد', 'airborne']],
  ['🚶', ['board', 'سوار', 'gate', 'گیت']],
];

function statusIcon(status) {
  const s = status.toLowerCase();
  return STATUS_ICONS.find(([, words]) => words.some((w) => s.includes(w)))?.[0] || '🕒';
}

function flightLine(f) {
  const time = f.time || '';
  const sched = f.scheduled || '';
  const when = sched && time && sched !== time ? `<s>${esc(sched)}</s> ${esc(time)}` : esc(time || sched);
  const main = [f.flight, f.airline, f.dest].filter(Boolean).map(esc).join(' | ');
  const status = f.status || '';
  const extras = [];
  if (status) extras.push(esc(statusFa(status)));
  if (f.gate) extras.push(`گیت ${toFa(esc(f.gate))}`);
  return `${statusIcon(status)} <b>${when}</b> | ${main}` + (extras.length ? `\n      ${extras.join(' · ')}` : '');
}

export function formatFlights(flights, now, { source, max, signature = '' }) {
  const head = ['✈️ <b>پروازهای خروجی فرودگاه امام خمینی (IKA)</b>', `📅 ${jalaliDate(now)}`, ''];
  if (!flights.length) return `${head.join('\n')}امروز پرواز خروجی ثبت نشده است.${footer(signature)}`;
  const body = flights.slice(0, max).map(flightLine);
  let text = [...head, ...body].join('\n');
  while (length(text) > 3900 && body.length) {          // Telegram's limit is 4096 characters
    body.pop();
    text = [...head, ...body].join('\n');
  }
  const extra = flights.length - body.length;
  if (extra > 0) text += `\n\n… و ${toFa(extra)} پرواز دیگر`;
  return `${text}\n\nمنبع: ${source}${footer(signature)}`;
}
