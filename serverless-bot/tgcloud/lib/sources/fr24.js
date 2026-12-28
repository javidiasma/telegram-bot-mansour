// IKA departures from Flightradar24.
//
// This JSON endpoint fills in Flightradar24's airport pages. It is not an official public API: it can change,
// rate-limit or block a server without notice.
import { BROWSER_HEADERS, checkStatus, withQuery } from '../http.js';
import { hhmm, isoDate, MINUTE_MS } from '../time.js';

const API_URL = 'https://api.flightradar24.com/common/v1/airport.json';
const HEADERS = {
  ...BROWSER_HEADERS,
  Referer: 'https://www.flightradar24.com/',
  Origin: 'https://www.flightradar24.com',
  Accept: 'application/json',
};
const DELAY_MIN = 15;          // estimated this many minutes later than scheduled -> shown as delayed
const HOUR_MS = 60 * MINUTE_MS;

const clock = (seconds) => (seconds ? hhmm(seconds * 1000) : '');

/** Flightradar24 status -> the English words that statusFa translates. */
function flightStatus(generic, sched, est, real) {
  const g = (generic || '').toLowerCase();
  if (g.includes('cancel')) return 'Cancelled';
  if (g.includes('divert')) return 'Diverted';
  if (real || ['departed', 'landed', 'en-route', 'airborne'].includes(g)) return 'Departed';
  if (g === 'delayed' || (sched && est && est - sched >= DELAY_MIN * 60)) return 'Delayed';
  if (est || g === 'estimated') return 'On Time';
  return 'Scheduled';
}

export function parseDepartures(data, now, hoursBack = 1, hoursAhead = 24) {
  const items = data?.result?.response?.airport?.pluginData?.schedule?.departures?.data;
  if (!Array.isArray(items)) {
    throw new Error('اطلاعات پروازها از Flightradar24 دریافت نشد؛ احتمالاً پاسخ سایت تغییر کرده '
      + 'یا دسترسی این سرور محدود شده است.');
  }
  const flights = [];
  for (const item of items) {
    const f = item?.flight;
    const sched = f?.time?.scheduled?.departure;
    if (!sched) continue;
    const when = sched * 1000;
    if (when < now - hoursBack * HOUR_MS || when > now + hoursAhead * HOUR_MS) continue;
    const est = f.time.estimated?.departure;
    const real = f.time.real?.departure;
    const dest = f.airport?.destination;
    const origin = f.airport?.origin?.info;
    flights.push({
      time: clock(real || est || sched),
      scheduled: clock(sched),
      date: isoDate(when),
      sort: sched,
      flight: f.identification?.number?.default || f.identification?.callsign || '',
      airline: f.airline?.name || '',
      dest: dest?.position?.region?.city || dest?.name || dest?.code?.iata || '',
      terminal: String(origin?.terminal || ''),
      gate: String(origin?.gate || ''),
      status: flightStatus(f.status?.generic?.status?.text, sched, est, real),
    });
  }
  return flights.sort((a, b) => a.sort - b.sort);
}

export async function fetchDepartures(fetch, now) {
  const res = await fetch(withQuery(API_URL, {
    code: 'ika',
    'plugin[]': 'schedule',
    'plugin-setting[schedule][mode]': 'departures',
    'plugin-setting[schedule][timestamp]': Math.floor((now - HOUR_MS) / 1000),
    page: 1,
    limit: 100,
  }), { headers: HEADERS });
  if ([401, 402, 403, 429, 451].includes(res.status)) {
    throw new Error(`Flightradar24 درخواست این سرور را رد کرد (کد ${res.status}).`);
  }
  checkStatus(res, API_URL);
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('پاسخ Flightradar24 قابل خواندن نبود.');
  }
  return parseDepartures(data, now);
}
