import test from 'node:test';
import assert from 'node:assert/strict';
import { getUploadHistory, saveUpload } from '../src/lib/uploadHistory.js';

// Rejects a write over the quota and keeps the old value, like browsers do.
function useStorage(quota) {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (value.length > quota) throw new DOMException('full', 'QuotaExceededError');
      data.set(key, value);
    },
  };
}

const upload = (id, size = 0) => saveUpload({ id, name: `${id}.png`, thumbnail: 'x'.repeat(size) });
const savedIds = () => getUploadHistory().map((entry) => entry.id);

test('keeps the 20 newest uploads', () => {
  useStorage(Infinity);
  for (let id = 1; id <= 25; id++) upload(id);
  assert.deepEqual(savedIds(), Array.from({ length: 20 }, (_, i) => 25 - i));
});

test('drops the oldest uploads when storage is full', () => {
  useStorage(2500);
  for (const id of [1, 2, 3]) upload(id, 1000);
  assert.deepEqual(savedIds(), [3, 2]);
});

test('does not throw, and keeps the saved history, when the new entry cannot be stored', (t) => {
  t.mock.method(console, 'warn', () => {});
  useStorage(500);
  upload(1);
  upload(2, 1000);
  assert.deepEqual(savedIds(), [1]);
});
