import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMotionControlPayload,
  clampDurationForModel,
  normalizeAspectRatioForModel,
  parseSeedInput,
  trimCharacterImagesForModel,
  validateMotionControlInputs,
} from "../packages/studio/src/utils/motionControlConfig.js";
import {
  getMotionControlModelById,
  motionControlModels,
} from "../packages/studio/src/models.js";

test("clampDurationForModel and normalizeAspectRatioForModel respect Seedance 2.0 vs 2.5 bounds", () => {
  const v2 = getMotionControlModelById("seedance-2-motion-control");
  const v25 = getMotionControlModelById("seedance-2.5-motion-control");

  assert.equal(clampDurationForModel(30, v2), 15);
  assert.equal(clampDurationForModel(2, v2), 4);
  assert.equal(clampDurationForModel(25, v25), 25);

  assert.equal(normalizeAspectRatioForModel("adaptive", v2), v2.defaultAspectRatio);
  assert.equal(normalizeAspectRatioForModel("adaptive", v25), "adaptive");
});

test("validateMotionControlInputs returns required video/image errors and clears when satisfied", () => {
  assert.match(
    validateMotionControlInputs({ videoUrl: "", characterImages: [] }),
    /reference video/i,
  );
  assert.match(
    validateMotionControlInputs({
      videoUrl: "https://cdn.example.com/ref.mp4",
      characterImages: [],
    }),
    /character\/performer image/i,
  );
  assert.equal(
    validateMotionControlInputs({
      videoUrl: "https://cdn.example.com/ref.mp4",
      characterImages: [{ url: "https://cdn.example.com/char.png" }],
    }),
    null,
  );
});

test("buildMotionControlPayload respects model image limits across all motion control variants", () => {
  const v2 = getMotionControlModelById("seedance-2-motion-control");
  const manyImages = Array.from({ length: 14 }, (_, i) => ({
    url: `https://cdn.example.com/${i}.png`,
  }));

  assert.equal(trimCharacterImagesForModel(manyImages, v2).length, 9);
  const payload = buildMotionControlPayload({
    modelId: v2.id,
    model: v2,
    mode: "objects_swap",
    videoUrl: "https://cdn.example.com/ref.mp4",
    characterImages: manyImages,
    prompt: "Studio lighting",
    aspectRatio: "adaptive",
    duration: 28,
    quality: "basic",
    highBitrate: true,
    generateAudio: true,
    seed: 42,
  });

  assert.equal(payload.images_list.length, 9);
  assert.equal(payload.duration, 15);
  assert.equal(payload.aspect_ratio, v2.defaultAspectRatio);
  assert.equal(payload.mode, "objects_swap");
  assert.equal(payload.quality, "basic");
  assert.equal(payload.generate_audio, true);
  assert.equal(payload.seed, 42);
  assert.ok(motionControlModels.length >= 2);
});

test("clearing the seed box goes back to a random seed", () => {
  const sentSeed = (raw) => buildMotionControlPayload({ seed: parseSeedInput(raw) }).seed;
  assert.equal(sentSeed(""), -1);
  assert.equal(sentSeed("abc"), -1);
  assert.equal(sentSeed("-1"), -1);
  assert.equal(sentSeed("0"), 0);
  assert.equal(sentSeed("42"), 42);
});
