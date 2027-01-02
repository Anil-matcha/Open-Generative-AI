import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_IMAGES,
  MAX_VIDEOS,
  buildVibeMotionPayload,
  clampDurationSeconds,
  isStaleRemixError,
  normalizeAspectRatio,
  requiresImagesForCategory,
  validateVibeMotionInputs,
} from "../packages/studio/src/utils/vibeMotionConfig.js";
import { QUOTE_KEY } from "../packages/studio/src/costEstimate.js";
import {
  runMotionGraphics,
  runMotionGraphicsEdit,
} from "../packages/studio/src/muapi.js";

test("clampDurationSeconds and normalizeAspectRatio enforce schema bounds", () => {
  assert.equal(clampDurationSeconds(2), 5);
  assert.equal(clampDurationSeconds(45), 30);
  assert.equal(clampDurationSeconds(12.4), 12);
  assert.equal(clampDurationSeconds("bad"), 6);

  assert.equal(normalizeAspectRatio("9:16"), "9:16");
  assert.equal(normalizeAspectRatio("21:9"), "16:9");
});

test("requiresImagesForCategory flags slideshow, showcase, and reel categories", () => {
  assert.equal(requiresImagesForCategory("slideshow"), true);
  assert.equal(requiresImagesForCategory("showcase"), true);
  assert.equal(requiresImagesForCategory("reel"), true);
  assert.equal(requiresImagesForCategory("auto"), false);
  assert.equal(requiresImagesForCategory("infographics"), false);
});

test("validateVibeMotionInputs checks generate, category image condition, and edit rules", () => {
  const errMissingPrompt = validateVibeMotionInputs({
    mode: "generate",
    prompt: "  ",
    category: "auto",
  });
  assert.ok(errMissingPrompt);

  const errMissingImages = validateVibeMotionInputs({
    mode: "generate",
    prompt: "Product launch showcase",
    category: "slideshow",
    images: [],
  });
  assert.ok(errMissingImages);

  assert.equal(
    validateVibeMotionInputs({
      mode: "generate",
      prompt: "Product launch showcase",
      category: "slideshow",
      images: [{ url: "https://cdn.example/1.png" }],
    }),
    null,
  );

  assert.ok(
    validateVibeMotionInputs({
      mode: "edit",
      prompt: "Make background navy",
      editSourceId: "",
    }),
  );
  assert.ok(
    validateVibeMotionInputs({
      mode: "edit",
      prompt: "",
      editSourceId: "req-123",
    }),
  );
  assert.equal(
    validateVibeMotionInputs({
      mode: "edit",
      prompt: "Make text gold",
      editSourceId: "req-123",
    }),
    null,
  );
});

test("buildVibeMotionPayload caps media lists and builds clean generate/edit payloads", async () => {
  const images = Array.from({ length: 8 }, (_, i) => ({
    url: `https://cdn.example/img-${i}.png`,
  }));
  const videos = Array.from({ length: 4 }, (_, i) => ({
    url: `https://cdn.example/vid-${i}.mp4`,
  }));

  const genPayload = buildVibeMotionPayload({
    mode: "generate",
    prompt: "Kinetic dashboard",
    category: "infographics",
    images,
    videos,
    aspectRatio: "1:1",
    duration: 18,
  });

  assert.equal(genPayload.category, "infographics");
  assert.equal(genPayload.images_list.length, MAX_IMAGES);
  assert.equal(genPayload.video_files.length, MAX_VIDEOS);
  assert.equal(genPayload.aspect_ratio, "1:1");
  assert.equal(genPayload.duration_seconds, 18);

  const quoteGen = await runMotionGraphics(QUOTE_KEY, genPayload);
  assert.equal(quoteGen.quote.endpoint, "motion-graphics");
  assert.equal(quoteGen.quote.payload.category, "infographics");
  assert.equal(quoteGen.quote.payload.images_list.length, MAX_IMAGES);
  assert.equal(quoteGen.quote.payload.video_files.length, MAX_VIDEOS);

  const editPayload = buildVibeMotionPayload({
    mode: "edit",
    prompt: "Add glow particles",
    editSourceId: "req-999",
    aspectRatio: "9:16",
    duration: 10,
  });
  assert.deepEqual(editPayload, {
    request_id: "req-999",
    edit_prompt: "Add glow particles",
    aspect_ratio: "9:16",
    duration_seconds: 10,
  });

  const quoteEdit = await runMotionGraphicsEdit(QUOTE_KEY, editPayload);
  assert.equal(quoteEdit.quote.endpoint, "motion-graphics-edit");
  assert.equal(quoteEdit.quote.payload.request_id, "req-999");

  assert.equal(isStaleRemixError("Original generation does not have saved code"), true);
  assert.equal(isStaleRemixError("Network timeout"), false);
});
