// Example of tgcloud/lib/config.js, with fake values.
// Copy it to tgcloud/lib/config.js and fill in your own. That file is git-ignored: never commit it.
// An empty value ('') means "use the default".

// ---------- required ----------
// your Telegram user id (send /id to the bot); several admins: [11111111, 22222222]
export const ADMIN_IDS = [11111111];
// channel username, or numeric id like -1001234567890
export const CHANNEL_ID = '@your_channel';

// ---------- channel posts ----------
// line added under every channel post
export const SIGNATURE = '@your_channel';
// default daily times (HH:MM, Tehran time); the admin can change them in the bot
export const DEFAULT_DOLLAR_TIME = '10:00';
export const DEFAULT_FLIGHTS_TIME = '08:00';
export const DEFAULT_SONGS_TIME = '21:00';
// usd_sell, usd_buy, ...
export const NAVASAN_ITEM = 'usd_sell';
// official navasan API key (more reliable than reading the page)
export const NAVASAN_API_KEY = '';
export const NAVASAN_API_URL = 'http://api.navasan.tech/latest/';
// flights in the message (1-12)
export const FLIGHTS_MAX = 12;

// ---------- AI posters (GapGPT or any OpenAI-compatible service) ----------
// optional chat model that writes the poster brief
export const CHAT_API_BASE_URL = 'https://api.gapgpt.app/v1';
export const CHAT_API_KEY = 'sk-fake-key';
export const CHAT_MODEL = '';
// empty address or key = the CHAT_API_* values above
export const IMAGE_API_BASE_URL = '';
export const IMAGE_API_KEY = '';
export const OPENAI_API_KEY = '';
export const IMAGE_MODEL = 'gpt-image-1';
// 1024x1536 portrait, 1536x1024 landscape, 1024x1024 square; quality low / medium / high
export const IMAGE_SIZE = '1024x1536';
export const IMAGE_QUALITY = 'high';
// optional second image model, used if the main one keeps failing
export const IMAGE_FALLBACK_MODEL = '';

// ---------- normal users ----------
// welcome text; {name} = first name, \n = new line (empty = built-in Persian text)
export const WELCOME_TEXT = '';
// message to people who haven't joined the channel (empty = built-in Persian text)
export const JOIN_TEXT = '';
// join link; only needed if CHANNEL_ID is numeric
export const CHANNEL_LINK = '';
// minutes one fetch of the flights list is reused for users
export const USER_FLIGHTS_CACHE_MIN = 10;
