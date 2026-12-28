// When daily jobs are due. Times are Tehran time; `now` is UTC milliseconds.
import { toFa } from './persian.js';
import { DAY_MS, MINUTE_MS, hhmm, isoDate, tehranMidnight } from './time.js';

export const CATCH_UP_MS = 60 * MINUTE_MS;   // a job is still posted if the tick comes up to this late
export const MAX_TRIES = 2;                  // first try + one retry on the next tick

export function parseHhmm(value) {
  const [h, m] = value.split(':').map(Number);
  return (h * 60 + m) * MINUTE_MS;
}

/**
 * The run that is due now, as its key ("2026-12-28 10:00": one run per day and chosen time), or null.
 * Yesterday's time is checked too, so a job set for 23:58 is still posted by the tick at 00:00.
 */
export function dueRunKey(job, now) {
  const today = tehranMidnight(now);
  for (const day of [today, today - DAY_MS]) {
    const due = day + parseHhmm(job.time);
    if (due <= now && now <= due + CATCH_UP_MS) return `${isoDate(day)} ${job.time}`;
  }
  return null;
}

export function triesSoFar(job, runKey) {
  return job.auto_key === runKey ? job.auto_tries || 0 : 0;
}

/** True if this run was posted already or has used up its tries. */
export function isFinished(job, runKey) {
  return job.auto_key === runKey && (Boolean(job.auto_ok) || triesSoFar(job, runKey) >= MAX_TRIES);
}

/** e.g. "امروز ساعت ۱۰:۰۰" */
export function nextRun(job, now) {
  if (!job.enabled) return '—';
  const today = tehranMidnight(now);
  let at = today + parseHhmm(job.time);
  if (at <= now) at += DAY_MS;
  return `${at < today + DAY_MS ? 'امروز' : 'فردا'} ساعت ${toFa(hhmm(at))}`;
}
