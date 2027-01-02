import test from 'node:test';
import assert from 'node:assert/strict';

import { getI2IModelById, getV2VModelById } from '../packages/studio/src/models.js';
import {
  DEFAULT_MIXED_MEDIA_ANCHOR_MODEL,
  DEFAULT_MIXED_MEDIA_MODEL,
  MIXED_MEDIA_ANCHOR_MODELS,
  MIXED_MEDIA_LOOKS,
  MIXED_MEDIA_VIDEO_MODELS,
  buildMixedMediaFrameEditPayload,
  buildMixedMediaFrameEditPrompt,
  buildMixedMediaVideoPayload,
  buildMixedMediaVideoPrompt,
  validateMixedMediaInputs,
} from '../packages/studio/src/utils/mixedMediaConfig.js';

test('curated mixed media models exist in models.js catalog', () => {
  for (const model of MIXED_MEDIA_VIDEO_MODELS) {
    const entry = getV2VModelById(model.id);
    assert.ok(entry, `Missing V2V model ${model.id} in models.js`);
    assert.equal(model.previewImageUrl, entry.image_url, `Preview URL mismatch for ${model.id}`);
  }
  for (const anchor of MIXED_MEDIA_ANCHOR_MODELS) {
    assert.ok(getI2IModelById(anchor.id), `Missing I2I model ${anchor.id} in models.js`);
  }
  assert.equal(MIXED_MEDIA_LOOKS.length, 16);
});

test('validateMixedMediaInputs checks source video and Kling O1 frame-0 requirement', () => {
  assert.deepEqual(validateMixedMediaInputs({ videoUrl: '', modelId: DEFAULT_MIXED_MEDIA_MODEL }), {
    valid: false,
    errorKey: 'missingVideo',
  });
  assert.deepEqual(
    validateMixedMediaInputs({
      videoUrl: 'https://cdn.muapi.ai/assets/clip.mp4',
      modelId: 'kling-o1-video-edit-fast',
      restyleFirstFrame: false,
      hasFirstFrameSource: false,
    }),
    {
      valid: false,
      errorKey: 'requiresAnchorFrame',
    },
  );
  assert.deepEqual(
    validateMixedMediaInputs({
      videoUrl: 'https://cdn.muapi.ai/assets/clip.mp4',
      modelId: DEFAULT_MIXED_MEDIA_MODEL,
      restyleFirstFrame: false,
      hasFirstFrameSource: false,
    }),
    {
      valid: true,
      errorKey: null,
    },
  );
});

test('prompt and payload builders wire frame-0 anchor and V2V parameters cleanly', () => {
  const framePrompt = buildMixedMediaFrameEditPrompt({
    lookId: 'claymation',
    details: 'A red fox sailing on a wooden boat',
    negativePrompt: 'photorealistic',
  });
  assert.match(framePrompt, /Claymation/);
  assert.match(framePrompt, /A red fox sailing on a wooden boat/);
  assert.match(framePrompt, /Avoid: photorealistic/);

  const framePayload = buildMixedMediaFrameEditPayload({
    anchorModelId: DEFAULT_MIXED_MEDIA_ANCHOR_MODEL,
    firstFrameUrl: 'https://cdn.muapi.ai/frame0.jpg',
    lookId: 'claymation',
    aspectRatio: '16:9',
  });
  assert.equal(framePayload.model, DEFAULT_MIXED_MEDIA_ANCHOR_MODEL);
  assert.deepEqual(framePayload.images_list, ['https://cdn.muapi.ai/frame0.jpg']);

  const videoPayload = buildMixedMediaVideoPayload({
    modelId: 'seedance-2.5-flash-video-edit',
    videoUrl: 'https://cdn.muapi.ai/clip.mp4',
    lookId: 'anime',
    details: 'sunset over water',
    styledFrameUrl: 'https://cdn.muapi.ai/styled-frame0.png',
    resolution: '720p',
    generateAudio: false,
  });
  assert.equal(videoPayload.model, 'seedance-2.5-flash-video-edit');
  assert.equal(videoPayload.video_url, 'https://cdn.muapi.ai/clip.mp4');
  assert.deepEqual(videoPayload.images_list, ['https://cdn.muapi.ai/styled-frame0.png']);
  assert.equal(videoPayload.resolution, '720p');
  assert.equal(videoPayload.generate_audio, false);
  assert.match(
    buildMixedMediaVideoPrompt({ lookId: 'anime', hasAnchorFrame: true }),
    /matching the reference frame/,
  );

  // Runway Aleph does not take images_list
  const alephPayload = buildMixedMediaVideoPayload({
    modelId: 'runway-aleph-v2v',
    videoUrl: 'https://cdn.muapi.ai/clip.mp4',
    lookId: 'cyberpunk',
    styledFrameUrl: 'https://cdn.muapi.ai/styled-frame0.png',
    aspectRatio: '9:16',
  });
  assert.equal(alephPayload.images_list, undefined);
  assert.equal(alephPayload.aspect_ratio, '9:16');
});

test('processMixedMedia chains frame-0 image edit into V2V edit model', async () => {
  const { processMixedMedia } = await import('../packages/studio/src/muapi.js');
  const calls = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), method: init.method || 'GET', body });
    if (String(url).endsWith('/api/v1/flux-2-klein-9b-turbo-edit')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ request_id: 'req-frame-1' }),
      };
    }
    if (String(url).endsWith('/api/v1/predictions/req-frame-1/result')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: 'completed', outputs: ['https://cdn.muapi.ai/styled0.png'] }),
      };
    }
    if (String(url).endsWith('/api/v1/seedance-2.5-flash-video-edit')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ request_id: 'req-vid-1' }),
      };
    }
    if (String(url).endsWith('/api/v1/predictions/req-vid-1/result')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: 'completed', outputs: ['https://cdn.muapi.ai/final.mp4'] }),
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const stages = [];
    const res = await processMixedMedia('test-key', {
      model: 'seedance-2.5-flash-video-edit',
      videoUrl: 'https://cdn.muapi.ai/input.mp4',
      firstFrameUrl: 'https://cdn.muapi.ai/frame0.jpg',
      lookId: 'watercolor',
      details: 'fox in a boat',
      resolution: '720p',
      generateAudio: true,
      onStageChange: (stage) => stages.push(stage),
    });

    assert.equal(res.url, 'https://cdn.muapi.ai/final.mp4');
    assert.equal(res.styledFrameUrl, 'https://cdn.muapi.ai/styled0.png');
    assert.deepEqual(stages, ['styling_frame', 'rendering_video']);

    const i2iPost = calls.find((c) => c.url.endsWith('/api/v1/flux-2-klein-9b-turbo-edit'));
    assert.deepEqual(i2iPost.body.images_list, ['https://cdn.muapi.ai/frame0.jpg']);

    const v2vPost = calls.find((c) => c.url.endsWith('/api/v1/seedance-2.5-flash-video-edit'));
    assert.equal(v2vPost.body.video_url, 'https://cdn.muapi.ai/input.mp4');
    assert.deepEqual(v2vPost.body.images_list, ['https://cdn.muapi.ai/styled0.png']);
    assert.equal(v2vPost.body.resolution, '720p');
    assert.equal(v2vPost.body.generate_audio, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
