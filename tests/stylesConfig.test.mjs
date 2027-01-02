import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getModelById } from '../packages/studio/src/models.js';
import {
  DEFAULT_STYLE_ID,
  DEFAULT_STYLE_MODEL,
  STYLE_MODELS,
  STYLE_PRESETS,
  buildStyleGenerationPayload,
  buildStyledPrompt,
  validateStyleInputs,
} from '../packages/studio/src/utils/stylesConfig.js';

test('curated style models exist in models.js and all 9 style thumbnails exist on disk', () => {
  for (const model of STYLE_MODELS) {
    const entry = getModelById(model.id);
    assert.ok(entry, `Missing T2I model ${model.id} in models.js`);
    assert.equal(
      model.previewImageUrl,
      entry.image_url,
      `Preview URL mismatch for ${model.id}`,
    );
  }

  assert.equal(STYLE_PRESETS.length, 9);
  for (const preset of STYLE_PRESETS) {
    assert.ok(preset.triggerPhrase.length > 0);
    assert.match(preset.loraUrl, /^https:\/\/huggingface\.co\/Comfy-Org\/Krea-2\//);
    const publicDir = fileURLToPath(new URL('../public', import.meta.url));
    const localPath = join(
      publicDir,
      preset.thumb.replace(/^\//, ''),
    );
    assert.ok(existsSync(localPath), `Missing style thumbnail: ${localPath}`);
  }
});

test('validateStyleInputs enforces non-empty prompt', () => {
  assert.deepEqual(validateStyleInputs({ prompt: '' }), {
    valid: false,
    errorKey: 'promptRequired',
  });
  assert.deepEqual(validateStyleInputs({ prompt: 'a fox reading under a tree' }), {
    valid: true,
    errorKey: null,
  });
});

test('buildStyledPrompt and buildStyleGenerationPayload wire LoRAs and optional image_url cleanly', () => {
  const withTrigger = buildStyledPrompt({
    prompt: 'a fox reading under a tree',
    styleId: 'vintage-tarot',
    useTriggerOnly: true,
  });
  assert.equal(withTrigger, 'a fox reading under a tree, vintage tarot style');

  const noDup = buildStyledPrompt({
    prompt: 'a fox reading in vintage tarot style at dusk',
    styleId: 'vintage-tarot',
    useTriggerOnly: true,
  });
  assert.equal(noDup, 'a fox reading in vintage tarot style at dusk');

  const loraPayload = buildStyleGenerationPayload({
    modelId: DEFAULT_STYLE_MODEL,
    styleId: 'vintage-tarot',
    prompt: 'a fox reading under a tree',
    loraStrength: 0.9,
    aspectRatio: '3:4',
    resolution: '2k',
    imageUrl: 'https://cdn.muapi.ai/ref.png',
    imageStrength: 0.65,
    seed: 42,
  });
  assert.equal(loraPayload.model, 'krea-v2-turbo-lora');
  assert.equal(loraPayload.aspect_ratio, '3:4');
  assert.equal(loraPayload.resolution, '2k');
  assert.deepEqual(loraPayload.loras, [
    {
      path: 'https://huggingface.co/Comfy-Org/Krea-2/resolve/main/loras/krea2_vintagetarot.safetensors',
      scale: 0.9,
    },
  ]);
  assert.equal(loraPayload.image_url, 'https://cdn.muapi.ai/ref.png');
  assert.equal(loraPayload.strength, 0.65);
  assert.equal(loraPayload.seed, 42);

  const fluxPayload = buildStyleGenerationPayload({
    modelId: 'flux-3-klein-text-to-image',
    styleId: DEFAULT_STYLE_ID,
    prompt: 'mountain cabin at twilight',
    enhancePrompt: true,
    resolution: '2K',
  });
  assert.equal(fluxPayload.model, 'flux-3-klein-text-to-image');
  assert.equal(fluxPayload.loras, undefined);
  assert.equal(fluxPayload.enhance_prompt, true);
  assert.equal(fluxPayload.resolution, '2K');
});

test('generateImageStyle submits payload to Muapi endpoint and polls result', async () => {
  const { generateImageStyle } = await import('../packages/studio/src/muapi.js');
  const calls = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), method: init.method || 'GET', body });
    if (String(url).endsWith('/api/v1/krea-v2-turbo-lora')) {
      return {
        ok: true,
        json: async () => ({ request_id: 'style-req-1' }),
      };
    }
    if (String(url).includes('/predictions/style-req-1/result')) {
      return {
        ok: true,
        json: async () => ({
          status: 'completed',
          outputs: ['https://cdn.muapi.ai/outputs/fox-tarot.png'],
        }),
      };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  try {
    const res = await generateImageStyle('test-key', {
      modelId: 'krea-v2-turbo-lora',
      styleId: 'vintage-tarot',
      prompt: 'a fox reading under a tree',
      loraStrength: 0.85,
      aspectRatio: '3:4',
      resolution: '1k',
    });
    assert.equal(res.url, 'https://cdn.muapi.ai/outputs/fox-tarot.png');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].body.prompt, 'a fox reading under a tree, vintage tarot style');
    assert.equal(calls[0].body.loras[0].scale, 0.85);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
