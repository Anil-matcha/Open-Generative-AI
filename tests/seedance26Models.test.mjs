import test from "node:test";
import assert from "node:assert/strict";

import {
  audioModels,
  getAudioModelById,
  getV2VModelById,
  getVideoModelById,
} from "../packages/studio/src/models.js";
import {
  videoModelMenuEntries,
  videoModelMenuEntryByVariantId,
} from "../packages/studio/src/modelFamilies.js";
import {
  getVideoToolOptionDefinitions,
  getVideoToolPresentation,
} from "../packages/studio/src/videoToolCapabilities.js";

test("Seedance 2.6 displays per-tier entries pairing T2V + I2V and keeps FLF/Ref/Edit/Extend separate", () => {
  const seedance26Entries = videoModelMenuEntries.filter(
    (entry) => entry.family?.id === "seedance-2.6",
  );
  // 6 paired T2V+I2V tiers + 6 FLF + 6 Ref + 6 Edit + 6 Extend = 30 entries
  assert.equal(seedance26Entries.length, 30);
  assert.equal(seedance26Entries.every((entry) => !entry.groupedVideo), true);

  const pairs = [
    ["seedance-2.6-text-to-video", "seedance-2.6-image-to-video", "Seedance 2.6"],
    ["seedance-2.6-intl-text-to-video", "seedance-2.6-intl-image-to-video", "Seedance 2.6 Intl"],
    ["seedance-2.6-spicy-text-to-video", "seedance-2.6-spicy-image-to-video", "Seedance 2.6 Spicy"],
    ["seedance-2.6-flash-text-to-video", "seedance-2.6-flash-image-to-video", "Seedance 2.6 Flash"],
    ["seedance-2.6-flash-intl-text-to-video", "seedance-2.6-flash-intl-image-to-video", "Seedance 2.6 Flash Intl"],
    ["seedance-2.6-flash-spicy-text-to-video", "seedance-2.6-flash-spicy-image-to-video", "Seedance 2.6 Flash Spicy"],
  ];

  for (const [t2vId, i2vId, expectedName] of pairs) {
    const entry = videoModelMenuEntryByVariantId.get(t2vId);
    assert.ok(entry);
    assert.equal(entry.name, expectedName);
    assert.equal(videoModelMenuEntryByVariantId.get(i2vId), entry);
    assert.equal(entry.variantsByMode.t2v?.model.id, t2vId);
    assert.equal(entry.variantsByMode.i2v?.model.id, i2vId);
  }
});

test("Legacy Seedance resolution-suffixed variants are hidden while bare endpoints expose native resolution", () => {
  const legacyInMenu = videoModelMenuEntries.filter((entry) =>
    /^(?:seedance-2\.5|seedance-2-vip|seedance-2-).*-(?:480p|1080p|4k)$/.test(
      entry.defaultVariant?.model.id || "",
    ),
  );
  assert.equal(legacyInMenu.length, 0);

  assert.deepEqual(
    getVideoModelById("seedance-2.5-text-to-video")?.inputs?.resolution?.enum,
    ["480p", "720p", "1080p", "4k"],
  );
  assert.deepEqual(
    getVideoModelById("seedance-2-vip-text-to-video")?.inputs?.resolution?.enum,
    ["720p", "1080p", "4k"],
  );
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
