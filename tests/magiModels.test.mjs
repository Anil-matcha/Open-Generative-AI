import test from "node:test";
import assert from "node:assert/strict";

import { getI2VModelById, getVideoModelById } from "../packages/studio/src/models.js";
import {
  videoModelMenuEntries,
  videoModelMenuEntryByVariantId,
} from "../packages/studio/src/modelFamilies.js";
import {
  buildVideoCommonPayload,
  getVideoCommonOptions,
  getVideoCommonValues,
} from "../packages/studio/src/videoModelParameters.js";
import { getVideoAspectRatioLabel } from "../packages/studio/src/videoModelCopy.js";
import {
  buildReferenceParams,
  getModelMediaCapabilities,
} from "../packages/studio/src/modelCapabilities.js";
import { getSupplementalModelInputs } from "../packages/studio/src/modelParameters.js";
import { getProviderLogo } from "../src/lib/providerLogos.js";

test("Magi video models expose paired T2V+I2V tiers and standalone Reference entries under Magi", () => {
  assert.equal(getProviderLogo("magi"), "https://cdn.muapi.ai/models/magi.png");

  const entries = videoModelMenuEntries.filter((entry) => entry.family?.provider === "magi");
  assert.equal(entries.length, 6);
  assert.equal(entries.every((entry) => entry.family?.provider_name === "Magi"), true);

  const magi2 = videoModelMenuEntryByVariantId.get("magi-2-text-to-video");
  assert.equal(magi2.name, "Magi 2");
  assert.equal(videoModelMenuEntryByVariantId.get("magi-2-image-to-video"), magi2);
  assert.equal(magi2.variantsByMode.t2v?.model.id, "magi-2-text-to-video");
  assert.equal(magi2.variantsByMode.i2v?.model.id, "magi-2-image-to-video");

  const magi2Spicy = videoModelMenuEntryByVariantId.get("magi-2-spicy-text-to-video");
  assert.equal(magi2Spicy.name, "Magi 2 Spicy");
  assert.equal(videoModelMenuEntryByVariantId.get("magi-2-spicy-image-to-video"), magi2Spicy);
  assert.equal(magi2Spicy.variantsByMode.t2v?.model.id, "magi-2-spicy-text-to-video");
  assert.equal(magi2Spicy.variantsByMode.i2v?.model.id, "magi-2-spicy-image-to-video");

  const magi25 = videoModelMenuEntryByVariantId.get("magi-2.5-text-to-video");
  assert.equal(magi25.name, "Magi 2.5");
  assert.equal(videoModelMenuEntryByVariantId.get("magi-2.5-image-to-video"), magi25);
  assert.equal(magi25.variantsByMode.t2v?.model.id, "magi-2.5-text-to-video");
  assert.equal(magi25.variantsByMode.i2v?.model.id, "magi-2.5-image-to-video");

  assert.equal(
    videoModelMenuEntryByVariantId.get("magi-2-reference-to-video")?.name,
    "Magi 2 Reference to Video",
  );
  assert.equal(
    videoModelMenuEntryByVariantId.get("magi-2-spicy-reference-to-video")?.name,
    "Magi 2 Spicy Reference to Video",
  );
  assert.equal(
    videoModelMenuEntryByVariantId.get("magi-2.5-reference-to-video")?.name,
    "Magi 2.5 Reference to Video",
  );
});

test("Magi I2V exposes optional Match source aspect_ratio, last_image, and resolution constraints", () => {
  for (const id of [
    "magi-2-image-to-video",
    "magi-2-spicy-image-to-video",
    "magi-2.5-image-to-video",
  ]) {
    const model = getI2VModelById(id);
    assert.ok(model);
    const options = getVideoCommonOptions(model);
    assert.equal(options.aspectRatios[0], "");
    const defaults = getVideoCommonValues(model);
    assert.equal(defaults.aspectRatio, "");
    assert.equal(getVideoAspectRatioLabel("", { matchSourceRatio: "Match source" }), "Match source");

    const defaultPayload = buildVideoCommonPayload(model, defaults);
    assert.equal("aspect_ratio" in defaultPayload, false);

    const caps = getModelMediaCapabilities(model);
    assert.equal(caps.image.separateLastItem, true);
    assert.equal(caps.image.lastField, "last_image");
    const refParams = buildReferenceParams(model, {
      imageUrls: ["https://example.com/start.png"],
      endImageUrl: "https://example.com/end.png",
    });
    assert.equal(refParams.image_url, "https://example.com/start.png");
    assert.equal(refParams.last_image, "https://example.com/end.png");
  }

  assert.equal(getI2VModelById("magi-2-image-to-video")?.lastImageRequiresResolution, "1080p");
  assert.equal(getI2VModelById("magi-2-spicy-image-to-video")?.lastImageRequiresResolution, "1080p");
  assert.equal(
    getVideoCommonOptions(getI2VModelById("magi-2-image-to-video")).aspectRatios.includes("21:9"),
    true,
  );
  assert.equal(
    getVideoCommonOptions(getI2VModelById("magi-2.5-image-to-video")).aspectRatios.includes("21:9"),
    false,
  );

  for (const model of [
    getVideoModelById("magi-2-text-to-video"),
    getVideoModelById("magi-2-spicy-text-to-video"),
    getVideoModelById("magi-2.5-text-to-video"),
  ]) {
    assert.equal(getVideoCommonValues(model).aspectRatio, "16:9");
    assert.equal(getVideoCommonValues(model).duration, 5);
    const supplementalKeys = getSupplementalModelInputs(model).map((item) => item.key);
    assert.deepEqual(supplementalKeys, ["generate_audio", "seed"]);
  }

  assert.deepEqual(
    getVideoCommonOptions(getVideoModelById("magi-2-text-to-video")).resolutions,
    ["540p", "720p", "1080p"],
  );
  assert.deepEqual(
    getVideoCommonOptions(getVideoModelById("magi-2.5-text-to-video")).resolutions,
    [],
  );
});

test("Magi Reference to Video models enforce exact multi-modal upload caps and optional media", () => {
  for (const id of ["magi-2-reference-to-video", "magi-2-spicy-reference-to-video"]) {
    const model = getI2VModelById(id);
    assert.equal(model.imageOptional, true);
    const caps = getModelMediaCapabilities(model);
    assert.equal(caps.image.maxItems, 10);
    assert.equal(caps.video.maxItems, 5);
    assert.equal(caps.audio.maxItems, 5);
  }

  const magi25Ref = getI2VModelById("magi-2.5-reference-to-video");
  assert.equal(magi25Ref.imageOptional, true);
  const magi25Caps = getModelMediaCapabilities(magi25Ref);
  assert.equal(magi25Caps.image.maxItems, 50);
  assert.equal(magi25Caps.video.maxItems, 10);
  assert.equal(magi25Caps.audio.maxItems, 10);
});
