import test from 'node:test';
import assert from 'node:assert/strict';

import {
  lipsyncModels,
  getLipSyncModelById,
} from '../packages/studio/src/models.js';
import {
  buildLipSyncPayload,
  getLipSyncPreviewMedia,
  groupLipSyncModelsByProvider,
  sanitizeLipSyncParams,
  validateLipSyncParams,
} from '../packages/studio/src/utils/lipSyncParams.js';

test('lipsyncModels all define provider metadata and verified image_url previews', () => {
  assert.ok(lipsyncModels.length >= 17);
  for (const model of lipsyncModels) {
    assert.ok(model.provider_name, `Missing provider_name for ${model.id}`);
    assert.ok(model.image_url, `Missing image_url for ${model.id}`);
    assert.ok(
      model.category === 'image' || model.category === 'video',
      `Unexpected category ${model.category} for ${model.id}`,
    );
  }
});

test('groupLipSyncModelsByProvider groups models cleanly without empty groups', () => {
  const groups = groupLipSyncModelsByProvider(lipsyncModels);
  assert.ok(groups.length >= 6);
  const groupedIds = groups.flatMap((g) => g.models.map((m) => m.id));
  assert.equal(groupedIds.length, lipsyncModels.length);
});

test('validateLipSyncParams respects optional image_url on LTX 2.5 Fast and required prompt', () => {
  const ltxFast = getLipSyncModelById('ltx-2.5-fast-audio-to-video');
  assert.equal(
    validateLipSyncParams(ltxFast, {
      audioUrl: 'https://example.com/a.mp3',
      imageUrl: '',
      params: { prompt: '' },
    }),
    'Please enter a prompt for this model.',
  );
  assert.equal(
    validateLipSyncParams(ltxFast, {
      audioUrl: 'https://example.com/a.mp3',
      imageUrl: '',
      params: { prompt: 'Speaker smiling in daylight', duration: 10 },
    }),
    null,
  );
});

test('buildLipSyncPayload forwards rich parameters for volcengine, omnihuman-1-5, and ltx-2.5', () => {
  const volcengine = getLipSyncModelById('volcengine-video-to-video-lip-sync');
  const volcParams = sanitizeLipSyncParams(volcengine, {
    mode: 'basic',
    separate_vocal: true,
    open_scenedet: true,
    align_audio: false,
    templ_start_seconds: 12,
  });
  const volcPayload = buildLipSyncPayload(volcengine, {
    ...volcParams,
    audio_url: 'https://example.com/a.mp3',
    video_url: 'https://example.com/v.mp4',
  });
  assert.deepEqual(volcPayload, {
    audio_url: 'https://example.com/a.mp3',
    video_url: 'https://example.com/v.mp4',
    mode: 'basic',
    separate_vocal: true,
    open_scenedet: true,
    align_audio: false,
    align_audio_reverse: false,
    templ_start_seconds: 12,
  });

  const omni = getLipSyncModelById('omnihuman-1-5');
  const omniPayload = buildLipSyncPayload(omni, {
    ...sanitizeLipSyncParams(omni, { output_resolution: '720', pe_fast_mode: true }),
    audio_url: 'https://example.com/a.mp3',
    image_url: 'https://example.com/i.png',
    prompt: 'Natural delivery',
  });
  assert.equal(omniPayload.output_resolution, '720');
  assert.equal(omniPayload.pe_fast_mode, true);
  assert.equal(omniPayload.prompt, 'Natural delivery');

  const ltxFast = getLipSyncModelById('ltx-2.5-fast-audio-to-video');
  const ltxPayload = buildLipSyncPayload(ltxFast, {
    ...sanitizeLipSyncParams(ltxFast, { resolution: '1440p', fps: 48, duration: 8, seed: 42 }),
    audio_url: 'https://example.com/a.mp3',
    prompt: 'Close-up monologue',
  });
  assert.equal(ltxPayload.resolution, '1440p');
  assert.equal(ltxPayload.fps, 48);
  assert.equal(ltxPayload.duration, 8);
  assert.equal(ltxPayload.seed, 42);
});

test('getLipSyncPreviewMedia prefers video example_url and falls back to image_url', () => {
  const videoModel = getLipSyncModelById('kling-v2-avatar-pro');
  const videoPreview = getLipSyncPreviewMedia(videoModel);
  assert.equal(videoPreview.isVideo, true);
  assert.match(videoPreview.url, /\.mp4$/);
  assert.match(videoPreview.posterUrl, /\.avif$/);

  const imageOnlyModel = getLipSyncModelById('omnihuman-2-0');
  const imagePreview = getLipSyncPreviewMedia(imageOnlyModel);
  assert.equal(imagePreview.isVideo, false);
  assert.match(imagePreview.url, /\.avif$/);
});
