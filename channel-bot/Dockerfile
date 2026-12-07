# Container for Google Cloud Run (serverless). Railway keeps using railway.json + `python -m bot`.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 DATA_DIR=/app/data STORAGE=firestore
WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

# Persian fonts baked in, so the flights image doesn't download them on every cold start
ADD https://raw.githubusercontent.com/rastikerdar/vazirmatn/master/fonts/ttf/Vazirmatn-Bold.ttf /app/data/fonts/
ADD https://raw.githubusercontent.com/rastikerdar/vazirmatn/master/fonts/ttf/Vazirmatn-Regular.ttf /app/data/fonts/

COPY bot ./bot

CMD ["python", "-m", "bot.server"]
