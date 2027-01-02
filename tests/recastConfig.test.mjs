import test from "node:test";
import assert from "node:assert/strict";

import { getRecastModelById, recastModels } from "../packages/studio/src/models.js";
import {
  buildRecastPayload,
  isImageMediaUrl,
  validateRecastInputs,
} from "../packages/studio/src/utils/recastConfig.js";

test("recastModels expose provider metadata and per-model schema inputs", () => {
  assert.equal(recastModels.length, 3);
  const kling = getRecastModelById("kling-v3.0-pro-recast");
  const runway = getRecastModelById("runway-act-two-recast");
  const wan = getRecastModelById("wan2.2-animate-recast");

  assert.equal(kling?.provider_name, "Kling AI");
  assert.deepEqual(kling?.inputs?.character_orientation?.enum, ["image", "video"]);
  assert.equal(kling?.inputs?.keep_original_sound?.default, true);

  assert.equal(runway?.hasPrompt, false);
  assert.deepEqual(runway?.inputs?.aspect_ratio?.enum, ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"]);

  assert.equal(wan?.provider_name, "Alibaba");
  assert.deepEqual(wan?.inputs?.mode?.enum, ["animate", "replace"]);
  assert.deepEqual(wan?.inputs?.resolution?.enum, ["480p", "720p"]);
});

test("validateRecastInputs requires video and character image", () => {
  assert.deepEqual(validateRecastInputs({ videoUrl: "", imageUrl: "https://x/c.png" }), {
    valid: false,
    errorKey: "missingVideo",
  });
  assert.deepEqual(validateRecastInputs({ videoUrl: "https://x/v.mp4", imageUrl: "" }), {
    valid: false,
    errorKey: "missingImage",
  });
  assert.deepEqual(
    validateRecastInputs({ videoUrl: "https://x/v.mp4", imageUrl: "https://x/c.png" }),
    { valid: true, errorKey: null },
  );
});

test("buildRecastPayload filters fields cleanly by selected model capabilities", () => {
  const kling = getRecastModelById("kling-v3.0-pro-recast");
  const runway = getRecastModelById("runway-act-two-recast");
  const wan = getRecastModelById("wan2.2-animate-recast");

  const klingPayload = buildRecastPayload({
    model: kling,
    videoUrl: "https://x/v.mp4",
    imageUrl: "https://x/c.png",
    prompt: "Keep dancing smoothly",
    aspectRatio: "9:16",
    characterOrientation: "video",
    keepOriginalSound: false,
    mode: "replace",
    resolution: "720p",
  });
  assert.deepEqual(klingPayload, {
    model: "kling-v3.0-pro-recast",
    video_url: "https://x/v.mp4",
    image_url: "https://x/c.png",
    prompt: "Keep dancing smoothly",
    character_orientation: "video",
    keep_original_sound: false,
  });

  const runwayPayload = buildRecastPayload({
    model: runway,
    videoUrl: "https://x/v.mp4",
    imageUrl: "https://x/c.png",
    prompt: "Should be omitted",
    aspectRatio: "3:4",
    characterOrientation: "video",
  });
  assert.deepEqual(runwayPayload, {
    model: "runway-act-two-recast",
    video_url: "https://x/v.mp4",
    image_url: "https://x/c.png",
    aspect_ratio: "3:4",
  });

  const wanPayload = buildRecastPayload({
    model: wan,
    videoUrl: "https://x/v.mp4",
    imageUrl: "https://x/c.png",
    prompt: "Seamless swap",
    mode: "replace",
    resolution: "720p",
  });
  assert.deepEqual(wanPayload, {
    model: "wan2.2-animate-recast",
    video_url: "https://x/v.mp4",
    image_url: "https://x/c.png",
    prompt: "Seamless swap",
    mode: "replace",
    resolution: "720p",
  });
});

test("isImageMediaUrl distinguishes videos containing image in query/path from real images", () => {
  assert.equal(isImageMediaUrl("https://cdn.example.com/uploads/image-swap-result.mp4"), false);
  assert.equal(isImageMediaUrl("https://cdn.example.com/character.webp"), true);
  assert.equal(isImageMediaUrl("data:image/png;base64,AAA"), true);
});
