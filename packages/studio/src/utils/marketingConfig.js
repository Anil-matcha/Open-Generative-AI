// Marketing Studio constants, validation, and payload helpers.
// Backed by Seedance 2 VIP Omni Reference (720p / 1080p) endpoints in muapi.js.

export const MARKETING_AVATARS = [
  {
    id: "aa252283-8591-4d14-91a8-41ce54187992",
    name: "Priya",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Priya.webp",
  },
  {
    id: "ba6c9b18-f79c-4dab-9649-88a181d0a038",
    name: "Elena",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Elena.webp",
  },
  {
    id: "30e2cadd-987c-4a7a-81c3-094d4fb3a65e",
    name: "Kai",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Kai.webp",
  },
  {
    id: "fbed59e1-4b8d-4625-9140-ef2044e0be72",
    name: "Sora",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Sora.webp",
  },
  {
    id: "bcd9e6ee-c000-48e6-9f4b-a20fc2a674f7",
    name: "Minji",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Minji.webp",
  },
  {
    id: "1da384ed-3856-45e4-bf4c-a496c7aa95ff",
    name: "Margot",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Margot.webp",
  },
  {
    id: "b799c8f5-fb6e-4905-b33b-cdefac153ec3",
    name: "Niko",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Niko.webp",
  },
  {
    id: "b6971dd4-55fa-4e64-b318-392b16504284",
    name: "Jin",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/Jin.webp",
  },
];

export const MARKETING_FORMATS = [
  {
    id: "ugc",
    name: "UGC",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/ugc.mp4",
  },
  {
    id: "tutorial",
    name: "Tutorial",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/ugc_how_to.mp4",
  },
  {
    id: "unboxing",
    name: "Unboxing",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/ugc_unboxing.mp4",
  },
  {
    id: "hyper-motion",
    name: "Hyper Motion",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/hyper-motion-mini.mp4",
  },
  {
    id: "product-review",
    name: "Product Review",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/product_review.mp4",
  },
  {
    id: "tv-spot",
    name: "TV Spot",
    url: "https://d3adwkbyhxyrtq.cloudfront.net/web-app/tv-spot-mini.mp4",
  },
];

export const MARKETING_ASPECT_RATIOS = [
  "9:16",
  "3:4",
  "4:3",
  "16:9",
  "1:1",
  "21:9",
];

export const MARKETING_RESOLUTIONS = ["720p", "1080p"];

export const MIN_DURATION_SECONDS = 4;
export const MAX_DURATION_SECONDS = 15;
export const DEFAULT_DURATION_SECONDS = 5;
export const MAX_ADDITIONAL_IMAGES = 6;
export const MAX_TOTAL_IMAGES = 9;
export const MAX_IMAGE_SIZE_BYTES = 50 * 1024 * 1024;

export function clampMarketingDuration(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_DURATION_SECONDS;
  return Math.min(
    MAX_DURATION_SECONDS,
    Math.max(MIN_DURATION_SECONDS, Math.round(num)),
  );
}

export function normalizeMarketingAspectRatio(ratio) {
  return MARKETING_ASPECT_RATIOS.includes(ratio) ? ratio : "9:16";
}

export function normalizeMarketingResolution(res) {
  return MARKETING_RESOLUTIONS.includes(res) ? res : "1080p";
}

export function validateMarketingInputs({ prompt, productImage }) {
  if (!String(prompt || "").trim()) {
    return { valid: false, errorKey: "missingScript" };
  }
  if (!String(productImage || "").trim()) {
    return { valid: false, errorKey: "missingProductImage" };
  }
  return { valid: true, errorKey: null };
}

export function buildMarketingPayload({
  prompt,
  ratio,
  res,
  duration,
  productImage,
  avatarImage,
  additionalImages = [],
  videoUrl,
}) {
  const normalizedImages = [
    productImage,
    avatarImage,
    ...(Array.isArray(additionalImages) ? additionalImages : []),
  ]
    .map((url) => String(url || "").trim())
    .filter(Boolean)
    .slice(0, MAX_TOTAL_IMAGES);

  const trimmedVideo = String(videoUrl || "").trim();

  return {
    prompt: String(prompt || "").trim(),
    aspect_ratio: normalizeMarketingAspectRatio(ratio),
    resolution: normalizeMarketingResolution(res),
    duration: clampMarketingDuration(duration),
    images_list: normalizedImages,
    video_files: trimmedVideo ? [trimmedVideo] : [],
  };
}
