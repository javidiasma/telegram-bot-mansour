// Building channel posts, posting them, deleting the previous one, and daily scheduling.
import { api, fetch } from 'sdk';
import { formatDollar, formatFlights } from './format.js';
import { fmtNum, toFa } from './persian.js';
import { dueRunKey, isFinished, MAX_TRIES, triesSoFar } from './schedule.js';
import { cfg, requireConfig } from './settings.js';
import { fetchDepartures } from './sources/fr24.js';
import { fetchRate } from './sources/navasan.js';
import {
  claim, defaultJob, getJob, JOB_NAMES, markSongSent, nextSong, release, songCount, songsLeftInRound, updateJob,
} from './store.js';
import { errText } from './text.js';
import { isoMinutes } from './time.js';

const JOB_FA = { dollar: 'قیمت دلار', flights: 'پروازهای IKA', songs: 'آهنگ روز' };

// ------------------------------------------------------------------ posts
async function buildDollar(now) {
  const rate = await fetchRate(fetch, {
    item: cfg.NAVASAN_ITEM, apiKey: cfg.NAVASAN_API_KEY, apiUrl: cfg.NAVASAN_API_URL,
  });
  return {
    text: formatDollar(rate, now, cfg.SIGNATURE),
    summary: `قیمت دلار ارسال شد: ${fmtNum(rate.price)} تومان`,
  };
}

/** Also used for normal users, who see the same text as the channel. */
export async function buildFlights(now) {
  const flights = await fetchDepartures(fetch, now);
  return {
    text: formatFlights(flights, now, { source: 'Flightradar24', max: cfg.FLIGHTS_MAX, signature: cfg.SIGNATURE }),
    summary: `فهرست پروازها ارسال شد: ${toFa(flights.length)} پرواز خروجی`,
  };
}

const BUILDERS = { dollar: buildDollar, flights: buildFlights };

async function sendSong(song) {
  const params = { chat_id: cfg.CHANNEL_ID };
  if (cfg.SIGNATURE) params.caption = cfg.SIGNATURE;
  return song.kind === 'audio'
    ? api.sendAudio({ ...params, audio: song.file_id })
    : api.sendDocument({ ...params, document: song.file_id });
}

/** Posts one job to the channel. Returns a short summary for the admin. */
export async function postJob(name) {
  const now = Date.now();
  let message;
  let summary;
  if (name === 'songs') {
    const song = await nextSong();
    if (!song) throw new Error('هیچ آهنگی ذخیره نشده است. اول از 🎵 آهنگ‌ها ← ➕ افزودن آهنگ، آهنگ اضافه کنید.');
    message = await sendSong(song);
    await markSongSent(song.id);
    summary = `آهنگ ارسال شد: ${song.title || 'بدون نام'}`;
  } else {
    const post = await BUILDERS[name](now);
    message = await api.sendMessage({ chat_id: cfg.CHANNEL_ID, text: post.text, parse_mode: 'HTML' });
    summary = post.summary;
  }

  // save the new message id before deleting the old post, so a failed delete can't lose it
  const { last_msg_id: previous, delete_prev: deletePrevious } = await getJob(name);
  await updateJob(name, { last_msg_id: message.message_id, last_sent_at: isoMinutes(now) });
  if (deletePrevious && previous) {
    try {
      await api.deleteMessage({ chat_id: cfg.CHANNEL_ID, message_id: previous });
      summary += ' (پست قبلی حذف شد)';
    } catch (e) {
      summary += ` (حذف پست قبلی انجام نشد: ${errText(e)})`;
    }
  }
  if (name === 'songs' && (await songsLeftInRound()) === (await songCount())) {
    summary += '\nℹ️ همه آهنگ‌ها یک‌بار ارسال شدند؛ از فردا فهرست از اول تکرار می‌شود.';
  }
  return summary;
}

export async function notifyAdmins(text) {
  for (const admin of cfg.ADMIN_IDS) {
    try {
      await api.sendMessage({ chat_id: admin, text });
    } catch (e) {
      console.warn(`could not message admin ${admin}:`, errText(e));
    }
  }
}

// ------------------------------------------------------------------ daily schedule
/** Posts the jobs whose time has come. Called by the tick task every few minutes. */
export async function runDue() {
  requireConfig();
  const now = Date.now();
  const done = [];
  for (const name of JOB_NAMES) {
    const seen = await getJob(name);
    const seenKey = seen.enabled ? dueRunKey(seen, now) : null;
    if (!seenKey || isFinished(seen, seenKey)) continue;
    const lock = `run-${name}`;
    if (!(await claim(lock, 15 * 60))) continue;            // another tick is posting this job right now
    try {
      const job = await getJob(name);                       // read again, now that nobody else can change it
      const key = job.enabled ? dueRunKey(job, now) : null;
      if (!key || isFinished(job, key)) continue;
      const tries = triesSoFar(job, key) + 1;
      await updateJob(name, { auto_key: key, auto_tries: tries, auto_ok: false });
      try {
        console.log(await postJob(name));
      } catch (e) {
        console.error(`job ${name} failed`, e);
        await notifyAdmins(tries < MAX_TRIES
          ? `⚠️ ارسال «${JOB_FA[name]}» انجام نشد: ${errText(e)}\nچند دقیقه دیگر دوباره تلاش می‌کنم.`
          : `❌ ارسال «${JOB_FA[name]}» دوباره انجام نشد: ${errText(e)}`);
        done.push(`${name}: failed`);
        continue;
      }
      await updateJob(name, { auto_ok: true });
      done.push(`${name}: sent`);
    } finally {
      await release(lock);
    }
  }
  return done;
}

/**
 * Reports what a tick would do now. Fetches the data of every job, due or not, so the sources can be checked at
 * any time. Sends nothing and writes nothing.
 */
export async function dryRun() {
  const now = Date.now();
  const report = { time: isoMinutes(now), jobs: {} };
  for (const name of JOB_NAMES) {
    const entry = {};
    report.jobs[name] = entry;
    let job;
    try {
      job = await getJob(name);
    } catch (e) {
      job = defaultJob(name);
      entry.database = `using default settings: ${errText(e)}`;
    }
    const key = job.enabled ? dueRunKey(job, now) : null;
    Object.assign(entry, { daily_time: job.time, enabled: job.enabled, due_now: Boolean(key) && !isFinished(job, key) });
    try {
      if (name === 'songs') {
        entry.next_song = (await nextSong())?.title ?? 'no songs saved';
      } else {
        entry.text = (await BUILDERS[name](now)).text;
      }
    } catch (e) {
      entry.error = errText(e);
    }
  }
  return report;
}
