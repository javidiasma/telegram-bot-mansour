# Serverless deploy on Google Cloud Run

Nothing runs between requests. Telegram sends each message to the bot's web address (webhook), and
Cloud Scheduler wakes the bot every 5 minutes to post whatever is due. Settings, songs and menu state live in
Firestore. Expected cost at this traffic: inside Google's free tier (Cloud Run, Firestore, Scheduler).

Run these in **Cloud Shell** (console.cloud.google.com → the `>_` button), from the `channel-bot` folder.
Replace `PROJECT`, `REGION` (e.g. `europe-west1`) and the bot values.

## 1. One-time setup
```bash
gcloud config set project PROJECT
gcloud services enable run.googleapis.com firestore.googleapis.com cloudscheduler.googleapis.com \
    cloudbuild.googleapis.com artifactregistry.googleapis.com
gcloud firestore databases create --location=REGION      # Native mode
```

## 2. Settings file
Create `env.yaml` (it is git-ignored; never commit it):
```yaml
BOT_TOKEN: "123456:ABC..."
ADMIN_IDS: "11111111"
CHANNEL_ID: "@your_channel"
SIGNATURE: "@your_channel"
WEBHOOK_SECRET: "put-a-long-random-string-here"   # letters, digits, _ and - only
# plus any optional values from .env.example, e.g. CHAT_API_KEY, IMAGE_MODEL ...
```

## 3. Deploy
```bash
gcloud run deploy mansour-bot --source . --region REGION \
    --allow-unauthenticated --max-instances 1 --timeout 300 --memory 512Mi \
    --env-vars-file env.yaml
```
`--max-instances 1` keeps one copy of the bot. Copy the service URL it prints, add it to `env.yaml` as
`WEBHOOK_URL: "https://….run.app"`, and run the same deploy command again. On start-up the bot registers
the webhook with Telegram and messages the admins.

## 4. Daily wake-up
```bash
gcloud scheduler jobs create http mansour-tick --location REGION --schedule "*/5 * * * *" \
    --uri "https://YOUR-SERVICE-URL/tick" --http-method POST \
    --headers "X-Bot-Secret=THE-SAME-WEBHOOK_SECRET" --attempt-deadline 300s
```
A post goes out within 5 minutes of its chosen time (Tehran time). A failed post is tried once more on the
next wake-up and the admins are messaged.

## 5. Copy the old data from Railway (optional, once)
Download `bot.sqlite3` from the Railway volume, put it in Cloud Shell, then:
```bash
pip install -r requirements.txt
FIRESTORE_PROJECT=PROJECT python -m bot.migrate bot.sqlite3
```
(Cloud Shell is already signed in to Google.) Songs keep their numbers and play counts.

## Notes
- Keep Railway **stopped**: two copies using one token fight over it. Polling mode (`python -m bot`) still works
  locally, but it removes the webhook; the Cloud Run service restores it on its next start.
- A repeated delivery of the same Telegram update is ignored, so a slow AI poster isn't made twice.
- Google Cloud needs a billing card on the account even when usage stays free.
