// The admin panel: commands, buttons, free text and songs.
import { api } from 'sdk';
import { postJob } from './jobs.js';
import {
  backToMenu, backToSongs, confirmClearSongs, jobMenu, joinTextMenu, mainMenu, posterPreview, songsDone, TITLES,
} from './keyboards.js';
import { toEn, toFa } from './persian.js';
import { PREVIEW_CAPTION, startPoster } from './posters.js';
import { nextRun } from './schedule.js';
import { cfg } from './settings.js';
import {
  addSong, clearAwait, clearSongs, countAddedSong, deleteSetting, deleteSong, finishAddingSongs, getJob, getSetting,
  getState, JOB_NAMES, listSongs, setAwait, setSetting, songCount, startAddingSongs, updateJob, updateState,
} from './store.js';
import { clip, errText, esc } from './text.js';
import { currentJoinText } from './users.js';

const MENU_TEXT = 'پنل مدیریت — یکی از گزینه‌ها را انتخاب کنید:';
const JOB_ACTIONS = ['job', 'now', 'time', 'toggle', 'delprev'];

// ------------------------------------------------------------------ sending
const HTML = { parse_mode: 'HTML' };
const send = (chatId, text, extra = {}) => api.sendMessage({ chat_id: chatId, text, ...extra });

/** Pressing the same button twice makes an identical edit, which Telegram reports as an error. */
async function ignoreNotModified(call) {
  try {
    await call;
  } catch (e) {
    if (!String(e?.description).includes('message is not modified')) throw e;
  }
}

const target = (q) => ({ chat_id: q.message.chat.id, message_id: q.message.message_id });
const edit = (q, text, extra = {}) => ignoreNotModified(api.editMessageText({ ...target(q), text, ...extra }));
const removeButtons = (q) => ignoreNotModified(api.editMessageReplyMarkup(target(q)));

// ------------------------------------------------------------------ screens
async function jobText(name, job) {
  const last = job.last_sent_at ? job.last_sent_at.replace('T', ' ').slice(0, 16) : '—';
  const lines = [
    `<b>${TITLES[name]}</b>`,
    `ساعت ارسال روزانه: <b>${toFa(job.time)}</b> (به وقت تهران)`,
    `وضعیت: ${job.enabled ? '✅ روشن' : '⛔ خاموش'} · اجرای بعدی: ${nextRun(job, Date.now())}`,
    `حذف پست قبلی: ${job.delete_prev ? 'بله' : 'خیر'}`,
    `آخرین ارسال: ${toFa(last)}`,
  ];
  if (name === 'songs') lines.push(`تعداد آهنگ‌های ذخیره‌شده: <b>${toFa(await songCount())}</b>`);
  return lines.join('\n');
}

/** The settings screen of a job, with an optional message above it. */
async function jobScreen(name, prefix = '') {
  const job = await getJob(name);
  return [prefix + await jobText(name, job), { ...HTML, reply_markup: jobMenu(job, name) }];
}

async function joinTextScreen(prefix = '') {
  const isCustom = Boolean(await getSetting('join_text'));
  const text = '📝 <b>پیام عضویت کانال</b>\n'
    + 'این پیام به کاربرانی نشان داده می‌شود که هنوز عضو کانال نیستند '
    + '(زیر آن دکمه‌های «عضویت در کانال» و «دنبال کردم» می‌آید).\n\n'
    + `متن فعلی${isCustom ? '' : ' (پیش‌فرض)'}:\n`
    + `<blockquote>${esc(await currentJoinText())}</blockquote>`;
  return [prefix + text, { ...HTML, reply_markup: joinTextMenu(isCustom) }];
}

