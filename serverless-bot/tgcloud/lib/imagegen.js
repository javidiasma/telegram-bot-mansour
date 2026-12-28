// AI poster images: prompts, and calls to an OpenAI-compatible image API (GapGPT, OpenAI, ...).
//
// The admin writes one request; the image model designs the whole poster, Persian text included.
// `http` is { fetch, FormData, InputFile } from the SDK, passed in so this file can be tested in plain Node.
import { decodeBase64 } from './base64.js';
import { clip } from './text.js';

export const POSTER_RULES =
  'Design a professional, eye-catching Persian (Farsi) social-media advertising poster for a travel agency, '
  + 'in vertical portrait format, like a top Instagram ad by an Iranian graphic designer. Use a stunning, '
  + 'photorealistic, high-detail scene that fits the subject as the background, with cinematic warm lighting '
  + 'and rich colors. Lay out the information in clear, well-designed graphic elements: a big bold headline in'
  + ' a decorative brush-stroke or ribbon banner at the top; small rounded pill badges, each with a simple '
  + 'icon (calendar for dates, plate/cloche for meals, plane, hotel, etc.); a bold red price badge if there is'
  + ' a price; and a contact bar with a phone icon at the bottom if there is a phone number. Strong contrast '
  + 'so every word is easy to read. All text must be in Persian (Farsi), right-to-left, using a bold modern '
  + 'Persian typeface (like Vazirmatn or Lalezar), with correctly connected letters, spelled EXACTLY as given;'
  + ' Persian digits. Write only the texts given below; do not invent extra words, slogans, logos or '
  + 'watermarks. The request may also contain instructions to you (words like poster/پوستر, design, image, or '
  + 'a description of the scene and mood): follow them, but never print them on the poster - only print the '
  + 'actual information (destination/title, dates, meal plan, hotel, price, phone, etc.).';

export const PROMPT_SYSTEM =
  'You turn a travel agency admin\'s short request (usually Persian) into a prompt for an AI image model that'
  + ' designs a complete Persian advertising poster. Reply with ONE English prompt of at most 180 words: '
  + 'describe the background scene and mood in detail, then list every text element that must appear, each in '
  + 'double quotes, copied EXACTLY in Persian from the request (title, dates, meal plan, price, phone, etc.), '
  + 'saying where each goes (headline banner at top, icon pill badges, red price badge, contact bar at '
  + 'bottom). Do not translate, add or change any Persian text. Reply with the prompt only.';

export const EDIT_RULES =
  'Edit this Persian (Farsi) advertising poster. Apply ONLY the change described below and keep everything '
  + 'else the same: layout, background, colors, style, and every Persian text exactly as it is (same spelling,'
  + ' correctly connected right-to-left letters, Persian digits), unless the change is about that text. If the'
  + ' change gives new Persian text, write it exactly as given.\n\nRequested change (may be in Persian):\n';

export function buildPosterPrompt(request, brief, edits) {
  // the admin's own words always go in, so no text is lost even if the brief missed something
  const parts = [POSTER_RULES];
  if (brief) parts.push(`Design brief: ${brief}`);
  parts.push(`The admin's request (in Persian), with the exact texts to show on the poster:\n${request}`);
  if (edits?.length) {
    parts.push('Changes the admin asked for after seeing earlier versions (apply all of them; '
      + `they override the request where they conflict):\n${edits.map((e) => `- ${e}`).join('\n')}`);
  }
  return parts.join('\n\n');
}

// ------------------------------------------------------------------ errors
const TEMPORARY = [403, 408, 429, 500, 502, 503, 504];              // usually gone on the next try
const EDIT_UNSUPPORTED = [400, 403, 404, 405, 415, 422, 501];       // can't edit images -> rebuild instead
export const PHOTO_LIMIT = 10 * 1024 * 1024;                        // Telegram's limit for an uploaded photo

export class ImageError extends Error {
  constructor(message, status = null) {
    super(message);
    this.status = status;
  }
}

export const isTemporary = (e) => e instanceof ImageError && TEMPORARY.includes(e.status);
export const isEditUnsupported = (e) => e instanceof ImageError && EDIT_UNSUPPORTED.includes(e.status);
/** A wrong key or an empty account won't be fixed by another model. */
export const canTryFallback = (e) => e instanceof ImageError && ![401, 402].includes(e.status);

/** Short Persian explanation for the admin; the full error goes to the log. */
export function friendly(e) {
  const message = String(e?.description || e?.message || e);
  const status = e?.status;
  if ([403, 429, 500, 502, 503, 504].includes(status) && message.includes('api_provider_error')) {
    return 'سرویس GapGPT درخواست را به سرویس تصویر نرساند (خطای موقت سمت GapGPT، کد '
      + `${status}). چند دقیقه دیگر «تلاش دوباره» را بزنید. اگر مدام تکرار شد، اعتبار حساب و دسترسی `
      + 'به مدل تصویر را در پنل GapGPT چک کنید یا IMAGE_FALLBACK_MODEL را تنظیم کنید.';
  }
  if (status === 401) {
    return 'کلید API سرویس تصویر نامعتبر است (کد ۴۰۱). IMAGE_API_KEY / CHAT_API_KEY را در config.js چک کنید.';
  }
  if (status === 402) return 'اعتبار حساب GapGPT تمام شده است (کد ۴۰۲).';
  return message;
}

