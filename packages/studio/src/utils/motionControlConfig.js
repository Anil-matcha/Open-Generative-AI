export const MAX_VIDEO_SIZE_MB = 100;
export const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_SIZE_MB * 1024 * 1024;
export const MAX_IMAGE_SIZE_MB = 20;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;
export const DEFAULT_ASPECT_RATIOS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"];

export function clampDurationForModel(duration, model) {
  const min = Number(model?.minDuration) || 4;
  const max = Number(model?.maxDuration) || 30;
  const raw = Number(duration);
  if (!Number.isFinite(raw)) return Number(model?.defaultDuration) || min;
  return Math.min(max, Math.max(min, Math.round(raw)));
}

export function normalizeAspectRatioForModel(aspectRatio, model) {
  const allowed = model?.aspectRatios || DEFAULT_ASPECT_RATIOS;
  if (allowed.includes(aspectRatio)) return aspectRatio;
  return model?.defaultAspectRatio || allowed[0] || "16:9";
}

export function trimCharacterImagesForModel(images = [], model) {
  const maxImages = Number(model?.maxImages) || 30;
  return Array.isArray(images) ? images.slice(0, maxImages) : [];
}

// An empty seed box (also while typing "-") means random, not seed 0.
export function parseSeedInput(raw) {
  const text = String(raw ?? "").trim();
  const seed = text === "" ? -1 : Math.trunc(Number(text));
  return Number.isFinite(seed) ? seed : -1;
}

export function validateMotionControlInputs(
  { videoUrl, characterImages },
  errors = {},
) {
  if (!videoUrl) {
    return (
      errors.missingVideo || "Please upload or select a reference video first."
    );
  }
  if (!Array.isArray(characterImages) || characterImages.length === 0) {
    return (
      errors.missingImages ||
      "Please upload or select at least one character/performer image."
    );
  }
  return null;
}

export function buildMotionControlPayload({
  modelId,
  mode = "motion_transfer",
  videoUrl,
  characterImages = [],
  prompt = "",
  aspectRatio = "16:9",
  duration = 5,
  quality = "high",
  highBitrate = false,
  generateAudio = false,
  seed = -1,
  model = null,
}) {
  const resolvedDuration = clampDurationForModel(duration, model);
  const resolvedRatio = normalizeAspectRatioForModel(aspectRatio, model);
  const trimmedImages = trimCharacterImagesForModel(characterImages, model).map(
    (item) => (typeof item === "string" ? item : item?.url),
  ).filter(Boolean);

  return {
    model: modelId || model?.id || "seedance-2.5-motion-control",
    mode: mode === "objects_swap" ? "objects_swap" : "motion_transfer",
    video_url: videoUrl,
    images_list: trimmedImages,
    prompt: String(prompt || "").trim(),
    aspect_ratio: resolvedRatio,
    duration: resolvedDuration,
    quality: quality === "basic" ? "basic" : "high",
    high_bitrate: Boolean(highBitrate),
    generate_audio: Boolean(generateAudio),
    seed: Number.isFinite(Number(seed)) ? Number(seed) : -1,
  };
}
