import test from "node:test";
import assert from "node:assert/strict";

import { getI2IModelById, getI2VModelById, getModelById, getV2VModelById, getVideoModelById } from "../packages/studio/src/models.js";
import { getProviderLogo } from "../src/lib/providerLogos.js";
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
import { getModelMediaCapabilities } from "../packages/studio/src/modelCapabilities.js";
import { getVideoToolPresentation } from "../packages/studio/src/videoToolCapabilities.js";

test("Muse Video 2 pairs T2V + I2V cleanly and keeps Ref/Edit/Extend/Cheap separate under Meta", () => {
  const entries = videoModelMenuEntries.filter((entry) => entry.family?.id === "muse-video-2");
  // Paired Muse Video 2 (T2V+I2V) + Reference + Video Edit + Video Extend + T2V Cheap + Ref Cheap = 6 entries
  assert.equal(entries.length, 6);
  assert.equal(entries.every((entry) => entry.family?.provider === "meta"), true);
  assert.equal(entries.every((entry) => !entry.groupedVideo), true);

  const paired = videoModelMenuEntryByVariantId.get("muse-video-2-text-to-video");
  assert.equal(paired.name, "Muse Video 2");
  assert.equal(videoModelMenuEntryByVariantId.get("muse-video-2-image-to-video"), paired);
  assert.equal(paired.variantsByMode.t2v?.model.id, "muse-video-2-text-to-video");
  assert.equal(paired.variantsByMode.i2v?.model.id, "muse-video-2-image-to-video");

  assert.equal(videoModelMenuEntryByVariantId.get("muse-video-2-reference-to-video")?.name, "Muse Video 2 Reference to Video");
  assert.equal(videoModelMenuEntryByVariantId.get("muse-video-2-video-edit")?.name, "Muse Video 2 Video Edit");
  assert.equal(videoModelMenuEntryByVariantId.get("muse-video-2-video-extend")?.name, "Muse Video 2 Video Extend");
  assert.equal(videoModelMenuEntryByVariantId.get("muse-video-2-text-to-video-cheap")?.name, "Muse Video 2 Text to Video Cheap");
  assert.equal(videoModelMenuEntryByVariantId.get("muse-video-2-reference-to-video-cheap")?.name, "Muse Video 2 Reference to Video Cheap");
});

test("Muse Video 2 exposes optional Match source aspect_ratio on I2V/Edit/Extend and omits it when empty", () => {
  for (const model of [
    getI2VModelById("muse-video-2-image-to-video"),
    getV2VModelById("muse-video-2-video-edit"),
    getV2VModelById("muse-video-2-video-extend"),
  ]) {
    assert.ok(model);
    const options = getVideoCommonOptions(model);
    assert.equal(options.aspectRatios[0], "");
    const defaults = getVideoCommonValues(model);
    assert.equal(defaults.aspectRatio, "");
    assert.equal(getVideoAspectRatioLabel("", { matchSourceRatio: "Match source" }), "Match source");

    const defaultPayload = buildVideoCommonPayload(model, defaults);
    assert.equal("aspect_ratio" in defaultPayload, false);

    const overridePayload = buildVideoCommonPayload(model, { ...defaults, aspectRatio: "9:16" });
    assert.equal(overridePayload.aspect_ratio, "9:16");
  }

  const t2v = getVideoModelById("muse-video-2-text-to-video");
  assert.equal(getVideoCommonValues(t2v).aspectRatio, "16:9");
  assert.equal(getVideoCommonValues(t2v).duration, 5);
});

test("Muse Video 2 capabilities support optional images/audios on Ref/Edit/Extend and required prompts", () => {
  for (const model of [
    getI2VModelById("muse-video-2-reference-to-video"),
    getI2VModelById("muse-video-2-reference-to-video-cheap"),
    getV2VModelById("muse-video-2-video-edit"),
    getV2VModelById("muse-video-2-video-extend"),
  ]) {
    assert.equal(model.imageOptional, true);
    const caps = getModelMediaCapabilities(model);
    assert.equal(caps.image.maxItems, 20);
    assert.equal(caps.audio.maxItems, 5);
  }

  assert.equal(getVideoToolPresentation(getV2VModelById("muse-video-2-video-edit")).promptRequired, true);
  assert.equal(getVideoToolPresentation(getV2VModelById("muse-video-2-video-extend")).promptRequired, true);
});

test("Meta and Magi provider logos and Muse model provider metadata are configured", () => {
  assert.equal(getProviderLogo("meta"), "https://cdn.muapi.ai/models/meta-logo.png");
  assert.equal(getProviderLogo("magi"), "https://cdn.muapi.ai/models/magi.png");

  for (const model of [
    getModelById("muse-image-text-to-image"),
    getI2IModelById("muse-image-edit"),
    getVideoModelById("muse-video-2-text-to-video"),
    getVideoModelById("muse-video-2-text-to-video-cheap"),
    getI2VModelById("muse-video-2-image-to-video"),
    getI2VModelById("muse-video-2-reference-to-video"),
    getI2VModelById("muse-video-2-reference-to-video-cheap"),
    getV2VModelById("muse-video-2-video-edit"),
    getV2VModelById("muse-video-2-video-extend"),
  ]) {
    assert.ok(model);
    assert.equal(model.provider, "meta");
    assert.equal(model.provider_name, "Meta");
  }
});
