import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_DURATION_SECONDS,
  MARKETING_ASPECT_RATIOS,
  MARKETING_AVATARS,
  MARKETING_FORMATS,
  MAX_DURATION_SECONDS,
  MAX_TOTAL_IMAGES,
  MIN_DURATION_SECONDS,
  buildMarketingPayload,
  clampMarketingDuration,
  normalizeMarketingAspectRatio,
  normalizeMarketingResolution,
  validateMarketingInputs,
} from "../packages/studio/src/utils/marketingConfig.js";

test("clampMarketingDuration and normalizers enforce Seedance 2 bounds", () => {
  assert.equal(clampMarketingDuration(undefined), DEFAULT_DURATION_SECONDS);
  assert.equal(clampMarketingDuration(1), MIN_DURATION_SECONDS);
  assert.equal(clampMarketingDuration(99), MAX_DURATION_SECONDS);
  assert.equal(clampMarketingDuration(7.6), 8);

  assert.equal(normalizeMarketingAspectRatio("21:9"), "21:9");
  assert.equal(normalizeMarketingAspectRatio("invalid"), "9:16");
  assert.equal(MARKETING_ASPECT_RATIOS.includes("21:9"), true);

  assert.equal(normalizeMarketingResolution("720p"), "720p");
  assert.equal(normalizeMarketingResolution("4k"), "1080p");
});

test("validateMarketingInputs requires script and product image", () => {
  assert.deepEqual(validateMarketingInputs({ prompt: "  ", productImage: "https://x/p.png" }), {
    valid: false,
    errorKey: "missingScript",
  });
  assert.deepEqual(validateMarketingInputs({ prompt: "Buy @image1 today", productImage: "" }), {
    valid: false,
    errorKey: "missingProductImage",
  });
  assert.deepEqual(
    validateMarketingInputs({ prompt: "Buy @image1 today", productImage: "https://x/p.png" }),
    { valid: true, errorKey: null },
  );
});

test("buildMarketingPayload orders @image1 product, @image2 avatar, references and caps at 9", () => {
  const refs = Array.from({ length: 10 }, (_, idx) => `https://x/ref-${idx}.png`);
  const payload = buildMarketingPayload({
    prompt: "  Showcase @image1 with @image2  ",
    ratio: "21:9",
    res: "720p",
    duration: 12,
    productImage: "https://x/product.png",
    avatarImage: MARKETING_AVATARS[0].url,
    additionalImages: refs,
    videoUrl: MARKETING_FORMATS[0].url,
  });

  assert.equal(payload.prompt, "Showcase @image1 with @image2");
  assert.equal(payload.aspect_ratio, "21:9");
  assert.equal(payload.resolution, "720p");
  assert.equal(payload.duration, 12);
  assert.equal(payload.images_list.length, MAX_TOTAL_IMAGES);
  assert.equal(payload.images_list[0], "https://x/product.png");
  assert.equal(payload.images_list[1], MARKETING_AVATARS[0].url);
  assert.deepEqual(payload.video_files, [MARKETING_FORMATS[0].url]);
});
