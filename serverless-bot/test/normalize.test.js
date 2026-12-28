import assert from 'node:assert/strict';
import test from 'node:test';
import { normalize } from '../tgcloud/lib/normalize.js';

test('CHANNEL_ID and ADMIN_IDS accept the same forms as the Python bot', () => {
  assert.equal(normalize({ CHANNEL_ID: 'my_channel' }).CHANNEL_ID, '@my_channel');
  assert.equal(normalize({ CHANNEL_ID: ' @my_channel ' }).CHANNEL_ID, '@my_channel');
  assert.equal(normalize({ CHANNEL_ID: '-1001234567890' }).CHANNEL_ID, -1001234567890);
  assert.equal(normalize({ CHANNEL_ID: -1001234567890 }).CHANNEL_ID, -1001234567890);
  assert.equal(normalize({}).CHANNEL_ID, '');
  assert.deepEqual([...normalize({ ADMIN_IDS: '1, 2,' }).ADMIN_IDS], [1, 2]);
  assert.deepEqual([...normalize({ ADMIN_IDS: [1, 2] }).ADMIN_IDS], [1, 2]);
});

test('defaults and fallbacks', () => {
  const cfg = normalize({ CHAT_API_BASE_URL: 'https://chat', CHAT_API_KEY: 'k', FLIGHTS_MAX: 50 });
  assert.equal(cfg.IMAGE_API_BASE_URL, 'https://chat');
  assert.equal(cfg.IMAGE_API_KEY, 'k');
  assert.equal(cfg.FLIGHTS_MAX, 12);
  assert.equal(cfg.DEFAULT_TIMES.songs, '21:00');
  assert.equal(normalize({ JOIN_TEXT: 'a\\nb' }).JOIN_TEXT, 'a\nb');
});
