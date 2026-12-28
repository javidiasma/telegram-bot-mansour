// Private chats only: admins get the panel, everyone else the normal-user flow.
import { handleAdminMessage } from '../lib/admin.js';
import { cfg } from '../lib/settings.js';
import { isNewUpdate } from '../lib/store.js';
import { handleUserMessage } from '../lib/users.js';

export default async function (message, ctx) {
  if (message.chat?.type !== 'private' || !message.from) return;
  if (!(await isNewUpdate(ctx))) return;
  if (cfg.ADMIN_IDS.has(message.from.id)) await handleAdminMessage(message);
  else await handleUserMessage(message);
}
