// Styles Studio configuration: 9 curated Krea 2 style LoRAs,
// Muapi T2I/I2I style models, prompt builder, payload builder, and input validation.

export const MAX_STYLE_REFERENCE_SIZE_MB = 10;
export const MAX_STYLE_REFERENCE_BYTES = MAX_STYLE_REFERENCE_SIZE_MB * 1024 * 1024;
export const DEFAULT_STYLE_MODEL = "krea-v2-turbo-lora";
export const DEFAULT_STYLE_ID = "soft-watercolor";

export const KREA_LORA_BASE_URL =
  "https://huggingface.co/Comfy-Org/Krea-2/resolve/main/loras";

export const STYLE_PROVIDER_META = Object.freeze({
  krea: {
    key: "krea",
    name: "Krea",
    shortText: "KR",
    logo: "https://cdn.muapi.ai/models/muapi.png",
  },
  bfl: {
    key: "bfl",
    name: "Black Forest Labs",
    shortText: "FL",
    logo: "https://cdn.muapi.ai/models/bfl.png",
    invertDark: true,
  },
  alibaba: {
    key: "alibaba",
    name: "Alibaba",
    shortText: "QW",
    logo: "https://cdn.muapi.ai/models/alibaba.png",
  },
  ideogram: {
    key: "ideogram",
    name: "Ideogram",
    shortText: "ID",
    logo: "https://cdn.muapi.ai/models/ideogram.png",
    invertDark: true,
  },
});

export const STYLE_MODELS = Object.freeze([
  {
    id: "krea-v2-turbo-lora",
    name: "Krea 2 Turbo LoRA",
    endpoint: "krea-v2-turbo-lora",
    providerKey: "krea",
    badge: "Official LoRA",
    supportsLora: true,
    supportsImageInput: true,
    supportsStrength: true,
    supportsSeed: true,
    resolutions: ["1k", "2k"],
    defaultResolution: "1k",
    aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "21:9"],
    defaultAspectRatio: "1:1",
    previewImageUrl:
      "https://cdn.muapi.ai/assets/18364e07-1fc6-4378-a011-3df360c91c91.avif",
    description:
      "Runs Krea 2 Turbo with each preset's official Krea-2 style LoRA and trigger phrase, plus optional image-to-image restyling.",
  },
  {
    id: "krea-v2-turbo",
    name: "Krea 2 Turbo",
    endpoint: "krea-v2-turbo",
    providerKey: "krea",
    badge: "Fast Krea 2",
    supportsLora: false,
    supportsImageInput: true,
    supportsStrength: true,
    supportsSeed: true,
    resolutions: ["1k", "2k"],
    defaultResolution: "1k",
    aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "21:9"],
    defaultAspectRatio: "1:1",
    previewImageUrl:
      "https://cdn.muapi.ai/assets/40ce4220-2f17-4a83-8bae-67ba11e67991.avif",
    description:
      "Prompt-driven Krea 2 Turbo synthesis and image restyling without external LoRA weights.",
  },
  {
    id: "flux-3-klein-text-to-image",
    name: "FLUX 3 Klein",
    endpoint: "flux-3-klein-text-to-image",
    providerKey: "bfl",
    badge: "Up to 4K",
    supportsLora: false,
    supportsImageInput: false,
    supportsEnhancePrompt: true,
    supportsSeed: true,
    resolutions: ["1K", "2K", "4K"],
    defaultResolution: "1K",
    aspectRatios: ["1:1", "4:3", "3:4", "3:2", "2:3", "16:9", "9:16", "21:9"],
    defaultAspectRatio: "1:1",
    previewImageUrl:
      "https://cdn.muapi.ai/assets/7046a561-8a1f-441b-a8d6-167850657352.avif",
    description:
      "Black Forest Labs FLUX 3 Klein with built-in prompt enhancement and crisp stylized rendering up to 4K.",
  },
  {
    id: "qwen3-text-to-image",
    name: "Qwen Image 3.0",
    endpoint: "qwen3-text-to-image",
    providerKey: "alibaba",
    badge: "Prompt Extend",
    supportsLora: false,
    supportsImageInput: false,
    supportsPromptExtend: true,
    supportsSeed: false,
    resolutions: ["1k", "2k"],
    defaultResolution: "1k",
    aspectRatios: ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"],
    defaultAspectRatio: "1:1",
    previewImageUrl:
      "https://cdn.muapi.ai/assets/image_download_8.avif",
    description:
      "Alibaba Qwen Image 3.0 with automatic prompt expansion and expressive painterly compositions.",
  },
  {
    id: "ideogram-v3-t2i",
    name: "Ideogram 3.0",
    endpoint: "ideogram-v3-t2i",
    providerKey: "ideogram",
    badge: "Illustration",
    supportsLora: false,
    supportsImageInput: false,
    supportsSeed: false,
    resolutions: null,
    aspectRatios: ["1:1", "3:4", "4:3", "9:16", "16:9"],
    defaultAspectRatio: "1:1",
    previewImageUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/ideogram-v3.avif",
    description:
      "Ideogram 3.0 for graphic illustration, poster layouts, tarot cards, and stylized compositions.",
  },
]);