// ------------------------------------------------------------------ buttons
export async function handleAdminButton(q) {
  await api.answerCallbackQuery({ callback_query_id: q.id });
  const [action, arg = ''] = (q.data || '').split(/:(.*)/s);
  if (JOB_ACTIONS.includes(action)) {
    if (JOB_NAMES.includes(arg)) await jobButton(q, action, arg);
  } else if (action === 'menu') {
    await clearAwait(q.from.id);
    await edit(q, MENU_TEXT, { reply_markup: mainMenu });
  } else if (action === 'songs') {
    await songsButton(q, arg);
  } else if (action === 'ai') {
    await posterButton(q, arg);
  } else if (action === 'jointext') {
    await joinTextButton(q, arg);
  } else if (action === 'status') {
    const parts = [`کانال: <code>${esc(cfg.CHANNEL_ID)}</code>`];
    for (const name of JOB_NAMES) parts.push(await jobText(name, await getJob(name)));
    parts.push(`سرویس ساخت تصویر: ${esc(cfg.IMAGE_API_BASE_URL)} · مدل ${esc(cfg.IMAGE_MODEL)}`);
    if (cfg.CHAT_API_KEY) parts.push(`نوشتن توضیح تصویر با مدل: ${esc(cfg.CHAT_MODEL)}`);
    await edit(q, parts.join('\n\n'), { ...HTML, reply_markup: backToMenu });
  }
}

async function jobButton(q, action, name) {
  if (action === 'time') {
    await setAwait(q.from.id, 'time', name);
    await edit(q, `ساعت جدید ارسال روزانه برای ${TITLES[name]} را به شکل <b>ساعت:دقیقه</b> بفرستید `
      + '(۲۴ ساعته، به وقت تهران). مثال: <code>09:30</code> یا <code>۲۱:۰۰</code>\n'
      + 'برای انصراف /cancel را بفرستید.', HTML);
    return;
  }
  let prefix = '';
  if (action === 'now') {
    await edit(q, `⏳ در حال ارسال ${TITLES[name]}…`);
    try {
      prefix = `✅ ${esc(await postJob(name))}\n\n`;
    } catch (e) {
      console.error(`manual ${name} failed`, e);
      prefix = `❌ ارسال انجام نشد: ${esc(errText(e))}\n\n`;
    }
  } else if (action === 'toggle') {
    await updateJob(name, { enabled: !(await getJob(name)).enabled });
  } else if (action === 'delprev') {
    await updateJob(name, { delete_prev: !(await getJob(name)).delete_prev });
  }
  await edit(q, ...await jobScreen(name, prefix));
}

async function joinTextButton(q, arg) {
  if (arg === 'edit') {
    await setAwait(q.from.id, 'join_text');
    await edit(q, 'متن جدید پیام عضویت را بفرستید.\nبرای انصراف /cancel را بفرستید.');
    return;
  }
  if (arg === 'reset') await deleteSetting('join_text');
  await edit(q, ...await joinTextScreen());
}

async function songsButton(q, arg) {
  if (arg === 'add') {
    await startAddingSongs(q.from.id);
    await edit(q, '🎵 هر تعداد آهنگ که می‌خواهید بفرستید یا فوروارد کنید (فایل صوتی یا فایل موسیقی).\n'
      + 'همه ذخیره می‌شوند و هر روز در ساعت تعیین‌شده یکی از آن‌ها در کانال ارسال می‌شود.\n\n'
      + 'وقتی تمام شد، دکمه <b>تمام شد</b> را بزنید.', { ...HTML, reply_markup: songsDone });
  } else if (arg === 'done') {
    const added = await finishAddingSongs(q.from.id);
    await edit(q, ...await jobScreen('songs',
      `✅ ${toFa(added)} آهنگ جدید اضافه شد. مجموع: ${toFa(await songCount())}\n\n`));
  } else if (arg === 'list') {
    await edit(q, await songListText(), { ...HTML, reply_markup: backToSongs });
  } else if (arg === 'clear') {
    await edit(q, 'همه آهنگ‌های ذخیره‌شده حذف شوند؟ این کار برگشت‌پذیر نیست.', { reply_markup: confirmClearSongs });
  } else if (arg === 'clear_yes') {
    await edit(q, ...await jobScreen('songs', `${toFa(await clearSongs())} آهنگ حذف شد.\n\n`));
  }
}

async function songListText() {
  const songs = await listSongs(40);
  if (!songs.length) return 'هنوز آهنگی ذخیره نشده است.';
  let text = songs.map((s) => `#${s.id} · ${esc(s.title || 'بدون نام')}`
    + `${s.performer ? ` — ${esc(s.performer)}` : ''} · ${toFa(s.sent_count)} بار ارسال شده`).join('\n');
  const more = (await songCount()) - songs.length;
  if (more > 0) text += `\n… و ${toFa(more)} آهنگ دیگر`;
  return `${text}\n\nبرای حذف یک آهنگ بفرستید: <code>/delsong شماره</code>\nمثال: <code>/delsong 5</code>`;
}

