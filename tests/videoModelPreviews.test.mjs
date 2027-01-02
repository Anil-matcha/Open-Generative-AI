import test from "node:test";
import assert from "node:assert/strict";
import {
  t2vModels,
  i2vModels,
  v2vModels,
  motionControlModels,
  lipsyncModels,
  videoLipSyncModels,
  recastModels,
} from "../packages/studio/src/models.js";
import {
  videoModelCatalog,
  videoModelMenuEntries,
} from "../packages/studio/src/modelFamilies.js";

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)(?:$|[?#])/i;

const collections = [
  ["t2vModels", t2vModels],
  ["i2vModels", i2vModels],
  ["v2vModels", v2vModels],
  ["motionControlModels", motionControlModels],
  ["lipsyncModels", lipsyncModels],
  ["videoLipSyncModels", videoLipSyncModels],
  ["recastModels", recastModels],
];

test("all video models provide valid image_url and example_url previews", () => {
  for (const [name, list] of collections) {
    assert.ok(list.length > 0, `${name} should not be empty`);
    for (const model of list) {
      const imageUrl = model.image_url || model.imageUrl || "";
      const exampleUrl = model.example_url || model.exampleUrl || "";
      assert.ok(
        imageUrl.startsWith("https://"),
        `${name}:${model.id} is missing image_url`,
      );
      assert.equal(
        VIDEO_EXT_RE.test(imageUrl),
        false,
        `${name}:${model.id} has a video URL in image_url (${imageUrl})`,
      );
      assert.ok(
        exampleUrl.startsWith("https://"),
        `${name}:${model.id} is missing example_url`,
      );
    }
  }
});

test("videoModelCatalog variants and menu defaults all have preview URLs", () => {
  for (const variant of videoModelCatalog.variantById.values()) {
    const model = variant?.model;
    assert.ok(
      model?.image_url || model?.example_url,
      `videoModelCatalog variant ${variant?.id} is missing preview URL`,
    );
  }
  for (const entry of videoModelMenuEntries) {
    const model = entry?.defaultVariant?.model;
    assert.ok(
      model?.image_url || model?.example_url,
      `videoModelMenuEntry ${entry?.id} is missing defaultVariant preview URL`,
    );
  }
});
