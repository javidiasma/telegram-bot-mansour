// All inline and reply keyboards.

export const TITLES = { dollar: '💵 قیمت دلار', flights: '✈️ پروازهای خروجی IKA', songs: '🎵 آهنگ روز' };
export const USER_FLIGHTS_BTN = '✈️ پروازهای خروجی امروز IKA';

const b = (text, callback_data) => ({ text, callback_data });
const inline = (...rows) => ({ inline_keyboard: rows });
const BACK_TO_MENU = [b('⬅️ بازگشت', 'menu')];

// ------------------------------------------------------------------ admin
export const mainMenu = inline(
  [b(TITLES.dollar, 'job:dollar'), b('✈️ پروازهای IKA', 'job:flights')],
  [b('🎵 آهنگ‌ها', 'job:songs'), b('🎨 ساخت تصویر با هوش مصنوعی', 'ai:start')],
  [b('📝 پیام عضویت کانال', 'jointext:show'), b('📊 وضعیت', 'status')],
);

export function jobMenu(job, name) {
  const rows = [
    [b('🚀 ارسال همین حالا', `now:${name}`), b('⏰ تغییر ساعت', `time:${name}`)],
    [b(job.enabled ? '✅ روشن' : '⛔ خاموش', `toggle:${name}`),
      b(`🗑 حذف پست قبلی: ${job.delete_prev ? 'روشن' : 'خاموش'}`, `delprev:${name}`)],
  ];
  if (name === 'songs') {
    rows.unshift([b('➕ افزودن آهنگ', 'songs:add'), b('📃 فهرست آهنگ‌ها', 'songs:list')]);
    rows.push([b('🧹 حذف همه آهنگ‌ها', 'songs:clear')]);
  }
  return inline(...rows, BACK_TO_MENU);
}

export const backToMenu = inline(BACK_TO_MENU);
export const backToSongs = inline([b('⬅️ بازگشت', 'job:songs')]);
export const songsDone = inline([b('✅ تمام شد', 'songs:done')]);
export const confirmClearSongs = inline([b('🧹 بله، همه حذف شوند', 'songs:clear_yes'), b('انصراف', 'job:songs')]);

export function joinTextMenu(isCustom) {
  return inline(
    [b('✏️ تغییر متن', 'jointext:edit')],
    ...(isCustom ? [[b('↩️ برگشت به متن پیش‌فرض', 'jointext:reset')]] : []),
    BACK_TO_MENU,
  );
}

// ------------------------------------------------------------------ AI posters
export const posterPreview = inline(
  [b('📤 ارسال در کانال', 'ai:post')],
  [b('✏️ ویرایش', 'ai:edit'), b('🔄 ساخت دوباره', 'ai:retry')],
  [b('❌ انصراف', 'ai:cancel')],
);

export function posterFailed(mode, hasPrevious) {
  return inline(
    [b('🔄 تلاش دوباره', mode === 'edit' ? 'ai:redo' : 'ai:retry')],
    ...(hasPrevious ? [[b('↩️ برگشت به نسخه قبلی', 'ai:last')]] : []),
    [b('⬅️ منو', 'menu')],
  );
}

// ------------------------------------------------------------------ normal users
export const userKeyboard = { keyboard: [[{ text: USER_FLIGHTS_BTN }]], resize_keyboard: true, is_persistent: true };

export function joinGate(link) {
  return inline(
    ...(link ? [[{ text: '📢 عضویت در کانال', url: link }]] : []),
    [b('✅ دنبال کردم', 'u:joined')],
  );
}
