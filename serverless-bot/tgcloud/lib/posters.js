// Making AI posters in the background: starting one, and the work done by tasks/makePoster.js.
import { api, fetch, FormData, InputFile, tasks } from 'sdk';
import {
  buildPosterPrompt, canTryFallback, editImage, friendly, generateImage, isEditUnsupported, isTemporary, toPhoto,
  writeBrief,
} from './imagegen.js';
import { posterFailed, posterPreview } from './keyboards.js';
import { cfg } from './settings.js';
import { getState, updateState } from './store.js';

const http = { fetch, FormData, InputFile };
const MAX_ATTEMPTS = 2;                 // GapGPT often rejects one request and accepts the next one
const RETRY_DELAY = 6;                  // seconds
export const PREVIEW_CAPTION = 'پیش‌نمایش — در کانال ارسال شود؟';

const imageService = (model) => ({
  baseUrl: cfg.IMAGE_API_BASE_URL, apiKey: cfg.IMAGE_API_KEY, model, size: cfg.IMAGE_SIZE, quality: cfg.IMAGE_QUALITY,
});

/**
 * Saves the poster request and queues the task. `change(ai)` may modify the poster data first.
 * The new request id makes any poster still being made for this admin obsolete.
 */
export async function startPoster(chatId, userId, mode, change = (ai) => ai) {
  const requestId = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  await updateState(userId, (s) => {
    s.ai = { ...change(s.ai || {}), request_id: requestId };
  });
  try {
    await tasks.enqueue('makePoster', { chatId, userId, mode, attempt: 1, requestId });
  } catch (e) {
    console.error('could not queue the poster task', e);
    await reportFailure({ chatId, userId, mode }, e);
  }
}

async function reportFailure({ chatId, userId, mode }, error) {
  const { ai } = await getState(userId);
  await api.sendMessage({
    chat_id: chatId,
    text: `❌ ساخت تصویر انجام نشد: ${friendly(error)}`,
    reply_markup: posterFailed(mode, Boolean(ai?.file_id)),
  });
}

/** The poster data, or null if the admin cancelled or started another poster since this one was requested. */
async function currentPoster({ userId, requestId }) {
  const { ai } = await getState(userId);
  return ai && ai.request_id === requestId ? ai : null;
}

/** Edits the current poster. Returns null if the image service can't edit. */
async function edited(ai) {
  const bytes = await api.getFileContent(ai.file_id);
  try {
    return await editImage(http, imageService(cfg.IMAGE_MODEL), bytes, ai.edits[ai.edits.length - 1]);
  } catch (e) {
    if (!isEditUnsupported(e)) throw e;
    console.warn('image edit not supported; rebuilding with the change:', e.message);
    return null;
  }
}

/** Returns { image, note }, or { retry } with the input for a second attempt. */
async function makeImage(ai, input) {
  let note = '';
  if (input.mode === 'edit' && ai.file_id && ai.edits?.length) {
    const image = input.rebuild ? null : await edited(ai);
    if (image) return { image, note };
    note = '\n(ویرایش مستقیم در این سرویس ممکن نبود؛ پوستر با تغییرات شما از نو ساخته شد.)';
  }
  const brief = input.brief ?? await writeBrief(
    http, { baseUrl: cfg.CHAT_API_BASE_URL, apiKey: cfg.CHAT_API_KEY, model: cfg.CHAT_MODEL }, ai.request);
  const prompt = buildPosterPrompt(ai.request, brief, ai.edits);
  try {
    return { image: await generateImage(http, imageService(cfg.IMAGE_MODEL), prompt), note };
  } catch (e) {
    if (isTemporary(e) && input.attempt < MAX_ATTEMPTS) {
      console.warn('image API failed; trying again shortly:', e.message);
      // keep what is already known, so the second attempt goes straight to making the image
      return { retry: { ...input, attempt: input.attempt + 1, rebuild: true, ...(brief ? { brief } : {}) } };
    }
    const fallback = cfg.IMAGE_FALLBACK_MODEL;
    if (!fallback || fallback === cfg.IMAGE_MODEL || !canTryFallback(e)) throw e;
    console.warn(`image model ${cfg.IMAGE_MODEL} failed; trying ${fallback}:`, e.message);
    note += `\n(با مدل جایگزین ${fallback} ساخته شد.)`;
    return { image: await generateImage(http, imageService(fallback), prompt), note };
  }
}

/** Builds a new poster (mode "create") or edits the last one (mode "edit"), and sends the preview. */
export async function makePoster(input) {
  const { chatId, userId, requestId } = input;
  const ai = await currentPoster(input);
  if (!ai) return;
  let sent;
  try {
    await api.sendChatAction({ chat_id: chatId, action: 'upload_photo' });
    const { image, note, retry } = await makeImage(ai, input);
    if (retry) {
      await tasks.enqueue('makePoster', retry, { delay: RETRY_DELAY });
      return;
    }
    if (!(await currentPoster(input))) return;
    sent = await api.sendPhoto({
      chat_id: chatId, photo: toPhoto(http, image), caption: PREVIEW_CAPTION + note, reply_markup: posterPreview,
    });
  } catch (e) {
    console.error('image generation failed', e);
    if (await currentPoster(input)) await reportFailure(input, e);
    return;
  }
  const saved = await updateState(userId, (s) => {
    if (s.ai?.request_id !== requestId) return false;
    s.ai.file_id = sent.photo[sent.photo.length - 1].file_id;
    return true;
  });
  // cancelled while the preview was being sent: its buttons would act on a different poster
  if (!saved) await api.deleteMessage({ chat_id: chatId, message_id: sent.message_id });
}
