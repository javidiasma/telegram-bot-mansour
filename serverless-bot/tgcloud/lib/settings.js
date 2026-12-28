import * as raw from './config.js';
import { normalize } from './normalize.js';

export const cfg = normalize(raw);

/** For tasks that can't do anything useful without the required settings. */
export function requireConfig() {
  const missing = [];
  if (!cfg.ADMIN_IDS.size) missing.push('ADMIN_IDS');
  if (!cfg.CHANNEL_ID) missing.push('CHANNEL_ID');
  if (missing.length) throw new Error(`Missing in tgcloud/lib/config.js: ${missing.join(', ')}`);
}
