"""Copies settings and songs from the old SQLite file (Railway) into Firestore.

    python -m bot.migrate path/to/bot.sqlite3

Run it once, from Cloud Shell or any computer signed in with `gcloud auth application-default login`,
with FIRESTORE_PROJECT set to your Google Cloud project id. Songs already in Firestore are skipped.
"""
import json
import sqlite3
import sys

from . import config as cfg
from .firestore_storage import FirestoreStorage

SKIP_KEYS = ("user:", "webhook_mark")      # menu state and webhook marker are not worth copying


def main(path: str) -> None:
    src = sqlite3.connect(path)
    dst = FirestoreStorage(cfg.DEFAULT_TIMES, cfg.FIRESTORE_PROJECT, cfg.FIRESTORE_DATABASE)
    n_settings = 0
    for key, value in src.execute("SELECT key, value FROM settings"):
        if key.startswith(SKIP_KEYS):
            continue
        dst.set(key, json.loads(value))
        n_settings += 1
    n_songs = max_id = 0
    rows = src.execute("SELECT id, file_id, file_unique_id, kind, title, performer, sent_count FROM songs ORDER BY id")
    for song_id, file_id, unique_id, kind, title, performer, sent in rows:
        max_id = max(max_id, song_id)
        if dst.add_song(file_id, unique_id, kind, title or "", performer or "", song_id=song_id, sent_count=sent):
            n_songs += 1
    dst.set_song_counter(max_id)
    print(f"Copied {n_settings} settings and {n_songs} songs to Firestore.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
