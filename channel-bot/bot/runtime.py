"""Start-up pieces shared by polling mode (__main__.py) and webhook mode (server.py)."""
import logging

import httpx
from telegram import BotCommand, BotCommandScopeChat
from telegram.error import TelegramError

from . import config as cfg

log = logging.getLogger("bot")

BROWSER_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/130.0 Safari/537.36")


def setup_logging() -> None:
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s", level=logging.INFO)
    logging.getLogger("httpx").setLevel(logging.WARNING)


def make_store():
    if cfg.STORAGE == "firestore":
        from .firestore_storage import FirestoreStorage
        return FirestoreStorage(cfg.DEFAULT_TIMES, cfg.FIRESTORE_PROJECT, cfg.FIRESTORE_DATABASE)
    from .storage import Storage
    return Storage(cfg.DATA_DIR / "bot.sqlite3", cfg.DEFAULT_TIMES)


def make_http() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=30, follow_redirects=True, proxy=cfg.PROXY_URL,
        headers={"User-Agent": BROWSER_UA, "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.8"},
    )


def build_application(builder):
    """Shared Application settings: Tehran time and generous Telegram timeouts."""
    from telegram.ext import Defaults
    return (builder
            .token(cfg.BOT_TOKEN)
            .defaults(Defaults(tzinfo=cfg.TZ))
            # generous timeouts: slow or VPN connections to Telegram otherwise fail with "Timed out"
            .connect_timeout(30).read_timeout(30).write_timeout(60).pool_timeout(30)
            .media_write_timeout(120))


async def set_commands(bot) -> None:
    # normal users only see /start; each admin sees the admin commands in their own chat
    await bot.set_my_commands([BotCommand("start", "شروع")])
    for admin in cfg.ADMIN_IDS:
        try:
            await bot.set_my_commands([
                BotCommand("start", "باز کردن پنل مدیریت"),
                BotCommand("cancel", "لغو مرحله فعلی"),
                BotCommand("id", "نمایش شناسه تلگرام شما"),
            ], scope=BotCommandScopeChat(admin))
        except TelegramError:   # admin hasn't started the bot yet
            log.warning("Could not set commands for admin %s", admin)
