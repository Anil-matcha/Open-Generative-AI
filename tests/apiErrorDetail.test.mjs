import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAudio, uploadFile } from '../packages/studio/src/muapi.js';

function failUploadsWith(t, body, statusText = '') {
  const original = globalThis.XMLHttpRequest;
  t.after(() => { globalThis.XMLHttpRequest = original; });
  globalThis.XMLHttpRequest = class {
    upload = {};
    open() {}
    setRequestHeader() {}
    send() {
      Object.assign(this, { status: 422, statusText, responseText: typeof body === 'string' ? body : JSON.stringify(body) });
      queueMicrotask(() => this.onload());
    }
  };
}

const REPLIES = [
  [{ detail: [{ loc: ['body', 'file'], msg: 'File is too large' }] }, 'file: File is too large'],
  [{ detail: { error: 'Unsupported format' } }, 'Unsupported format'],
  [{ detail: 'Quota reached' }, 'Quota reached'],
  [{ message: 'Try another file' }, 'Try another file'],
];

test('a rejected upload shows the reason, not [object Object]', async (t) => {
  for (const [body, reason] of REPLIES) {
    failUploadsWith(t, body);
    await assert.rejects(uploadFile('key', new Blob(['a'])), { message: `File upload failed: 422 - ${reason}` });
  }
});

test('an upload error without JSON falls back to the status text', async (t) => {
  failUploadsWith(t, '<html>nope</html>', 'Unprocessable Content');
  await assert.rejects(uploadFile('key', new Blob(['a'])), { message: 'File upload failed: 422 - Unprocessable Content' });
});

test('submit errors keep their wording', async (t) => {
  for (const [body, reason] of [...REPLIES, ['plain text', 'plain text']]) {
    t.mock.method(globalThis, 'fetch', async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 422, statusText: 'Nope' }));
    await assert.rejects(generateAudio('key', { _modelId: 'x' }), { message: `API Request Failed: 422 Nope - ${reason}` });
    t.mock.restoreAll();
  }
});
