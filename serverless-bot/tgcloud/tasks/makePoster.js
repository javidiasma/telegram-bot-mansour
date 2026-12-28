// Makes or edits an AI poster and sends the admin a preview. Queued by lib/posters.js.
// input: { chatId, userId, mode: 'create' | 'edit', attempt, requestId }
// For a test with `tgcloud run`, add request: '...' to start from that text instead of the admin's saved one.
import { makePoster } from '../lib/posters.js';
import { updateState } from '../lib/store.js';

export default async function ({ request, ...input }) {
  if (request) {
    await updateState(input.userId, (s) => { s.ai = { request, request_id: input.requestId }; });
  }
  await makePoster(input);
}
