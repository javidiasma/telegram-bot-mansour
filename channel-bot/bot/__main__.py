"""Entry point for polling mode (Railway / your own computer):  python -m bot

For the serverless Cloud Run version, see server.py and DEPLOY_CLOUD_RUN.md.
"""
import logging

from telegram import Update
from telegram.ext import Application

from . import config as cfg
from . import handlers, runtime
from .jobs import notify_admins, schedule_all

runtime.setup_logging()
log = logging.getLogger("bot")


async def on_startup(app: Application) -> None:
    app.bot_data["store"] = runtime.make_store()
    app.bot_data["http"] = runtime.make_http()
    schedule_all(app)
    await runtime.set_commands(app.bot)
    log.info("Bot started; channel=%s admins=%s data=%s", cfg.CHANNEL_ID, cfg.ADMIN_IDS, cfg.DATA_DIR)
    text = "🤖 ربات روشن شد. برای باز کردن پنل مدیریت /start را بفرستید."
    if cfg.ON_RAILWAY and not cfg.DATA_ON_VOLUME and cfg.STORAGE != "firestore":
        log.warning("No Railway volume attached: data in %s is lost on every redeploy", cfg.DATA_DIR)
        text += ("\n\n⚠️ روی Railway هیچ Volume وصل نیست؛ با هر دیپلوی تنظیمات، آهنگ‌ها و شناسه آخرین پست‌ها پاک "
                 "می‌شود و «حذف پست قبلی» کار نمی‌کند. در Railway روی سرویس راست‌کلیک کنید ← Add Volume ← "
                 "مسیر /data را بدهید.")
    await notify_admins(app, text)


async def on_shutdown(app: Application) -> None:
    http = app.bot_data.get("http")
    if http:
        await http.aclose()


def main() -> None:
    cfg.validate()
    app = (runtime.build_application(Application.builder())
           .get_updates_connect_timeout(30).get_updates_read_timeout(40).get_updates_pool_timeout(30)
           .post_init(on_startup)
           .post_shutdown(on_shutdown)
           .build())
    handlers.register(app)
    # note: polling removes a Cloud Run webhook; the Cloud Run service sets it again on its next start
    app.run_polling(allowed_updates=Update.ALL_TYPES, drop_pending_updates=True)


if __name__ == "__main__":
    main()
