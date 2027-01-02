import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expandImage,
  fetchGenerationResult,
  generateI2I,
  generateImage,
  generateImageStyle,
  removeBackground,
  upscaleImage,
} from '../packages/studio/src/muapi.js';

const JOBS = {
  generateImage: () => generateImage('key', { model: 'some-model', prompt: 'a' }),
  generateI2I: () => generateI2I('key', { model: 'some-model', prompt: 'a', image_url: 'https://x.test/a.png' }),
  generateImageStyle: () => generateImageStyle('key', { prompt: 'a' }),
  upscaleImage: () => upscaleImage('key', { model: 'ai-image-upscaler', image_url: 'https://x.test/a.png' }),
  removeBackground: () => removeBackground('key', { image_url: 'https://x.test/a.png' }),
  expandImage: () => expandImage('key', { image_url: 'https://x.test/a.png' }),
  'a resumed job': () => fetchGenerationResult('key', 'r1'),
};

for (const [name, run] of Object.entries(JOBS)) {
  test(`${name} waits for an image that takes ten minutes`, async (t) => {
    let polls = 0;
    t.mock.method(globalThis, 'setTimeout', (callback) => setImmediate(callback));
    t.mock.method(globalThis, 'fetch', async (_url, init) => {
      if (init?.method === 'POST') return Response.json({ request_id: 'r1' });
      polls += 1;
      return Response.json(polls < 300 ? { status: 'processing' } : { status: 'completed', outputs: ['https://x.test/out.png'] });
    });
    assert.equal((await run()).url, 'https://x.test/out.png');
  });
}
