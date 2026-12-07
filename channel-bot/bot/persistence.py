"""Keeps each admin's menu state (context.user_data) in the store, so it survives between requests.

On Cloud Run every message may reach a fresh instance, so the "what is the admin typing next" state and the
AI poster in progress can't live in memory. PTB reloads a user's data before handling each update
(refresh_user_data) and server.py writes it back right after (Application.update_persistence).
"""
from telegram.ext import BasePersistence, PersistenceInput


class StoreUserPersistence(BasePersistence):
    def __init__(self, store=None):
        super().__init__(store_data=PersistenceInput(bot_data=False, chat_data=False, user_data=True,
                                                     callback_data=False))
        self.store = store                  # set once the store exists (server start-up)
        self._has_data: set[int] = set()    # users that have something saved, so empty data isn't written for all

    @staticmethod
    def _saveable(data: dict) -> dict:
        out = dict(data)
        ai = out.get("ai")
        if isinstance(ai, dict) and "image" in ai:   # raw poster bytes: too big; re-downloaded from file_id
            out["ai"] = {k: v for k, v in ai.items() if k != "image"}
        return out

    async def get_user_data(self):
        return {}                            # loaded per user in refresh_user_data instead

    async def refresh_user_data(self, user_id, user_data) -> None:
        saved = self.store.get_user_data(user_id)
        old_ai = user_data.get("ai") if isinstance(user_data.get("ai"), dict) else {}
        user_data.clear()
        user_data.update(saved)
        ai = user_data.get("ai")
        # keep the in-memory poster bytes if this instance still has the same poster
        if isinstance(ai, dict) and old_ai.get("image") and old_ai.get("file_id") == ai.get("file_id"):
            ai["image"] = old_ai["image"]
        if saved:
            self._has_data.add(user_id)

    async def update_user_data(self, user_id, data) -> None:
        payload = self._saveable(data)
        if not payload and user_id not in self._has_data:
            return
        self.store.set_user_data(user_id, payload)
        if payload:
            self._has_data.add(user_id)

    async def drop_user_data(self, user_id) -> None:
        self.store.set_user_data(user_id, {})

    # ---- not used
    async def get_chat_data(self):
        return {}

    async def get_bot_data(self):
        return {}

    async def get_callback_data(self):
        return None

    async def get_conversations(self, name):
        return {}

    async def update_conversation(self, name, key, new_state) -> None:
        pass

    async def update_chat_data(self, chat_id, data) -> None:
        pass

    async def update_bot_data(self, data) -> None:
        pass

    async def update_callback_data(self, data) -> None:
        pass

    async def drop_chat_data(self, chat_id) -> None:
        pass

    async def refresh_chat_data(self, chat_id, chat_data) -> None:
        pass

    async def refresh_bot_data(self, bot_data) -> None:
        pass

    async def flush(self) -> None:
        pass