// ------------------------------------------------------------------ AI poster buttons
async function posterButton(q, arg) {
  const chatId = q.message.chat.id;
  const userId = q.from.id;
  if (arg === 'start') {
    await setAwait(userId, 'ai_request');
    await edit(q, '🎨 در یک پیام بنویسید پوستر درباره چیست و چه متن‌هایی روی آن بیاید. مثلاً:\n\n'
      + '<i>پوستر تور کویر مصر، ۱۰ تا ۱۲ دی، فول برد، قیمت ۱ تومن، '
      + 'برای اطلاعات بیشتر با ۰۲۱۴۸۴۰۷ تماس بگیر. حال‌وهوای غروب کویر با شتر، چادر و فانوس.</i>\n\n'
      + 'متن‌ها را دقیقاً همان‌طور که باید روی تصویر بیاید بنویسید؛ هرچه کوتاه‌تر، دقیق‌تر نوشته می‌شود.\n'
      + 'برای انصراف /cancel را بفرستید.', HTML);
    return;
  }
  const { ai } = await getState(userId);
  if (arg === 'retry') {
    if (!ai?.request) {
      await send(chatId, 'چیزی برای ساخت دوباره نیست. از 🎨 ساخت تصویر دوباره شروع کنید.');
      return;
    }
    await send(chatId, '⏳ در حال ساخت یک نسخه دیگر… (ممکن است یکی دو دقیقه طول بکشد)');
    await startPoster(chatId, userId, 'create');
  } else if (arg === 'edit') {
    if (!ai?.request) {
      await send(chatId, 'تصویری برای ویرایش نیست. از 🎨 ساخت تصویر دوباره شروع کنید.');
      return;
    }
    await setAwait(userId, 'ai_edit');
    await send(chatId, '✏️ بنویسید چه چیزی در همین تصویر عوض شود، مثلاً:\n\n'
      + '<i>قیمت را ۲ میلیون تومان کن</i>\n<i>پس‌زمینه را شب پرستاره کن</i>\n<i>شتر را حذف کن</i>\n\n'
      + 'بقیه تصویر تا حد ممکن همان‌طور می‌ماند. برای انصراف /cancel را بفرستید.', HTML);
  } else if (arg === 'redo') {
    if (!ai?.edits?.length) {
      await send(chatId, 'چیزی برای ساخت دوباره نیست. از 🎨 ساخت تصویر دوباره شروع کنید.');
      return;
    }
    await send(chatId, '⏳ در حال اعمال تغییر… (ممکن است یکی دو دقیقه طول بکشد)');
    await startPoster(chatId, userId, 'edit');
  } else if (arg === 'last') {
    if (!ai?.file_id) {
      await send(chatId, 'نسخه قبلی پیدا نشد.');
      return;
    }
    await api.sendPhoto({ chat_id: chatId, photo: ai.file_id, caption: PREVIEW_CAPTION, reply_markup: posterPreview });
  } else if (arg === 'post') {
    if (!ai?.file_id) {
      await send(chatId, 'تصویری برای ارسال وجود ندارد.');
      return;
    }
    await api.sendPhoto({
      chat_id: cfg.CHANNEL_ID, photo: ai.file_id, ...(cfg.SIGNATURE ? { caption: cfg.SIGNATURE } : {}),
    });
    await removeButtons(q);
    await send(chatId, '✅ در کانال ارسال شد.', { reply_markup: mainMenu });
  } else if (arg === 'cancel') {
    await updateState(userId, (s) => { delete s.ai; });
    await removeButtons(q);
    await send(chatId, 'کنار گذاشته شد.', { reply_markup: mainMenu });
  }
}

// ------------------------------------------------------------------ messages
export async function handleAdminMessage(message) {
  const text = message.text || '';
  const command = /^\/(\w+)(?:@\w+)?(?:\s+(\S+))?/.exec(text);
  if (command) {
    await handleCommand(message, command[1].toLowerCase(), command[2] || '');
  } else if (message.audio || message.document?.mime_type?.startsWith('audio/')) {
    await handleSong(message);
  } else if (text) {
    await handleText(message, text);
  }
}

