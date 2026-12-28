// Every query of the bot, as plain SQL, so the tests can run the same text on Node's built-in SQLite.

export const SQL = {
  getSetting: 'SELECT value FROM settings WHERE key = :key',
  setSetting: `INSERT INTO settings (key, value) VALUES (:key, :value)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
  importSetting: 'INSERT INTO settings (key, value) VALUES (:key, :value) ON CONFLICT (key) DO NOTHING',
  deleteSetting: 'DELETE FROM settings WHERE key = :key',

  addSong: `INSERT INTO songs (file_id, file_unique_id, kind, title, performer)
    VALUES (:file_id, :file_unique_id, :kind, :title, :performer)
    ON CONFLICT (file_unique_id) DO NOTHING`,
  songCount: 'SELECT COUNT(*) AS n FROM songs',
  // least-sent first, then upload order: every song is sent once before any repeats
  nextSong: 'SELECT id, file_id, kind, title, performer FROM songs ORDER BY sent_count, id LIMIT 1',
  markSongSent: 'UPDATE songs SET sent_count = sent_count + 1 WHERE id = :id',
  songsLeftInRound: 'SELECT COUNT(*) AS n FROM songs WHERE sent_count = (SELECT MIN(sent_count) FROM songs)',
  listSongs: 'SELECT id, title, performer, sent_count FROM songs ORDER BY id LIMIT :limit',
  deleteSong: 'DELETE FROM songs WHERE id = :id',
  clearSongs: 'DELETE FROM songs',

  findSong: `SELECT id FROM songs
    WHERE file_unique_id = :file_unique_id OR (:file_unique_id IS NULL AND file_id = :file_id)`,
  songIdTaken: 'SELECT id FROM songs WHERE id = :id',
  importSong: `INSERT INTO songs (id, file_id, file_unique_id, kind, title, performer, sent_count, added_at)
    VALUES (:id, :file_id, :file_unique_id, :kind, :title, :performer, :sent_count,
            COALESCE(:added_at, CURRENT_TIMESTAMP))`,
};
