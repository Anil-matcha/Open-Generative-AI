import test from 'node:test';
import assert from 'node:assert/strict';
import { saveGenerationHistory } from '../src/lib/generationHistory.js';

const KEY = 'muapi_history';

// localStorage with a quota, which rejects a write and keeps the old value like browsers do.
function useStorage(quota) {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (value.length > quota) throw new DOMException('full', 'QuotaExceededError');
      data.set(key, value);
    },
  };
  return () => JSON.parse(data.get(KEY) ?? 'null')?.map((entry) => entry.id);
}

const entry = (id, size = 0) => ({ id, url: 'x'.repeat(size) });

test('saves at most `limit` entries, newest first', () => {
  const savedIds = useStorage(Infinity);
  saveGenerationHistory(KEY, [entry(3), entry(2), entry(1)], 2);
  assert.deepEqual(savedIds(), [3, 2]);
});

test('drops the oldest entries when storage is full', () => {
  const savedIds = useStorage(2500);
  assert.equal(saveGenerationHistory(KEY, [entry(3, 1000), entry(2, 1000), entry(1, 1000)], 50), 2);
  assert.deepEqual(savedIds(), [3, 2]);
});

test('does not throw, and keeps the stored history, when the newest entry alone is too big', (t) => {
  t.mock.method(console, 'warn', () => {});
  const savedIds = useStorage(500);
  saveGenerationHistory(KEY, [entry(1)], 50);
  assert.equal(saveGenerationHistory(KEY, [entry(2, 1000), entry(1)], 50), 0);
  assert.deepEqual(savedIds(), [1]);
});

test('saves an empty history after the last entry is deleted', () => {
  const savedIds = useStorage(500);
  saveGenerationHistory(KEY, [entry(1)], 50);
  saveGenerationHistory(KEY, [], 50);
  assert.deepEqual(savedIds(), []);
});
