// Runs the bot's own SQL on Node's built-in SQLite (Node 22.13 or newer).
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { SQL } from '../tgcloud/lib/sql.js';

function open() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE songs (id INTEGER PRIMARY KEY AUTOINCREMENT, file_id TEXT NOT NULL, file_unique_id TEXT UNIQUE,
    kind TEXT NOT NULL, title TEXT, performer TEXT, sent_count INTEGER NOT NULL DEFAULT 0,
    added_at TEXT DEFAULT (CURRENT_TIMESTAMP))`);
  return db;
}
const add = (db, id) => db.prepare(SQL.addSong).run({
  ':file_id': `file-${id}`, ':file_unique_id': id, ':kind': 'audio', ':title': id, ':performer': '',
}).changes;

test('every song is sent once, in upload order, before any repeats', () => {
  const db = open();
  for (const id of ['a', 'b', 'c']) add(db, id);
  const sent = [];
  for (let i = 0; i < 7; i++) {
    if (i === 4) add(db, 'd');                 // a new song goes before the repeats
    const song = db.prepare(SQL.nextSong).get();
    db.prepare(SQL.markSongSent).run({ ':id': song.id });
    sent.push(song.title);
  }
  assert.equal(sent.join(''), 'abcadbc');
});

test('the same file is saved once', () => {
  const db = open();
  assert.equal(add(db, 'a'), 1);
  assert.equal(add(db, 'a'), 0);
  assert.equal(db.prepare(SQL.songCount).get().n, 1);
});
