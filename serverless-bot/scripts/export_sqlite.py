"""Exports the old bot's SQLite file as small JSON files for the importData task.

    python scripts/export_sqlite.py path/to/bot.sqlite3 [output folder, default: import-data]

The database is opened read-only. Then load the files with:  node scripts/import_data.js import-data
"""
import json
import sqlite3
import sys
from pathlib import Path

MAX_SONGS = 50
MAX_CHARS = 20_000                         # a Windows command line holds about 32,000 characters
SKIP_KEYS = ("user:", "webhook_mark")      # menu state and webhook marker are not worth copying
COLUMNS = ("id", "file_id", "file_unique_id", "kind", "title", "performer", "sent_count", "added_at")


def dump(data) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def chunks(songs: list[dict]) -> list[list[dict]]:
    out, size = [], 0
    for song in songs:
        n = len(dump(song)) + 1
        if not out or len(out[-1]) >= MAX_SONGS or size + n > MAX_CHARS:
            out.append([])
            size = 0
        out[-1].append(song)
        size += n
    return out


def main(db_path: str, out_dir: str = "import-data") -> None:
    path = Path(db_path).resolve()
    if not path.is_file():
        raise SystemExit(f"File not found: {path}")
    db = sqlite3.connect(f"{path.as_uri()}?mode=ro", uri=True)
    try:
        settings = {k: json.loads(v) for k, v in db.execute("SELECT key, value FROM settings ORDER BY key")
                    if not k.startswith(SKIP_KEYS)}
        songs = [dict(zip(COLUMNS, row)) for row in db.execute(f"SELECT {', '.join(COLUMNS)} FROM songs ORDER BY id")]
    finally:
        db.close()
    settings = {k: v for k, v in settings.items() if v is not None}     # null = the setting was reset

    out = Path(out_dir)
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} is not empty; delete it or choose another folder.")
    out.mkdir(parents=True, exist_ok=True)
    parts = chunks(songs)
    (out / "settings.json").write_text(dump({"settings": settings}), encoding="utf-8")
    for i, part in enumerate(parts, 1):
        (out / f"songs-{i:03d}.json").write_text(dump({"songs": part}), encoding="utf-8")
    print(f"Wrote {len(settings)} settings and {len(songs)} songs ({len(parts)} song files) to {out}")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
