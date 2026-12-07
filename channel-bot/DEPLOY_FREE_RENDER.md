# Free deploy with no payment card: Render + Firebase (Spark) + cron-job.org

Same serverless bot as DEPLOY_CLOUD_RUN.md, but on services that (as far as their docs say) don't ask for a card.
Check each sign-up page first; if one asks for a card, stop there.

| Part | Service | Why |
|---|---|---|
| Web server for the bot | Render, Free web service | runs the Docker image; sleeps after 15 min idle, wakes on a request (about 1 minute) |
| Settings, songs, menu state | Firebase Firestore, Spark plan | no billing account needed; 20,000 writes and 50,000 reads a day free |
| Wake-up every 5 minutes | cron-job.org | free web cron; also keeps Render awake |

## 1. Firebase (database)
1. console.firebase.google.com → **Add project** (stay on the free Spark plan; skip Analytics).
2. **Build → Firestore Database → Create database** → pick a location → start in **production mode**.
3. **Project settings (gear) → Service accounts → Generate new private key.** A `.json` file downloads.
   Treat it like a password; never put it in GitHub or in chat.

## 2. Render (web server)
1. render.com → sign up with GitHub → **New → Web Service** → pick `telegram-bot-mansour`.
2. **Root Directory** `channel-bot`, **Language/Runtime** Docker, **Instance type** Free, **Health Check Path** `/`.
3. **Environment variables:**
   ```
   BOT_TOKEN, ADMIN_IDS, CHANNEL_ID, SIGNATURE     (as on Railway)
   WEBHOOK_SECRET=<long random string, letters/digits/_/- only>
   STORAGE=firestore
   FIRESTORE_CREDENTIALS_JSON=<open the downloaded .json file and paste its whole content>
   ```
   plus `CHAT_API_KEY`, `IMAGE_MODEL`... if you use AI posters.
4. Create the service. When it finishes, copy its address (`https://<name>.onrender.com`), add the variable
   `WEBHOOK_URL=<that address>` and save. Render redeploys and the bot registers its webhook and messages the admins.

## 3. cron-job.org (daily wake-up)
Create a cron job: URL `https://<name>.onrender.com/tick`, every **5 minutes**, **Advanced → Request method POST**,
header `X-Bot-Secret: <the same WEBHOOK_SECRET>`.
A post goes out within 5 minutes of its chosen time (Tehran time).

## Limits to know
- After 15 idle minutes Render sleeps; the 5-minute cron keeps it awake (about 744 of the 750 free hours a month).
- A message sent while it sleeps is answered after a cold start of about a minute.
- Render's free plan has no disk and its free Postgres expires after 30 days, which is why the data is in Firestore.
- If Firestore's daily free quota is ever used up, the bot stops saving until the next day.
