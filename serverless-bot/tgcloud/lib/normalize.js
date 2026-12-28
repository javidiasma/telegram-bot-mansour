// Turns the raw values of config.js into the settings the bot uses (same rules as channel-bot/bot/config.py).

const DEFAULT_WELCOME =
  'سلام {name} 👋\n' +
  'من کارمند هوشمند منصورتراولز هستم. چطور می‌تونم کمکت کنم؟\n\n' +
  'برای دیدن پروازهای خروجی امروز فرودگاه امام خمینی، دکمه پایین را بزن 👇';
const DEFAULT_JOIN =
  'برای استفاده از خدمات ربات، اول عضو کانال ما شوید 🙏\n\n' +
  'بعد از عضویت، دکمه «✅ دنبال کردم» را بزنید.';

function adminIds(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(',');
  return new Set(list.map((x) => String(x).trim()).filter(Boolean).map(Number).filter(Number.isInteger));
}

function chatId(value) {
  const s = String(value ?? '').trim();
  if (/^-*\d+$/.test(s)) return Number(s);
  return !s || s.startsWith('@') ? s : '@' + s;
}

function int(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
}

export function normalize(raw) {
  const text = (value) => String(value || '').replaceAll('\\n', '\n');
  return {
    ADMIN_IDS: adminIds(raw.ADMIN_IDS),
    CHANNEL_ID: chatId(raw.CHANNEL_ID),
    SIGNATURE: raw.SIGNATURE || '',
    DEFAULT_TIMES: {
      dollar: raw.DEFAULT_DOLLAR_TIME || '10:00',
      flights: raw.DEFAULT_FLIGHTS_TIME || '08:00',
      songs: raw.DEFAULT_SONGS_TIME || '21:00',
    },
    NAVASAN_ITEM: raw.NAVASAN_ITEM || 'usd_sell',
    NAVASAN_API_KEY: raw.NAVASAN_API_KEY || '',
    NAVASAN_API_URL: raw.NAVASAN_API_URL || 'http://api.navasan.tech/latest/',
    FLIGHTS_MAX: Math.max(1, Math.min(int(raw.FLIGHTS_MAX, 12), 12)),
    IMAGE_API_BASE_URL: raw.IMAGE_API_BASE_URL || raw.CHAT_API_BASE_URL || 'https://api.gapgpt.app/v1',
    IMAGE_API_KEY: raw.IMAGE_API_KEY || raw.CHAT_API_KEY || raw.OPENAI_API_KEY || '',
    IMAGE_MODEL: raw.IMAGE_MODEL || 'gpt-image-1',
    IMAGE_SIZE: raw.IMAGE_SIZE || '1024x1536',
    IMAGE_QUALITY: raw.IMAGE_QUALITY || 'high',
    IMAGE_FALLBACK_MODEL: raw.IMAGE_FALLBACK_MODEL || '',
    CHAT_API_BASE_URL: raw.CHAT_API_BASE_URL || '',
    CHAT_API_KEY: raw.CHAT_API_KEY || '',
    CHAT_MODEL: raw.CHAT_MODEL || '',
    WELCOME_TEXT: text(raw.WELCOME_TEXT) || DEFAULT_WELCOME,
    JOIN_TEXT: text(raw.JOIN_TEXT) || DEFAULT_JOIN,
    CHANNEL_LINK: raw.CHANNEL_LINK || '',
    USER_FLIGHTS_CACHE_MIN: int(raw.USER_FLIGHTS_CACHE_MIN, 10),
  };
}
