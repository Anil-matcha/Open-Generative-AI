export const VIBE_MOTION_CATEGORIES = [
  "auto",
  "infographics",
  "text-animation",
  "social-media",
  "presentation",
  "logo",
  "product",
  "3d",
  "slideshow",
  "showcase",
  "reel",
];

export const IMAGE_REQUIRED_CATEGORIES = new Set([
  "slideshow",
  "showcase",
  "reel",
]);

export const VIBE_MOTION_ASPECT_RATIOS = ["16:9", "9:16", "1:1"];
export const MIN_DURATION_SECONDS = 5;
export const MAX_DURATION_SECONDS = 30;
export const DEFAULT_DURATION_SECONDS = 6;
export const MAX_IMAGES = 6;
export const MAX_VIDEOS = 2;
export const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024;
export const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024;

export const VIBE_MOTION_PREVIEW_URLS = {
  generate:
    "https://d3adwkbyhxyrtq.cloudfront.net/ai-images/186/712345784292/4a8c5c70-abcc-4920-873e-b0e219986453.jpg",
  edit:
    "https://cdn.muapi.ai/assets/41fe6d3b-ca18-4d2f-a312-a05658133dfe.avif",
};

export function requiresImagesForCategory(category) {
  return IMAGE_REQUIRED_CATEGORIES.has(String(category || "").toLowerCase());
}

export function clampDurationSeconds(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_DURATION_SECONDS;
  return Math.min(
    MAX_DURATION_SECONDS,
    Math.max(MIN_DURATION_SECONDS, Math.round(num)),
  );
}

export function normalizeAspectRatio(ratio) {
  return VIBE_MOTION_ASPECT_RATIOS.includes(ratio) ? ratio : "16:9";
}

export function normalizeCategory(category) {
  return VIBE_MOTION_CATEGORIES.includes(category) ? category : "auto";
}

export function validateVibeMotionInputs(
  { mode = "generate", prompt = "", category = "auto", images = [], editSourceId = "" },
  errorMessages = {},
) {
  if (mode === "edit") {
    if (!editSourceId) {
      return errorMessages.missingEditSource || "Please select a source generation to remix.";
    }
    if (!String(prompt || "").trim()) {
      return errorMessages.missingEditPrompt || "Please describe what to change in the remix.";
    }
    return null;
  }

  if (!String(prompt || "").trim()) {
    return errorMessages.missingPrompt || "Please describe the motion graphic to generate.";
  }

  if (requiresImagesForCategory(category) && (!Array.isArray(images) || images.length === 0)) {
    return (
      errorMessages.missingImagesForCategory ||
      "Selected category requires at least one uploaded image."
    );
  }

  return null;
}

export function buildVibeMotionPayload({
  mode = "generate",
  prompt = "",
  category = "auto",
  images = [],
  videos = [],
  aspectRatio = "16:9",
  duration = DEFAULT_DURATION_SECONDS,
  editSourceId = "",
}) {
  const ratio = normalizeAspectRatio(aspectRatio);
  const secs = clampDurationSeconds(duration);
  const text = String(prompt || "").trim();

  if (mode === "edit") {
    return {
      request_id: editSourceId || "",
      edit_prompt: text,
      aspect_ratio: ratio,
      duration_seconds: secs,
    };
  }

  const imageUrls = (Array.isArray(images) ? images : [])
    .map((item) => (typeof item === "string" ? item : item?.url))
    .filter(Boolean)
    .slice(0, MAX_IMAGES);

  const videoUrls = (Array.isArray(videos) ? videos : [])
    .map((item) => (typeof item === "string" ? item : item?.url))
    .filter(Boolean)
    .slice(0, MAX_VIDEOS);

  const payload = {
    prompt: text,
    category: normalizeCategory(category),
    aspect_ratio: ratio,
    duration_seconds: secs,
  };

  if (imageUrls.length > 0) payload.images_list = imageUrls;
  if (videoUrls.length > 0) payload.video_files = videoUrls;

  return payload;
}

export function isStaleRemixError(message) {
  const raw = String(message || "");
  return (
    raw.includes("animation code") ||
    raw.includes("does not have saved") ||
    raw.includes("Original generation does not")
  );
}
