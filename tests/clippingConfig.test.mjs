import test from "node:test";
import assert from "node:assert/strict";
import {
  CLIPPING_ASPECT_RATIOS,
  MAX_HIGHLIGHTS,
  MIN_HIGHLIGHTS,
  buildClippingParams,
  clampNumHighlights,
  formatSeconds,
  getAspectClass,
} from "../packages/studio/src/utils/clippingConfig.js";

test("clampNumHighlights bounds values within 1..60", () => {
  assert.equal(clampNumHighlights(0), MIN_HIGHLIGHTS);
  assert.equal(clampNumHighlights(-5), MIN_HIGHLIGHTS);
  assert.equal(clampNumHighlights(120), MAX_HIGHLIGHTS);
  assert.equal(clampNumHighlights("not-a-number"), 3);
  assert.equal(clampNumHighlights(12.6), 13);
});

test("buildClippingParams forwards video_url, num_highlights, aspect_ratio, and coordinates toggle", () => {
  const payload = buildClippingParams({
    videoUrl: "https://cdn.example.com/video.mp4",
    numHighlights: 5,
    aspectRatio: "16:9",
    returnCoordinatesOnly: true,
  });

  assert.deepEqual(payload, {
    video_url: "https://cdn.example.com/video.mp4",
    num_highlights: 5,
    aspect_ratio: "16:9",
    return_coordinates_only: true,
  });
  assert.equal(CLIPPING_ASPECT_RATIOS.includes(payload.aspect_ratio), true);
});

test("getAspectClass and formatSeconds format aspect ratios and timestamps safely", () => {
  assert.equal(getAspectClass("16:9"), "aspect-video");
  assert.equal(getAspectClass("1:1"), "aspect-square");
  assert.equal(getAspectClass("9:16"), "aspect-[9/16]");
  assert.equal(formatSeconds(0), "0:00");
  assert.equal(formatSeconds(75), "1:15");
  assert.equal(formatSeconds(null), "0:00");
});
