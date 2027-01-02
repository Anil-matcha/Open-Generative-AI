import test from 'node:test';
import assert from 'node:assert/strict';
import { isReusableUpload, isUploadUsable } from '../src/lib/uploadHistory.js';

const HOSTED = 'https://cdn.example.com/a.png';
const ON_DISK = 'file:///home/me/inputs/a.png';
const TEMPORARY = 'blob:file:///4b1c';

test('API mode offers hosted uploads only', () => {
  assert.equal(isUploadUsable(HOSTED, { local: false }), true);
  assert.equal(isUploadUsable(ON_DISK, { local: false }), false);
});

test('local mode offers files on disk only', () => {
  assert.equal(isUploadUsable(ON_DISK, { local: true }), true);
  assert.equal(isUploadUsable(HOSTED, { local: true }), false);
});

test('temporary and missing URLs are never reused', () => {
  for (const url of [TEMPORARY, undefined, null]) {
    assert.equal(isReusableUpload(url), false);
    assert.equal(isUploadUsable(url, { local: true }), false);
    assert.equal(isUploadUsable(url, { local: false }), false);
  }
});
