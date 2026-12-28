// Tehran time. Iran has had no daylight saving since 2022, so the offset is fixed.

export const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60_000;
export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;

const pad = (n) => String(n).padStart(2, '0');

/** Calendar fields in Tehran for a UTC time in milliseconds. */
export function tehran(ms) {
  const d = new Date(ms + TEHRAN_OFFSET_MS);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(),
    weekday: d.getUTCDay(),                       // 0 = Sunday
  };
}

/** UTC milliseconds of 00:00 in Tehran on the day that contains `ms`. */
export function tehranMidnight(ms) {
  return Math.floor((ms + TEHRAN_OFFSET_MS) / DAY_MS) * DAY_MS - TEHRAN_OFFSET_MS;
}

export function isoDate(ms) {
  const t = tehran(ms);
  return `${t.year}-${pad(t.month)}-${pad(t.day)}`;
}

export function hhmm(ms) {
  const t = tehran(ms);
  return `${pad(t.hour)}:${pad(t.minute)}`;
}

/** e.g. 2026-12-28T12:54+03:30 */
export const isoMinutes = (ms) => `${isoDate(ms)}T${hhmm(ms)}+03:30`;
