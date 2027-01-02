import test from "node:test";
import assert from "node:assert/strict";

import {
  getI2IModelById,
  getI2VModelById,
  getModelById,
  getVideoModelById,
} from "../packages/studio/src/models.js";
import {
  imageModelPickerEntries,
  imageModelPickerEntryByVariantId,
  videoModelMenuEntries,
  videoModelMenuEntryByVariantId,
} from "../packages/studio/src/modelFamilies.js";
import {
  buildReferenceParams,
  getModelMediaCapabilities,
  mapReferenceParams,
} from "../packages/studio/src/modelCapabilities.js";
import { getCompatibleContinuationSources, isContinuationSourceModel } from "../packages/studio/src/videoToolCapabilities.js";
import {
  buildImageInputPayload,
  getAuxiliaryImageInputs,
  getImageInputValidationError,
} from "../packages/studio/src/imageInputContracts.js";
import { getVideoCommonOptions, getVideoCommonValues } from "../packages/studio/src/videoModelParameters.js";

test("Kling 4.0 Image models are present, paired cleanly, and expose schema capabilities", () => {
  const pairedT2I = getModelById("kling-4.0-text-to-image");
  const pairedI2I = getI2IModelById("kling-4.0-image-edit");
  const imageSet = getModelById("kling-4.0-image-set");
  const longImage = getI2IModelById("kling-4.0-long-image");

  for (const model of [pairedT2I, pairedI2I, imageSet, longImage]) {
    assert.ok(model);
    assert.equal(model.provider, "kling");
    assert.equal(model.provider_name, "Kling");
    assert.ok(model.image_url);
    assert.ok(model.example_url);
  }

  const pairedEntry = imageModelPickerEntryByVariantId.get("kling-4.0-text-to-image");
  assert.equal(pairedEntry.name, "Kling 4.0 Image");
  assert.equal(imageModelPickerEntryByVariantId.get("kling-4.0-image-edit"), pairedEntry);
  assert.equal(pairedEntry.variantsByMode.t2i?.model.id, "kling-4.0-text-to-image");
  assert.equal(pairedEntry.variantsByMode.i2i?.model.id, "kling-4.0-image-edit");

  assert.equal(
    imageModelPickerEntryByVariantId.get("kling-4.0-image-set")?.name,
    "Kling 4.0 Image Set",
  );
  assert.equal(
    imageModelPickerEntryByVariantId.get("kling-4.0-long-image")?.name,
    "Kling 4.0 Long Image",
  );
  assert.equal(imageSet.imageOptional, true);
  assert.equal(getModelMediaCapabilities(imageSet).image.maxItems, 10);

  const klingImageIndex = imageModelPickerEntries.findIndex(
    (entry) => entry.defaultVariant?.model.id === "kling-4.0-text-to-image",
  );
  const klingO3Index = imageModelPickerEntries.findIndex(
    (entry) => entry.defaultVariant?.model.id === "kling-o3-image",
  );
  assert.ok(klingImageIndex >= 0 && klingO3Index > klingImageIndex);
});

test("Kling 4.0 Long Image handles ecommerce vs webpage skills cleanly", () => {
  const longImage = getI2IModelById("kling-4.0-long-image");

  assert.equal(
    getImageInputValidationError(longImage, "i2i", {
      prompt: "Product detail page",
      primaryImageUrls: [],
      parameterValues: { skill: "ecommerce" },
    }),
    "Please upload a product image.",
  );

  assert.equal(
    getImageInputValidationError(longImage, "i2i", {
      prompt: "Landing page layout",
      primaryImageUrls: [],
      parameterValues: { skill: "webpage" },
    }),
    null,
  );

  assert.deepEqual(
    getAuxiliaryImageInputs(longImage, "i2i", { skill: "webpage" }).map((item) => item.field),
    ["style_image", "subject_image"],
  );
  assert.deepEqual(
    buildImageInputPayload(longImage, "i2i", {
      prompt: "Landing page in @style with @subject",
      skill: "webpage",
      style_image: "https://example.com/style.png",
      subject_image: "https://example.com/subject.png",
    }),
    {
      prompt: "Landing page in @style with @subject",
      style_image: "https://example.com/style.png",
      subject_image: "https://example.com/subject.png",
    },
  );
});

