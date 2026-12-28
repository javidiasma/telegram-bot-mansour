// Normal (non-admin) users: channel gate, welcome message and the flights button.
import { api, cache } from 'sdk';
import { buildFlights } from './jobs.js';
import { joinGate, USER_FLIGHTS_BTN, userKeyboard } from './keyboards.js';
import { cfg } from './settings.js';
import { getSetting } from './store.js';

const welcomeText = (user) => cfg.WELCOME_TEXT.replaceAll('{name}', () => user.first_name || '');

/** The admin's own text if set, otherwise the default. */
export const currentJoinText = async () => (await getSetting('join_text')) || cfg.JOIN_TEXT;

// ------------------------------------------------------------------ channel membership
/** The bot must be an admin of the channel. If the check fails, the user is let in, so the bot isn't locked for all. */
async function isChannelMember(userId) {
  let member;
  try {
    member = await api.getChatMember({ chat_id: cfg.CHANNEL_ID, user_id: userId });
  } catch (e) {
    console.error(`could not check channel membership of ${userId}`, e);
    return true;
  }
  return ['member', 'administrator', 'creator', 'owner'].includes(member.status)
    || (member.status === 'restricted' && Boolean(member.is_member));
}

async function channelLink() {
  if (cfg.CHANNEL_LINK) return cfg.CHANNEL_LINK;
  if (typeof cfg.CHANNEL_ID === 'string' && cfg.CHANNEL_ID.startsWith('@')) {
    return `https://t.me/${cfg.CHANNEL_ID.slice(1)}`;
  }
  const saved = await cache.get('channel_link');
  if (saved) return saved;
  try {                                   // numeric channel id: ask Telegram
    const chat = await api.getChat({ chat_id: cfg.CHANNEL_ID });
    const link = chat.username ? `https://t.me/${chat.username}` : chat.invite_link;
    if (link) await cache.set('channel_link', link, { ttl: 86400 });
    return link || null;
  } catch (e) {
    console.error('could not get channel link', e);
    return null;
  }
}

async function sendJoinGate(chatId) {
  await api.sendMessage({ chat_id: chatId, text: await currentJoinText(), reply_markup: joinGate(await channelLink()) });
}

// ------------------------------------------------------------------ flights
/** The finished text is kept for a few minutes, so many clicks don't each reach the flights source. */
async function flightsText() {
  const saved = await cache.get('user_flights');
  if (saved) return saved;
  const { text } = await buildFlights(Date.now());
  const ttl = cfg.USER_FLIGHTS_CACHE_MIN * 60;
  if (ttl > 0) await cache.set('user_flights', text, { ttl });
  return text;
}

async function sendUserFlights(chatId) {
  await api.sendChatAction({ chat_id: chatId, action: 'typing' });
  let text;
  try {
    text = await flightsText();
  } catch (e) {
    console.error('user flights fetch failed', e);
    await api.sendMessage({
      chat_id: chatId,
      text: 'متأسفانه الان دریافت فهرست پروازها ممکن نشد. چند دقیقه دیگر دوباره امتحان کنید 🙏',
      reply_markup: userKeyboard,
    });
    return;
  }
  await api.sendMessage({ chat_id: chatId, text, parse_mode: 'HTML', reply_markup: userKeyboard });
}

// ------------------------------------------------------------------ entry points
export async function handleUserMessage(message) {
  const { chat, from: user } = message;
  const text = (message.text || '').trim();
  if (text.startsWith('/id')) {
    await api.sendMessage({
      chat_id: chat.id, text: `شناسه تلگرام شما: <code>${user.id}</code>`, parse_mode: 'HTML',
    });
  } else if (!(await isChannelMember(user.id))) {
    await sendJoinGate(chat.id);
  } else if (text === USER_FLIGHTS_BTN || text.startsWith('/flights')) {
    await sendUserFlights(chat.id);
  } else {                              // /start and anything else -> welcome
    await api.sendMessage({ chat_id: chat.id, text: welcomeText(user), reply_markup: userKeyboard });
  }
}

export async function handleUserButton(q) {
  if (q.data !== 'u:joined') {          // e.g. an old admin button pressed by someone who is no longer admin
    await api.answerCallbackQuery({ callback_query_id: q.id });
    return;
  }
  if (!(await isChannelMember(q.from.id))) {
    await api.answerCallbackQuery({
      callback_query_id: q.id,
      text: 'هنوز عضو کانال نشده‌اید. اول عضو شوید، بعد «دنبال کردم» را بزنید.',
      show_alert: true,
    });
    return;
  }
  await api.answerCallbackQuery({ callback_query_id: q.id, text: '✅ عضویت شما تأیید شد' });
  const chatId = q.message.chat.id;
  await api.editMessageText({
    chat_id: chatId, message_id: q.message.message_id, text: '✅ عضویت شما در کانال تأیید شد. ممنون!',
  });
  await api.sendMessage({ chat_id: chatId, text: welcomeText(q.from), reply_markup: userKeyboard });
}
