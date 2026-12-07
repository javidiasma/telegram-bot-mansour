# Telegram Channel Bot

A Telegram bot that runs your channel on autopilot, managed from a button menu in the bot's private chat:

| Feature | What it does |
|---|---|
| 💵 Dollar rate | Posts the Tehran free-market dollar price from navasan.net every day at the time you choose, then deletes yesterday's post. |
| ✈️ IKA departures | Posts upcoming departing flights (from Flightradar24) every day at your time, then deletes the previous post. |
| 🎨 AI image | You send ONE message (what the poster is + the texts to show); the image model designs the whole poster, Persian text included, and shows a preview → post / ✏️ edit (describe a change; uses `/images/edits`, or rebuilds with the change if the provider can't edit) / regenerate / cancel. |
| 🎵 Song of the day | Send or forward many songs; the bot caches them and posts one per day at your time, cycling through all of them. |

Every job has: **Send now**, **Change time**, **On/Off**, and **Delete previous post** on/off.
Times are Tehran time. If a scheduled post fails, the bot retries after 5 minutes and messages you.

---

> **No server?** See [DEPLOY_CLOUD_RUN.md](DEPLOY_CLOUD_RUN.md) to run this on Google Cloud Run (serverless, webhook + Firestore).

## 1. Telegram setup

1. In Telegram open **@BotFather** → `/newbot` → copy the **token**.
2. Add the bot to your channel as an **administrator** with **Post messages** and **Delete messages** rights.
3. Your user id: after deploying, send `/id` to the bot (or use @userinfobot).

## 2. Put the code on GitHub

```bash
cd channel-bot
git init
git add .
git commit -m "Telegram channel bot"
git branch -M main
git remote add origin https://github.com/<your-username>/channel-bot.git
git push -u origin main
```
(Create the empty repository on github.com first — keep it **private**.)

## 3. Deploy on Railway

1. Go to **railway.com** → sign in with GitHub → **New Project** → **Deploy from GitHub repo** → pick `channel-bot`.
   Railway detects Python from `requirements.txt`; `railway.json` tells it to run `python -m bot`.
2. Open the service → **Variables** → **Raw Editor**, paste and fill:
   ```
   BOT_TOKEN=123456:ABC...
   ADMIN_IDS=11111111
   CHANNEL_ID=@your_channel
   DATA_DIR=/data
   SIGNATURE=@your_channel
   ```
   (All optional variables are listed in `.env.example`.)
3. **Add a volume** so settings and the song list survive redeploys: on the project canvas right-click the service (or press ⌘K / Ctrl+K) → **Add Volume** → mount path **`/data`**.
   The bot uses the volume automatically (`RAILWAY_VOLUME_MOUNT_PATH`). Without one, every redeploy wipes the
   database, so "delete previous post" can't find the old post; the bot warns admins about this at startup.
4. Click **Deploy**. Open **Deployments → View logs**; you should see `Bot started`, and the bot messages you "🤖 Bot started".
5. In Telegram send `/start` to your bot → set the times for each job → try **🚀 Send now** on each one.

> Run **one** replica only. Two copies of the same bot token conflict ("terminated by other getUpdates request").
> No public domain/port is needed — the bot uses long polling.

Every `git push` to `main` redeploys automatically.

## 4. Run locally (optional)

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # fill it in, then:
set -a; source .env; set +a   # with DATA_DIR=./data
python -m bot
```
Stop the Railway service while testing locally (same token).

---

## Notes on the data sources

- **navasan.net** — the home page HTML holds placeholder numbers that JavaScript replaces, so the bot reads
  `dayRates.php?item=usd_sell`, which has the real prices. If you buy an official key at navasan.net/api,
  set `NAVASAN_API_KEY` and the bot uses the API instead (more reliable).
- **Flightradar24** — ikac.ir doesn't answer servers outside Iran, so flights now come from
  Flightradar24's internal airport feed (not an official public API, so it may change or block without notice).
  The ikac.ir call is kept commented out in `jobs.build_flights`.
- **ikac.ir** — the page couldn't be inspected in advance, so the parser looks for a table with flight/destination
  columns (English or Persian headers). If **Send now** reports *"No departures table found"*, the page either
  loads flights with JavaScript or blocks non-Iranian servers. Fixes: set `PROXY_URL` to an Iran-located HTTP proxy,
  or point `FLIGHTS_URL` to the page/endpoint that actually returns the flight list (see your browser's DevTools →
  Network tab). The site's robots rules discourage automated access, so check you're OK using its data.
- **AI images** — one step: the admin's request is wrapped in poster-design rules (headline banner, icon badges,
  price badge, contact bar, Persian text exactly as written) and sent to an OpenAI-compatible image API (GapGPT by
  default; `IMAGE_MODEL`, portrait `IMAGE_SIZE=1024x1536`, `IMAGE_QUALITY=high`). If `CHAT_MODEL` is set, a chat model
  first writes a detailed English design brief. The model draws the text itself, so check spelling in the preview.

## Normal users

Anyone who isn't in `ADMIN_IDS` gets a welcome message (`WELCOME_TEXT`) and a
**✈️ پروازهای خروجی امروز IKA** button. It sends the same flights image the channel gets. One fetch is
reused for `USER_FLIGHTS_CACHE_MIN` minutes (default 10), so many users don't hit the flights source each time.
Users must be members of the channel first. Non-members get the join message (editable in the admin panel → 📝 پیام عضویت کانال; `JOIN_TEXT` is the default) with a join button and a
**✅ دنبال کردم** button that re-checks membership (the bot must be a channel admin for this check).
Users only see `/start` in the command menu; admins still see the admin commands.

## Project layout

```
bot/
  __main__.py      start-up, polling, scheduling on boot
  config.py        environment variables
  handlers.py      admin panel (buttons, time input, songs, AI flow) + normal-user menu
  jobs.py          building posts, posting, deleting previous post, daily schedule, retries
  storage.py       SQLite: settings, last message ids, song cache
  imagegen.py      AI poster prompt + image API (old background+overlay method kept, unused)
  persian.py       Persian digits & Jalali date
  sources/navasan.py   dollar rate
  sources/fr24.py      IKA departures from Flightradar24 (active)
  sources/ikac.py      IKA departures from ikac.ir (kept; its call is commented out in jobs.py)
```