test("Kling 4.5 video models pair T2V+I2V, keep Ref/Draft separate, and serialize start/end images", () => {
  const t2v = getVideoModelById("kling-4.5-text-to-video");
  const i2v = getI2VModelById("kling-4.5-image-to-video");
  const ref = getI2VModelById("kling-4.5-reference-to-video");
  const draft = getVideoModelById("kling-4.5-draft-to-video");

  for (const model of [t2v, i2v, ref, draft]) {
    assert.ok(model);
    assert.equal(model.provider, "kling");
    assert.equal(model.provider_name, "Kling");
    assert.ok(model.image_url);
    assert.ok(model.example_url);
  }

  const paired = videoModelMenuEntryByVariantId.get("kling-4.5-text-to-video");
  assert.equal(paired.name, "Kling 4.5");
  assert.equal(videoModelMenuEntryByVariantId.get("kling-4.5-image-to-video"), paired);
  assert.equal(
    videoModelMenuEntryByVariantId.get("kling-4.5-reference-to-video")?.name,
    "Kling 4.5 Reference to Video",
  );
  assert.equal(
    videoModelMenuEntryByVariantId.get("kling-4.5-draft-to-video")?.name,
    "Kling 4.5 Draft to Video",
  );
  assert.equal(
    videoModelMenuEntries.filter((entry) => entry.family?.id === "kling-v4.5").length,
    3,
  );

  assert.equal(i2v.promptRequired, false);
  assert.deepEqual(getVideoCommonOptions(t2v).resolutions, ["480p", "1080p"]);
  assert.equal(getVideoCommonValues(t2v).duration, 10);

  assert.deepEqual(
    buildReferenceParams(i2v, {
      imageUrls: ["https://example.com/start.png"],
      endImageUrl: "https://example.com/end.png",
    }),
    {
      start_image_url: "https://example.com/start.png",
      end_image_url: "https://example.com/end.png",
    },
  );
  assert.deepEqual(
    mapReferenceParams(i2v, {
      start_image_url: "https://example.com/start.png",
      end_image_url: "https://example.com/end.png",
    }),
    {
      start_image_url: "https://example.com/start.png",
      end_image_url: "https://example.com/end.png",
    },
  );

  assert.equal(ref.imageOptional, false);
  assert.equal(getModelMediaCapabilities(ref).image.maxItems, 9);
});

test("Kling 4.5 Draft to Video accepts only completed 480p Kling 4.5 draft sources", () => {
  const draft = getVideoModelById("kling-4.5-draft-to-video");
  assert.equal(draft.requiresRequestId, true);
  assert.equal(draft.hasPrompt, false);
  assert.equal(isContinuationSourceModel(draft, "kling-4.5-text-to-video"), true);
  assert.equal(isContinuationSourceModel(draft, "kling-4.5-image-to-video"), true);
  assert.equal(isContinuationSourceModel(draft, "kling-4.5-reference-to-video"), true);
  assert.equal(isContinuationSourceModel(draft, "kling-4.0-text-to-video"), false);

  const history = [
    {
      id: "draft-t2v",
      model: "kling-4.5-text-to-video",
      resolution: "480p",
      url: "https://example.com/draft-t2v.mp4",
      prompt: "Draft T2V",
    },
    {
      id: "final-i2v",
      model: "kling-4.5-image-to-video",
      resolution: "1080p",
      url: "https://example.com/final-i2v.mp4",
      prompt: "Final 1080p I2V",
    },
    {
      id: "draft-ref",
      model: "kling-4.5-reference-to-video",
      resolution: "480p",
      url: "https://example.com/draft-ref.mp4",
      prompt: "Draft R2V",
    },
    {
      id: "other-480p",
      model: "seedance-2.5-text-to-video",
      resolution: "480p",
      url: "https://example.com/other.mp4",
    },
  ];

  const compatible = getCompatibleContinuationSources(draft, history);
  assert.deepEqual(
    compatible.map((entry) => entry.requestId),
    ["draft-t2v", "draft-ref"],
  );
});
