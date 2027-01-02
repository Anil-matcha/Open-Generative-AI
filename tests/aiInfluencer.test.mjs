import test from "node:test";
import assert from "node:assert/strict";
import {
  ASPECT_RATIOS,
  INFLUENCER_MODEL,
  TABS_CONFIG,
  buildInfluencerPrompt,
  createDefaultSelections,
  shuffleSelections,
} from "../packages/studio/src/utils/aiInfluencerConfig.js";

test("createDefaultSelections initializes every subcategory across Face, Body, and Style", () => {
  const defaults = createDefaultSelections();
  const totalSubcategories = Object.values(TABS_CONFIG).reduce(
    (sum, tab) => sum + tab.subcategories.length,
    0,
  );
  assert.equal(totalSubcategories, 20);
  assert.equal(Object.keys(defaults).length, 20);
  assert.equal(defaults.character_type, "human");
  assert.equal(defaults.body_type, "body_slim");
  assert.equal(defaults.rendering_style, "style_hyper_realistic");
  assert.equal(INFLUENCER_MODEL, "nano-banana-pro");
  assert.deepEqual(ASPECT_RATIOS, ["3:4", "1:1", "9:16", "16:9"]);
});

test("buildInfluencerPrompt includes selected trait prompts and optional custom prompt", () => {
  const defaults = createDefaultSelections();
  const prompt = buildInfluencerPrompt(
    { ...defaults, character_type: "elf", hair: "hair_punk" },
    "studio rim lighting",
  );
  assert.match(prompt, /elf with pointed ears/);
  assert.match(prompt, /punk mohawk hairstyle/);
  assert.match(prompt, /studio rim lighting$/);
});

test("shuffleSelections returns valid option IDs for all 20 subcategories", () => {
  const shuffled = shuffleSelections(() => 0.5);
  assert.equal(Object.keys(shuffled).length, 20);
  Object.values(TABS_CONFIG).forEach((tab) => {
    tab.subcategories.forEach((sub) => {
      assert.ok(sub.options.some((opt) => opt.id === shuffled[sub.id]));
    });
  });
});
