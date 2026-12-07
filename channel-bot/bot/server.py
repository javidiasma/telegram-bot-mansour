"""Serverless entry point (Google Cloud Run):  python -m bot.server

Nothing runs between requests:
  POST /telegram  Telegram delivers each message/button press here (webhook) and the bot answers it.
  POST /tick      Cloud Scheduler calls this every 5 minutes; jobs whose daily time has come are posted.
  GET  /          health check.
Both POST routes require WEBHOOK_SECRET. Settings, songs and menu state live in Firestore (STORAGE=firestore).
"""
import contextlib
import hashlib
import hmac
import logging
import os

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, PlainTextResponse
from starlette.routing import Route
from telegram import Update
from telegram.ext import Application

from . import config as cfg
from . import handlers, runtime
from .jobs import notify_admins, run_due
from .persistence import StoreUserPersistence

runtime.setup_logging()
log = logging.getLogger("bot.server")

persistence = StoreUserPersistence()
ptb: Application = (runtime.build_application(Application.builder())
                    .updater(None)          # no polling
                    .job_queue(None)        # no in-memory timers; /tick does the scheduling
                    .persistence(persistence)
                    .build())
handlers.register(ptb)


def _secret_ok(value: str | None) -> bool:
    return bool(value) and hmac.compare_digest(value.encode(), cfg.WEBHOOK_SECRET.encode())


async def ensure_webhook() -> None:
    """Points Telegram at this service. Cheap check on every start; only re-registers when something changed
    (new address or secret, or a polling copy of the bot removed the webhook)."""
    if not cfg.WEBHOOK_URL:
        log.warning("WEBHOOK_URL is not set: Telegram doesn't know this service's address yet")
        return
    store = ptb.bot_data["store"]
    target = cfg.WEBHOOK_URL + "/telegram"
    mark = target + "|" + hashlib.sha256(cfg.WEBHOOK_SECRET.encode()).hexdigest()[:16]
    info = await ptb.bot.get_webhook_info()
    if info.url == target and store.get("webhook_mark") == mark:
        return
    await ptb.bot.set_webhook(target, secret_token=cfg.WEBHOOK_SECRET, allowed_updates=Update.ALL_TYPES,
                              max_connections=20)
    store.set("webhook_mark", mark)
    await runtime.set_commands(ptb.bot)
    log.info("Webhook set to %s", target)
    await notify_admins(ptb, "🤖 ربات روی سرور جدید (Cloud Run) روشن شد. برای باز کردن پنل مدیریت /start را بفرستید.")


@contextlib.asynccontextmanager
async def lifespan(_app):
    cfg.validate(webhook=True)
    store = runtime.make_store()
    persistence.store = store
    ptb.bot_data["store"] = store
    ptb.bot_data["http"] = runtime.make_http()
    await ptb.initialize()
    try:
        await ensure_webhook()
    except Exception:  # noqa: BLE001 – still serve requests; the next start tries again
        log.exception("could not register the webhook")
    log.info("Ready; channel=%s admins=%s storage=%s", cfg.CHANNEL_ID, cfg.ADMIN_IDS, cfg.STORAGE)
    try:
        yield
    finally:
        await ptb.shutdown()
        await ptb.bot_data["http"].aclose()


async def telegram_webhook(request: Request):
    if not _secret_ok(request.headers.get("X-Telegram-Bot-Api-Secret-Token")):
        return PlainTextResponse("forbidden", status_code=403)
    update = Update.de_json(await request.json(), ptb.bot)
    # Telegram sends an update again if the answer is slow (e.g. while an AI poster is being made): handle once
    if not ptb.bot_data["store"].claim(f"update-{update.update_id}", 24 * 3600):
        return PlainTextResponse("duplicate")
    try:
        await ptb.process_update(update)
    finally:
        await ptb.update_persistence()
    return PlainTextResponse("ok")


async def tick(request: Request):
    if not _secret_ok(request.headers.get("X-Bot-Secret")):
        return PlainTextResponse("forbidden", status_code=403)
    return JSONResponse({"done": await run_due(ptb)})


async def health(_request: Request):
    return PlainTextResponse("ok")


api = Starlette(lifespan=lifespan, routes=[
    Route("/", health, methods=["GET"]),
    Route("/telegram", telegram_webhook, methods=["POST"]),
    Route("/tick", tick, methods=["POST"]),
])


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(api, host="0.0.0.0", port=int(os.getenv("PORT", "8080")), log_level="info")
