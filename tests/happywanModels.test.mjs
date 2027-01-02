import test from "node:test";
import assert from "node:assert/strict";

import { getI2VModelById, getV2VModelById, getVideoModelById } from "../packages/studio/src/models.js";
import {
  videoModelMenuEntries,
  videoModelMenuEntryByVariantId,
} from "../packages/studio/src/modelFamilies.js";
import { resolvePersistedVideoWorkflowSelection } from "../packages/studio/src/videoWorkflows.js";
import { getVideoToolPresentation } from "../packages/studio/src/videoToolCapabilities.js";

test("HappyWan displays per-tier entries pairing T2V + I2V and keeps Ref/Edit/Extend separate", () => {
  const entries = videoModelMenuEntries.filter((entry) => entry.family?.id === "happywan");
  // 4 paired (T2V+I2V) + 4 Ref + 4 Edit + 4 Extend = 16 entries
  assert.equal(entries.length, 16);
  assert.equal(entries.every((entry) => !entry.groupedVideo), true);

  const pairs = [
    ["happywan", "HappyWan"],
    ["happywan-prime", "HappyWan Prime"],
    ["happywan-spicy", "HappyWan Spicy"],
    ["happywan-prime-spicy", "HappyWan Prime Spicy"],
  ];

  for (const [prefix, label] of pairs) {
    const t2vId = `${prefix}-text-to-video`;
    const i2vId = `${prefix}-image-to-video`;
    const entry = videoModelMenuEntryByVariantId.get(t2vId);
    assert.ok(entry);
    assert.equal(entry.name, label);
    assert.equal(videoModelMenuEntryByVariantId.get(i2vId), entry);
    assert.equal(entry.variantsByMode.t2v?.model.id, t2vId);
    assert.equal(entry.variantsByMode.i2v?.model.id, i2vId);
    assert.equal(getVideoModelById(t2vId)?.promptRequired, true);
    assert.equal(getI2VModelById(i2vId)?.promptRequired, false);

    assert.equal(videoModelMenuEntryByVariantId.get(`${prefix}-reference-to-video`)?.name, `${label} Reference to Video`);
    assert.equal(videoModelMenuEntryByVariantId.get(`${prefix}-video-edit`)?.name, `${label} Video Edit`);
    assert.equal(videoModelMenuEntryByVariantId.get(`${prefix}-extend`)?.name, `${label} Extend`);
    assert.equal(getVideoToolPresentation(getV2VModelById(`${prefix}-video-edit`)).promptRequired, true);
    assert.equal(getVideoToolPresentation(getV2VModelById(`${prefix}-extend`)).promptRequired, false);
  }
});

test("HappyWan Prime/Prime Spicy expose 4K, HDR, UHD/DCI and last_image on I2V", () => {
  const primeT2V = getVideoModelById("happywan-prime-spicy-text-to-video");
  assert.deepEqual(primeT2V.inputs.resolution?.enum, ["480p", "720p", "1080p", "4K"]);
  assert.equal(primeT2V.inputs.dynamic_range?.default, "sdr");
  assert.equal(primeT2V.inputs.aspect_ratio?.enum.includes("UHD"), true);
  assert.equal(primeT2V.inputs.aspect_ratio?.enum.includes("DCI"), true);

  const i2v = getI2VModelById("happywan-image-to-video");
  assert.equal(i2v.lastImageField, "last_image");
  assert.equal(i2v.inputs.last_image?.field, "image");
});

test("Legacy Happy Horse and Seedance resolution variants are hidden and migrate cleanly", () => {
  const legacyEntries = videoModelMenuEntries.filter((entry) =>
    /^happy-horse-(?:1(?:\.1)?)-.*-(?:720p|1080p)$/.test(entry.defaultVariant?.model.id || ""),
  );
  assert.equal(legacyEntries.length, 0);

  const migratedHH = resolvePersistedVideoWorkflowSelection("happy-horse-1.1-reference-to-video-1080p");
  assert.equal(migratedHH.variant?.model.id, "happy-horse-1.1-reference-to-video");
  assert.equal(migratedHH.workflowId, null);

  const migratedSD = resolvePersistedVideoWorkflowSelection("seedance-2.5-text-to-video-1080p");
  assert.equal(migratedSD.variant?.model.id, "seedance-2.5-text-to-video");
  assert.equal(migratedSD.workflowId, null);
});
