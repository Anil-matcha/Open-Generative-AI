import test from "node:test";
import assert from "node:assert/strict";

import {
  audioModels,
  getAudioModelById,
  getV2VModelById,
} from "../packages/studio/src/models.js";
import { videoModelMenuEntries } from "../packages/studio/src/modelFamilies.js";
import {
  getGroupedVideoResolutionOptions,
  planGroupedVideoSelection,
} from "../packages/studio/src/groupedVideoParameters.js";
import {
  getVideoWorkflowMediaSlots,
  resolveVideoBaseVariant,
  resolveVideoWorkflowVariant,
} from "../packages/studio/src/videoWorkflows.js";
import {
  getVideoToolOptionDefinitions,
  getVideoToolPresentation,
} from "../packages/studio/src/videoToolCapabilities.js";

test("Seedance 2.6 groups all 36 endpoints under a single menu entry", () => {
  const seedance26Entries = videoModelMenuEntries.filter(
    (entry) => entry.family?.id === "seedance-2.6",
  );
  assert.equal(seedance26Entries.length, 1);
  assert.equal(seedance26Entries[0].name, "Seedance 2.6");
  assert.equal(seedance26Entries[0].variantIds.size, 36);
});

test("Seedance 2.6 resolves T2V <-> I2V while preserving profile and speed", () => {
  const pairs = [
    ["seedance-2.6-text-to-video", "seedance-2.6-image-to-video"],
    ["seedance-2.6-intl-text-to-video", "seedance-2.6-intl-image-to-video"],
    ["seedance-2.6-spicy-text-to-video", "seedance-2.6-spicy-image-to-video"],
    ["seedance-2.6-flash-text-to-video", "seedance-2.6-flash-image-to-video"],
    ["seedance-2.6-flash-intl-text-to-video", "seedance-2.6-flash-intl-image-to-video"],
    ["seedance-2.6-flash-spicy-text-to-video", "seedance-2.6-flash-spicy-image-to-video"],
  ];

  for (const [t2vId, i2vId] of pairs) {
    const animateVariant = resolveVideoWorkflowVariant("seedance-2.6", "animate_image", t2vId);
    assert.equal(animateVariant?.model.id, i2vId);
    const baseVariant = resolveVideoBaseVariant("seedance-2.6", i2vId);
    assert.equal(baseVariant?.model.id, t2vId);
  }
});

test("Seedance 2.6 supports native resolution options per speed and optional end frame on extend", () => {
  const stdRes = getGroupedVideoResolutionOptions(
    "seedance-2.6",
    null,
    "seedance-2.6-text-to-video",
    "720p",
  );
  assert.deepEqual(stdRes.options.map((option) => option.value), ["720p", "1080p", "4k"]);

  const flashRes = getGroupedVideoResolutionOptions(
    "seedance-2.6",
    null,
    "seedance-2.6-flash-text-to-video",
    "720p",
  );
  assert.deepEqual(flashRes.options.map((option) => option.value), ["480p", "720p", "1080p"]);

  const planFlash = planGroupedVideoSelection({
    familyId: "seedance-2.6",
    workflowId: "animate_image",
    currentModelId: "seedance-2.6-spicy-image-to-video",
    changes: { speed: "fast" },
  });
  assert.equal(planFlash?.selection.modelId, "seedance-2.6-flash-spicy-image-to-video");

  const extendModel = getV2VModelById("seedance-2.6-video-extend");
  const extendSlots = getVideoWorkflowMediaSlots(extendModel, "extend_uploaded_video");
  assert.equal(extendSlots.some((slot) => slot.id === "endFrame" && slot.field === "last_image"), true);
});

test("Seed Audio 1.5 video translation and dubbing expose expected inputs", () => {
  const translation = getV2VModelById("seed-audio-1.5-video-translation");
  assert.ok(translation);
  const presentation = getVideoToolPresentation(translation);
  assert.equal(presentation.showPrompt, false);
  const optionKeys = getVideoToolOptionDefinitions(translation).map((item) => item.key);
  assert.deepEqual(optionKeys, [
    "target_language",
    "subtitle_url",
    "glossaries",
    "dialogue_enhancement",
    "output_format",
    "sample_rate",
  ]);

  const dubbing = getAudioModelById("seed-audio-1.5-video-dubbing");
  assert.ok(dubbing);
  assert.ok(audioModels.includes(dubbing));
  assert.equal(dubbing.inputs.video_url.field, "video");
  assert.equal(dubbing.inputs.audio_urls.field, "audios_list");
});
