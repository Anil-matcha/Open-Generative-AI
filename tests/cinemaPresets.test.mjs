import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ASSET_URLS,
  CAMERAS,
  CINEMA_PRESETS,
  LENSES,
  FOCAL_LENGTHS,
  APERTURES,
  buildCinemaPayload,
  buildNanoBananaPrompt,
} from '../packages/studio/src/utils/cinemaPresets.js';

test('CINEMA_PRESETS reference valid cameras, lenses, focal lengths, apertures, and local assets', () => {
  assert.ok(CINEMA_PRESETS.length >= 6);
  for (const preset of CINEMA_PRESETS) {
    assert.ok(CAMERAS.includes(preset.camera), `Invalid camera in ${preset.id}`);
    assert.ok(LENSES.includes(preset.lens), `Invalid lens in ${preset.id}`);
    assert.ok(FOCAL_LENGTHS.includes(preset.focal), `Invalid focal in ${preset.id}`);
    assert.ok(APERTURES.includes(preset.aperture), `Invalid aperture in ${preset.id}`);
    assert.ok(preset.image && preset.image.startsWith('/assets/cinema/'), `Missing local asset for ${preset.id}`);
    assert.ok(ASSET_URLS[preset.camera], `Missing camera asset for ${preset.camera}`);
  }
});

test('buildCinemaPayload switches between text-to-image and edit model cleanly', () => {
  const txtPayload = buildCinemaPayload({
    prompt: 'Rainy street',
    camera: 'Classic 16mm Film',
    lens: '70s Cinema Prime',
    focal: 35,
    aperture: 'f/1.4',
    aspect_ratio: '21:9',
    resolution: '4K',
  });
  assert.equal(txtPayload.model, 'nano-banana-pro');
  assert.equal(txtPayload.resolution, '4k');
  assert.deepEqual(txtPayload.images_list, []);
  assert.match(txtPayload.prompt, /classic 16mm film camera/);
  assert.match(txtPayload.prompt, /1970s cinema prime lens/);

  const editPayload = buildCinemaPayload({
    prompt: 'Keep subject lighting warm',
    uploadedImage: 'https://example.com/frame.png',
  });
  assert.equal(editPayload.model, 'nano-banana-pro-edit');
  assert.deepEqual(editPayload.images_list, ['https://example.com/frame.png']);
});

test('buildNanoBananaPrompt includes camera, lens, focal length, and aperture details', () => {
  const result = buildNanoBananaPrompt('Desert sunrise', 'Grand Format 70mm Film', 'Classic Anamorphic', 50, 'f/4');
  assert.match(result, /Desert sunrise/);
  assert.match(result, /grand format 70mm film camera/);
  assert.match(result, /classic anamorphic lens/);
  assert.match(result, /50mm/);
  assert.match(result, /f\/4/);
});
