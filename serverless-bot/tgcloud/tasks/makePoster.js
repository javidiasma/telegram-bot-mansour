// Makes or edits an AI poster and sends the admin a preview. Queued by lib/posters.js.
// input: { chatId, userId, mode: 'create' | 'edit', attempt, requestId }
import { makePoster } from '../lib/posters.js';

export default async function (input) {
  await makePoster(input);
}