export const STYLE_PRESETS = Object.freeze([
  {
    id: "soft-watercolor",
    name: "Soft watercolor",
    triggerPhrase: "Art Deco watercolor style",
    loraFile: "krea2_softwatercolor.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_softwatercolor.safetensors`,
    thumb: "/assets/styles/soft-watercolor.jpg",
    stylePrompt:
      "Art Deco watercolor style, luminous translucent watercolor washes, delicate ink contour edges, textured cold-press paper grain",
  },
  {
    id: "ink-wash",
    name: "Ink wash",
    triggerPhrase: "monochrome ink wash style",
    loraFile: "krea2_darkbrush.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_darkbrush.safetensors`,
    thumb: "/assets/styles/ink-wash.jpg",
    stylePrompt:
      "monochrome ink wash style, expressive sumi-e dark brush strokes, diluted grey washes on textured rice paper, poetic negative space",
  },
  {
    id: "stippling",
    name: "Stippling",
    triggerPhrase: "Monochrome stippling style",
    loraFile: "krea2_dotmatrix.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_dotmatrix.safetensors`,
    thumb: "/assets/styles/stippling.jpg",
    stylePrompt:
      "Monochrome stippling style, dense dot-matrix ink stippling on archival paper, finely graded dotted shadows and engraved lighting",
  },
  {
    id: "kids-drawing",
    name: "Kid's drawing",
    triggerPhrase: "naive expressive sketch style",
    loraFile: "krea2_kidsdrawing.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_kidsdrawing.safetensors`,
    thumb: "/assets/styles/kids-drawing.jpg",
    stylePrompt:
      "naive expressive sketch style, playful wax crayon and felt marker drawing on sketchbook paper, whimsical crooked lines and joyful color",
  },
  {
    id: "neon-drip",
    name: "Neon drip",
    triggerPhrase: "Textured abstract style",
    loraFile: "krea2_neondrip.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_neondrip.safetensors`,
    thumb: "/assets/styles/neon-drip.jpg",
    stylePrompt:
      "Textured abstract style, electric neon magenta and cyan paint drips over dark heavy impasto canvas, vibrant glowing splatter energy",
  },
  {
    id: "rainy-window",
    name: "Rainy window",
    triggerPhrase: "rainy window style",
    loraFile: "krea2_rainywindow.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_rainywindow.safetensors`,
    thumb: "/assets/styles/rainy-window.jpg",
    stylePrompt:
      "rainy window style, seen through rain-streaked glass with soft condensation droplets, warm dusk highlights diffused through mist",
  },
  {
    id: "retro-anime",
    name: "Retro anime",
    triggerPhrase: "Purple retro anime style",
    loraFile: "krea2_retroanime.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_retroanime.safetensors`,
    thumb: "/assets/styles/retro-anime.jpg",
    stylePrompt:
      "Purple retro anime style, 1990s cel animation aesthetic, lavender and violet dusk glow, subtle analog film bloom and halation",
  },
  {
    id: "sunset-blur",
    name: "Sunset blur",
    triggerPhrase: "ethereal motion blur style",
    loraFile: "krea2_sunsetblur.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_sunsetblur.safetensors`,
    thumb: "/assets/styles/sunset-blur.jpg",
    stylePrompt:
      "ethereal motion blur style, dreamy long-exposure golden and tangerine sunset glow, painterly motion trails and warm rim light",
  },
  {
    id: "vintage-tarot",
    name: "Vintage tarot",
    triggerPhrase: "vintage tarot style",
    loraFile: "krea2_vintagetarot.safetensors",
    loraUrl: `${KREA_LORA_BASE_URL}/krea2_vintagetarot.safetensors`,
    thumb: "/assets/styles/vintage-tarot.jpg",
    stylePrompt:
      "vintage tarot style, ornate Art Nouveau block-print woodcut illustration on aged parchment, muted ochre, crimson, and slate ink palette",
  },
]);

