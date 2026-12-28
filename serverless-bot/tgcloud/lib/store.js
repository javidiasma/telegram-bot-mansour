// Everything the bot remembers: job settings, songs, and what each admin is doing.
import { cache, db, kv } from 'sdk';
import { cfg } from './settings.js';
import { SQL } from './sql.js';

export const JOB_NAMES = ['dollar', 'flights', 'songs'];

// ------------------------------------------------------------------ settings
export async function getSetting(key) {
  const row = await db.get(SQL.getSetting, { ':key': key });
  return row ? JSON.parse(row.value) : null;
}

export async function setSetting(key, value) {
  await db.run(SQL.setSetting, { ':key': key, ':value': JSON.stringify(value) });
}

/** Adds a setting only if it isn't there yet. Returns false if it was. */
export async function importSetting(key, value) {
  return (await db.run(SQL.importSetting, { ':key': key, ':value': JSON.stringify(value) })).rowsAffected === 1;
}

export async function deleteSetting(key) {
  await db.run(SQL.deleteSetting, { ':key': key });
}

// ------------------------------------------------------------------ jobs
export function defaultJob(name) {
  return {
    time: cfg.DEFAULT_TIMES[name],
    enabled: true,
    delete_prev: name !== 'songs',   // songs keep old posts by default; dollar & flights replace the previous post
    last_msg_id: null,
    last_sent_at: null,
  };
}

export async function getJob(name) {
  return { ...defaultJob(name), ...((await getSetting(`job:${name}`)) || {}) };
}

export async function updateJob(name, changes) {
  const job = { ...(await getJob(name)), ...changes };
  await setSetting(`job:${name}`, job);
  return job;
}

// ------------------------------------------------------------------ songs
const count = async (query) => (await db.get(query, {})).n;

/** Returns false if this exact file was already saved. */
export async function addSong({ file_id, file_unique_id, kind, title, performer }) {
  const r = await db.run(SQL.addSong, {
    ':file_id': file_id, ':file_unique_id': file_unique_id, ':kind': kind, ':title': title, ':performer': performer,
  });
  return r.rowsAffected === 1;
}

export const songCount = () => count(SQL.songCount);
export const songsLeftInRound = () => count(SQL.songsLeftInRound);
export const nextSong = () => db.get(SQL.nextSong, {});
export const markSongSent = (id) => db.run(SQL.markSongSent, { ':id': id });
export const listSongs = (limit) => db.all(SQL.listSongs, { ':limit': limit });
export const deleteSong = async (id) => (await db.run(SQL.deleteSong, { ':id': id })).rowsAffected === 1;

export const clearSongs = async () => (await db.run(SQL.clearSongs, {})).rowsAffected;

/** Copies one song from the old database. Returns 'added', 'exists', or 'renumbered' if its id was taken. */
export async function importSong(song) {
  const same = await db.get(SQL.findSong, {
    ':file_unique_id': song.file_unique_id ?? null, ':file_id': song.file_id,
  });
  if (same) return 'exists';
  const taken = Boolean(await db.get(SQL.songIdTaken, { ':id': song.id }));
  await db.run(SQL.importSong, {
    ':id': taken ? null : song.id,      // null = the next free id
    ':file_id': song.file_id,
    ':file_unique_id': song.file_unique_id ?? null,
    ':kind': song.kind,
    ':title': song.title ?? '',
    ':performer': song.performer ?? '',
    ':sent_count': song.sent_count ?? 0,
    ':added_at': song.added_at ?? null,
  });
  return taken ? 'renumbered' : 'added';
}

// ------------------------------------------------------------------ admin state
// kv "user:<id>" = { await: [...], ai: {...} }: what the admin is typing next, and the poster in progress.
// kv "songs_added:<id>" = songs saved since "add songs" was opened. It is a separate key because forwarded songs
// arrive in parallel and only a plain number can be counted atomically. It exists only while songs are being added.
const stateKey = (userId) => `user:${userId}`;
const addedKey = (userId) => `songs_added:${userId}`;

export async function getState(userId) {
  return (await kv.get(stateKey(userId), { consistent: true })) || {};
}

/** Changes the state atomically. `change` gets a copy to modify; if it returns false, nothing is saved. */
export async function updateState(userId, change) {
  const key = stateKey(userId);
  let current = await kv.get(key);
  for (let i = 0; i < 10; i++) {
    const next = current ? JSON.parse(JSON.stringify(current)) : {};
    if (change(next) === false) {
      // an ordinary read can lag behind, so check the latest value before giving up
      const latest = await kv.get(key, { consistent: true });
      if (JSON.stringify(latest) === JSON.stringify(current)) return false;
      current = latest;
      continue;
    }
    const r = await kv.compareAndSwap(key, current, next);
    if (r.ok) return true;
    current = r.value;
  }
  throw new Error(`could not save the state of user ${userId}`);
}

export async function setAwait(userId, ...step) {
  await kv.delete(addedKey(userId));
  await updateState(userId, (s) => { s.await = step; });
}

export async function clearAwait(userId) {
  await kv.delete(addedKey(userId));
  await updateState(userId, (s) => { delete s.await; });
}

export async function startAddingSongs(userId) {
  await setAwait(userId, 'songs');
  await kv.set(addedKey(userId), 0);
}

export const countAddedSong = (userId) => kv.incr(addedKey(userId), 1, { create: false });

export async function finishAddingSongs(userId) {
  const n = (await kv.get(addedKey(userId), { consistent: true })) || 0;
  await clearAwait(userId);
  return n;
}

// ------------------------------------------------------------------ locks and repeated updates
/** Takes a lock for `ttl` seconds. kv, not cache: cache may drop a value at any moment. */
export const claim = (key, ttl) => kv.add(`lock:${key}`, 1, { ttl });
export const release = (key) => kv.delete(`lock:${key}`);

/** False if Telegram sent this update before. Test runs have no update id and are never skipped. */
export async function isNewUpdate(ctx) {
  const id = ctx?.update?.update_id;
  return id == null || cache.add(`update:${id}`, 1, { ttl: 86400 });
}
