// One-off: sets the command menu. Normal users only see /start; each admin sees the admin commands in their own chat.
import { api } from 'sdk';
import { cfg, requireConfig } from '../lib/settings.js';
import { errText } from '../lib/text.js';

export default async function () {
  requireConfig();
  const result = { users: 'ok', admins: {} };
  await api.setMyCommands({ commands: [{ command: 'start', description: 'شروع' }] });
  for (const admin of cfg.ADMIN_IDS) {
    try {
      await api.setMyCommands({
        commands: [
          { command: 'start', description: 'باز کردن پنل مدیریت' },
          { command: 'cancel', description: 'لغو مرحله فعلی' },
          { command: 'id', description: 'نمایش شناسه تلگرام شما' },
        ],
        scope: { type: 'chat', chat_id: admin },
      });
      result.admins[admin] = 'ok';
    } catch (e) {                       // the admin hasn't started the bot yet
      result.admins[admin] = errText(e);
    }
  }
  console.log(JSON.stringify(result));
  return result;
}
