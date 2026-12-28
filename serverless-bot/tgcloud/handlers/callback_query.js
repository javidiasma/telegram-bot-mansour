// Button presses. Non-admins may only use the "I joined" button.
import { api } from 'sdk';
import { handleAdminButton } from '../lib/admin.js';
import { cfg } from '../lib/settings.js';
import { isNewUpdate } from '../lib/store.js';
import { handleUserButton } from '../lib/users.js';

export default async function (q, ctx) {
  if (!(await isNewUpdate(ctx))) return;
  if (q.message?.chat?.type !== 'private') {
    await api.answerCallbackQuery({ callback_query_id: q.id });
  } else if (cfg.ADMIN_IDS.has(q.from.id)) {
    await handleAdminButton(q);
  } else {
    await handleUserButton(q);
  }
}