export function getStylePresetById(styleId) {
  return (
    STYLE_PRESETS.find((item) => item.id === styleId) || STYLE_PRESETS[0]
  );
}

export function getStyleModelById(modelId) {
  return (
    STYLE_MODELS.find((item) => item.id === modelId) || STYLE_MODELS[0]
  );
}

export function buildStyledPrompt({ prompt, styleId, useTriggerOnly = false }) {
  const cleanPrompt = String(prompt || "").trim();
  const preset = getStylePresetById(styleId);
  const styleSuffix = useTriggerOnly
    ? preset.triggerPhrase
    : preset.stylePrompt || preset.triggerPhrase;

  if (!cleanPrompt) return styleSuffix;
  const lowerPrompt = cleanPrompt.toLowerCase();
  if (lowerPrompt.includes(preset.triggerPhrase.toLowerCase())) {
    return cleanPrompt;
  }
  return `${cleanPrompt}, ${styleSuffix}`;
}

export function clampLoraStrength(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0.8;
  return Math.round(Math.min(1.5, Math.max(0.1, n)) * 100) / 100;
}

export function clampImageStrength(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0.8;
  return Math.round(Math.min(1, Math.max(0.05, n)) * 100) / 100;
}

export function validateStyleInputs({ prompt }) {
  if (!String(prompt || "").trim()) {
    return { valid: false, errorKey: "promptRequired" };
  }
  return { valid: true, errorKey: null };
}

export function buildStyleGenerationPayload({
  modelId = DEFAULT_STYLE_MODEL,
  styleId = DEFAULT_STYLE_ID,
  prompt,
  imageUrl = "",
  loraStrength = 0.8,
  imageStrength = 0.8,
  aspectRatio,
  resolution,
  enhancePrompt = true,
  seed = -1,
}) {
  const model = getStyleModelById(modelId);
  const preset = getStylePresetById(styleId);
  const finalPrompt = buildStyledPrompt({
    prompt,
    styleId: preset.id,
    useTriggerOnly: Boolean(model.supportsLora),
  });

  const payload = {
    model: model.id,
    endpoint: model.endpoint,
    prompt: finalPrompt,
    aspect_ratio: aspectRatio || model.defaultAspectRatio || "1:1",
  };

  if (Array.isArray(model.resolutions) && model.resolutions.length > 0) {
    payload.resolution =
      resolution && model.resolutions.includes(resolution)
        ? resolution
        : model.defaultResolution;
  }

  if (model.supportsLora) {
    payload.loras = [
      {
        path: preset.loraUrl,
        scale: clampLoraStrength(loraStrength),
      },
    ];
  }

  const trimmedImage = String(imageUrl || "").trim();
  if (model.supportsImageInput && trimmedImage) {
    payload.image_url = trimmedImage;
    payload.strength = clampImageStrength(imageStrength);
  }

  if (model.supportsEnhancePrompt) {
    payload.enhance_prompt = Boolean(enhancePrompt);
  }

  if (model.supportsPromptExtend) {
    payload.prompt_extend = Boolean(enhancePrompt);
  }

  if (model.id === "ideogram-v3-t2i") {
    payload.style = "Design";
  }

  if (model.supportsSeed) {
    const numericSeed = Number(seed);
    if (Number.isFinite(numericSeed) && numericSeed >= 0) {
      payload.seed = Math.round(numericSeed);
    } else if (model.id.startsWith("krea-v2")) {
      payload.seed = -1;
    }
  }

  return payload;
}
