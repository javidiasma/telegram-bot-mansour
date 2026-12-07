"""Firestore store for the serverless (Cloud Run) version: same methods as storage.Storage.

Collections:
  settings/{key}   {value: <json>}            job settings, join text, per-user menu state ("user:<id>")
  songs/{id}       {id, file_id, file_unique_id, kind, title, performer, sent_count, added_at}
  meta/counters    {songs: <last song id>}    so songs keep the short numbers used by /delsong
  locks/{key}      {expires, expire_at}       stops double posts and Telegram's repeated deliveries
"""
import json
import os
import time
from datetime import datetime, timezone

from google.cloud import firestore
from google.cloud.firestore_v1.base_query import FieldFilter

from .storage import JobsMixin, job_defaults

SONG_FIELDS = ("id", "file_id", "kind", "title", "performer")


class FirestoreStorage(JobsMixin):
    def __init__(self, default_times: dict[str, str], project: str | None = None, database: str | None = None):
        self._defaults = job_defaults(default_times)
        # Outside Google Cloud (e.g. Render) there is no built-in login: FIRESTORE_CREDENTIALS_JSON holds the
        # service-account key (the whole JSON file as text).
        raw = os.getenv("FIRESTORE_CREDENTIALS_JSON", "").strip()
        creds = None
        if raw:
            from google.oauth2 import service_account
            info = json.loads(raw)
            creds = service_account.Credentials.from_service_account_info(info)
            project = project or info.get("project_id")
        self.db = firestore.Client(project=project or None, credentials=creds, database=database or "(default)")
        self._settings = self.db.collection("settings")
        self._songs = self.db.collection("songs")
        self._locks = self.db.collection("locks")
        self._counter = self.db.collection("meta").document("counters")

    # ---- key/value -------------------------------------------------------
    def get(self, key: str, default=None):
        snap = self._settings.document(key).get()
        return json.loads(snap.get("value")) if snap.exists else default

    def set(self, key: str, value) -> None:
        self._settings.document(key).set({"value": json.dumps(value, ensure_ascii=False)})

    # ---- locks ---------------------------------------------------------------
    def claim(self, key: str, ttl: float) -> bool:
        ref = self._locks.document(key)

        @firestore.transactional
        def take(tx) -> bool:
            snap = ref.get(transaction=tx)
            now = time.time()
            if snap.exists and (snap.get("expires") or 0) > now:
                return False
            # expire_at lets an optional Firestore TTL policy clean old locks up
            tx.set(ref, {"expires": now + ttl,
                         "expire_at": datetime.fromtimestamp(now + ttl + 86400, timezone.utc)})
            return True

        return take(self.db.transaction())

    def release(self, key: str) -> None:
        self._locks.document(key).delete()

    # ---- songs -------------------------------------------------------------
    def _all_songs(self) -> list[dict]:
        return sorted((d.to_dict() for d in self._songs.stream()), key=lambda s: s["id"])

    def _next_id(self) -> int:
        @firestore.transactional
        def bump(tx) -> int:
            snap = self._counter.get(transaction=tx)
            n = (snap.get("songs") if snap.exists else 0) or 0
            tx.set(self._counter, {"songs": n + 1}, merge=True)
            return n + 1

        return bump(self.db.transaction())

    def add_song(self, file_id: str, file_unique_id: str, kind: str, title: str, performer: str,
                 song_id: int | None = None, sent_count: int = 0) -> bool:
        """Returns False if this exact file was already cached."""
        dup = self._songs.where(filter=FieldFilter("file_unique_id", "==", file_unique_id)).limit(1).get()
        if dup:
            return False
        song_id = song_id or self._next_id()
        self._songs.document(str(song_id)).set({
            "id": song_id, "file_id": file_id, "file_unique_id": file_unique_id, "kind": kind,
            "title": title, "performer": performer, "sent_count": sent_count,
            "added_at": firestore.SERVER_TIMESTAMP,
        })
        return True

    def set_song_counter(self, value: int) -> None:
        self._counter.set({"songs": value}, merge=True)

    def song_count(self) -> int:
        return int(self._songs.count().get()[0][0].value)

    def next_song(self) -> dict | None:
        """Least-played song first, in upload order -> every song is sent once before any repeats."""
        songs = self._all_songs()
        if not songs:
            return None
        best = min(songs, key=lambda s: (s.get("sent_count", 0), s["id"]))
        return {k: best.get(k) for k in SONG_FIELDS}

    def mark_song_sent(self, song_id: int) -> None:
        self._songs.document(str(song_id)).update({"sent_count": firestore.Increment(1)})

    def songs_left_in_round(self) -> int:
        counts = [s.get("sent_count", 0) for s in self._all_songs()]
        return counts.count(min(counts)) if counts else 0

    def list_songs(self, limit: int = 30) -> list[dict]:
        docs = self._songs.order_by("id").limit(limit).stream()
        return [{k: d.get(k) for k in ("id", "title", "performer", "sent_count")}
                for d in (doc.to_dict() for doc in docs)]

    def delete_song(self, song_id: int) -> bool:
        ref = self._songs.document(str(song_id))
        if not ref.get().exists:
            return False
        ref.delete()
        return True

    def clear_songs(self) -> int:
        n = 0
        batch = self.db.batch()
        for doc in self._songs.stream():
            batch.delete(doc.reference)
            n += 1
            if n % 400 == 0:
                batch.commit()
                batch = self.db.batch()
        batch.commit()
        return n