async function handleCommand({ chat, from }, command, arg) {
  if (command === 'start' || command === 'menu') {
    await clearAwait(from.id);
    await send(chat.id, MENU_TEXT, { reply_markup: mainMenu });
  } else if (command === 'cancel') {
    await clearAwait(from.id);
    await send(chat.id, 'لغو شد.', { reply_markup: mainMenu });
  } else if (command === 'id') {
    await send(chat.id, `شناسه تلگرام شما: <code>${from.id}</code>`, HTML);
  } else if (command === 'delsong') {
    const id = toEn(arg);
    if (!/^\d+$/.test(id)) {
      await send(chat.id, 'روش استفاده: /delsong شماره‌آهنگ (شماره را از 📃 فهرست آهنگ‌ها ببینید)');
      return;
    }
    await send(chat.id, (await deleteSong(Number(id))) ? 'حذف شد.' : 'آهنگی با این شماره پیدا نشد.');
  }
}

async function handleSong({ chat, from, audio, document }) {
  const file = audio || document;
  const title = audio?.title || file.file_name || '';
  const isNew = await addSong({
    file_id: file.file_id,
    file_unique_id: file.file_unique_id,
    kind: audio ? 'audio' : 'document',
    title,
    performer: audio?.performer || '',
  });
  if (isNew) await countAddedSong(from.id);
  const note = isNew ? '✅ ذخیره شد' : 'ℹ️ این آهنگ قبلاً ذخیره شده';
  await send(chat.id, `${note}: ${title || 'بدون نام'} (مجموع: ${toFa(await songCount())})`, { reply_markup: songsDone });
}

/** Free text: the answer to whatever the admin was asked last. */
async function handleText({ chat, from }, text) {
  const [step, arg] = (await getState(from.id)).await || [];

  if (step === 'time') {
    const m = /^\s*(\d{1,2})\s*[:.]\s*(\d{2})\s*$/.exec(toEn(text));
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) {
      await send(chat.id, 'لطفاً یک ساعت درست بفرستید، مثل 08:00 یا 21:30 (یا /cancel).');
      return;
    }
    const time = `${m[1].padStart(2, '0')}:${m[2]}`;
    await updateJob(arg, { time, enabled: true });
    await clearAwait(from.id);
    await send(chat.id, ...await jobScreen(arg,
      `✅ ${TITLES[arg]} هر روز ساعت ${toFa(time)} (به وقت تهران) ارسال می‌شود.\n\n`));
  } else if (step === 'ai_request') {
    await clearAwait(from.id);
    await send(chat.id, '⏳ در حال طراحی پوستر… (ممکن است یکی دو دقیقه طول بکشد)');
    await startPoster(chat.id, from.id, 'create', () => ({ request: clip(text.trim(), 1500) }));
  } else if (step === 'ai_edit') {
    const change = clip(text.trim(), 800);
    if (!change) {
      await send(chat.id, 'لطفاً تغییر را بنویسید یا /cancel.');
      return;
    }
    await clearAwait(from.id);
    await send(chat.id, '⏳ در حال اعمال تغییر… (ممکن است یکی دو دقیقه طول بکشد)');
    await startPoster(chat.id, from.id, 'edit', (ai) => ({ ...ai, edits: [...(ai.edits || []), change] }));
  } else if (step === 'songs') {
    await send(chat.id, 'فایل صوتی بفرستید، یا دکمه «تمام شد» را بزنید.', { reply_markup: songsDone });
  } else if (step === 'join_text') {
    const value = clip(text.trim(), 1000);
    if (!value) {
      await send(chat.id, 'متن خالی است؛ دوباره بفرستید یا /cancel.');
      return;
    }
    await setSetting('join_text', value);
    await clearAwait(from.id);
    await send(chat.id, ...await joinTextScreen('✅ پیام عضویت ذخیره شد.\n\n'));
  } else {
    await send(chat.id, MENU_TEXT, { reply_markup: mainMenu });
  }
}
