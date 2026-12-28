import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeBase64 } from '../tgcloud/lib/base64.js';

test('decodes every length and byte value', () => {
  const all = Buffer.from(Array.from({ length: 1024 }, (_, i) => (i * 7) % 256));
  for (let n = 0; n <= all.length; n++) {
    const part = all.subarray(0, n);
    assert.deepEqual(Buffer.from(decodeBase64(part.toString('base64'))), part);
  }
});

test('returns a Uint8Array; ignores line breaks and missing padding', () => {
  assert.ok(decodeBase64('AAEC') instanceof Uint8Array);
  assert.deepEqual([...decodeBase64('AAEC\nAw==')], [0, 1, 2, 3]);
  assert.deepEqual([...decodeBase64('AAECAw')], [0, 1, 2, 3]);
});

test('rejects text that is not base64', () => {
  assert.throws(() => decodeBase64('ab*d'), /position 2/);
  assert.throws(() => decodeBase64('abcdé'), /Invalid/);
  assert.throws(() => decodeBase64('abcde'), /length/);
});