// ------------------------------------------------------------------ API calls
const endpoint = (baseUrl, path) => baseUrl.replace(/\/+$/, '') + path;
const jsonPost = (apiKey, body) => ({
  method: 'POST',
  headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Optional: a chat model turns the request into a detailed brief. Returns null on any failure. */
export async function writeBrief(http, { baseUrl, apiKey, model }, request) {
  if (!baseUrl || !apiKey || !model) return null;
  try {
    const res = await http.fetch(endpoint(baseUrl, '/chat/completions'), jsonPost(apiKey, {
      model,
      max_tokens: 500,
      temperature: 0.6,
      messages: [{ role: 'system', content: PROMPT_SYSTEM }, { role: 'user', content: request }],
    }));
    if (res.status !== 200) {
      console.warn('prompt writer returned', res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const content = (await res.json()).choices[0].message.content.trim().replace(/^"+|"+$/g, '');
    return clip(content, 1500) || null;
  } catch (e) {
    console.error('prompt writer failed', e);
    return null;
  }
}

/** Returns { bytes } or { url }. */
async function readImage(res) {
  const text = await res.text();
  if (res.status >= 400) throw new ImageError(`خطای سرویس تصویر (${res.status}): ${clip(text, 300)}`, res.status);
  let item;
  try {
    [item] = JSON.parse(text).data;
  } catch {
    item = null;
  }
  if (!item) throw new ImageError(`پاسخ نامعتبر از سرویس تصویر: ${clip(text, 300)}`);
  if (item.b64_json) return { bytes: decodeBase64(item.b64_json) };
  if (item.url) return { url: item.url };
  throw new ImageError('سرویس تصویر هیچ تصویری برنگرداند.');
}

function checkSettings({ baseUrl, apiKey, model }) {
  if (!baseUrl || !apiKey || !model) {
    throw new ImageError('سرویس ساخت تصویر تنظیم نشده است (IMAGE_API_BASE_URL / IMAGE_API_KEY / IMAGE_MODEL).');
  }
}

/** One call to /images/generations. A temporary error is thrown: the task retries later, as it can't sleep. */
export async function generateImage(http, service, prompt) {
  checkSettings(service);
  const { baseUrl, apiKey, model, size, quality } = service;
  const url = endpoint(baseUrl, '/images/generations');
  const body = { model, prompt, size, n: 1 };
  if (quality) body.quality = quality;
  let res = await http.fetch(url, jsonPost(apiKey, body));
  if (res.status === 400 && (quality || size !== '1024x1024')) {
    // some models reject these options: try again with the plain defaults
    console.warn('image API rejected size/quality; retrying with defaults:', (await res.text()).slice(0, 200));
    res = await http.fetch(url, jsonPost(apiKey, { model, prompt, n: 1, size: '1024x1024' }));
  }
  return readImage(res);
}

/** Sends the current poster and the requested change to /images/edits. */
export async function editImage(http, service, image, change) {
  checkSettings(service);
  const { baseUrl, apiKey, model, size, quality } = service;
  const form = new http.FormData();
  form.append('model', model);
  form.append('prompt', EDIT_RULES + change);
  form.append('n', '1');
  if (size) form.append('size', size);
  if (quality) form.append('quality', quality);
  form.append('image', imageFile(http, image));
  const res = await http.fetch(endpoint(baseUrl, '/images/edits'), {
    method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form,
  });
  return readImage(res);
}

// ------------------------------------------------------------------ files
/** Names the file after its real type (Telegram returns previews as JPEG; the API usually returns PNG). */
export function imageFile({ InputFile }, bytes) {
  const [extension, type] = bytes[0] === 0xff && bytes[1] === 0xd8 ? ['jpg', 'image/jpeg']
    : bytes[0] === 0x52 && bytes[1] === 0x49 ? ['webp', 'image/webp']
      : ['png', 'image/png'];
  return new InputFile(bytes, `poster.${extension}`, { type });
}

/** What to pass to sendPhoto: an uploaded file, or the address for Telegram to download. */
export function toPhoto(http, image) {
  if (image.url) return image.url;
  if (image.bytes.length > PHOTO_LIMIT) {
    throw new ImageError('حجم تصویر از ۱۰ مگابایت بیشتر است و تلگرام آن را به‌صورت عکس قبول نمی‌کند. '
      + 'IMAGE_QUALITY یا IMAGE_SIZE را در config.js کمتر کنید و دوباره امتحان کنید.');
  }
  return imageFile(http, image.bytes);
}
