import test from 'node:test';
import assert from 'node:assert/strict';
import { addToLocalHistory, loadHistory } from '../src/lib/localStudioHistory.js';
import { LOCAL_MODEL_CATALOG } from '../src/lib/localModels.js';

// Rejects a write over the quota and keeps the old value, like browsers do.
function useStorage(quota, initial = {}) {
  const data = new Map(Object.entries(initial));
  globalThis.localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (value.length > quota) throw new DOMException('full', 'QuotaExceededError');
      data.set(key, value);
    },
  };
}

const image = (id, size = 10) => ({ id, url: `data:image/png;base64,${'A'.repeat(size)}`, kind: 'image' });
const ids = (entries) => entries.map((entry) => entry.id);

test('a full storage drops the oldest local images instead of failing the new one', () => {
  useStorage(2500);
  addToLocalHistory(image(1, 1000));
  addToLocalHistory(image(2, 1000));
  assert.deepEqual(ids(addToLocalHistory(image(3, 1000))), [3, 2, 1]);
  assert.deepEqual(ids(loadHistory()), [3, 2]);
});

test('an image too large to store is still returned, so it can be shown', (t) => {
  t.mock.method(console, 'warn', () => {});
  useStorage(500);
  addToLocalHistory(image(1));
  assert.deepEqual(ids(addToLocalHistory(image(2, 1000))), [2, 1]);
  assert.deepEqual(ids(loadHistory()), [1]);
});

test('keeps the 50 newest results', () => {
  useStorage(Infinity);
  for (let id = 1; id <= 55; id++) addToLocalHistory(image(id));
  assert.deepEqual(ids(loadHistory()), Array.from({ length: 50 }, (_, i) => 55 - i));
});

test('local results saved by earlier versions are still found', () => {
  const model = LOCAL_MODEL_CATALOG.find((entry) => entry.type !== 'video').id;
  useStorage(Infinity, { muapi_history: JSON.stringify([
    { id: 'old', url: 'u', model: `local:${model}` },
    { id: 'cloud', url: 'u', model: 'some-cloud-model' },
  ]) });
  assert.deepEqual(loadHistory(), [{ id: 'old', url: 'u', model, kind: 'image' }]);
});
