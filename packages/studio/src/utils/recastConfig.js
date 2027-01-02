// Recast / Body Swap Studio configuration, validation, and payload helpers.

export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

export const RECAST_PROVIDER_META = {
  kling: {
    key: "kling",
    name: "Kling AI",
    logo: "https://cdn.muapi.ai/models/kling.png",
  },
  runway: {
    key: "runway",
    name: "Runway",
    logo: "https://cdn.muapi.ai/models/runway.png",
  },
  alibaba: {
    key: "alibaba",
    name: "Alibaba",
    logo: "https://cdn.muapi.ai/models/alibaba.png",
  },
};

export const RECAST_MODEL_MEDIA = {
  "kling-v3.0-pro-recast": {
    previewVideoUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/kling-v3.0-pro-motion-control.mp4",
    previewImageUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/kling-v3.0-pro-motion-control.avif",
    providerKey: "kling",
  },
  "runway-act-two-recast": {
    previewVideoUrl: null,
    previewImageUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/muapi/homepage/runway-act-two-i2v.avif",
    providerKey: "runway",
  },
  "wan2.2-animate-recast": {
    previewVideoUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/wan2.2-animate-out.mp4",
    previewImageUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/wan2.2-animate-image.avif",
    providerKey: "alibaba",
  },
};

export function isImageMediaUrl(url) {
  const value = String(url || "").trim();
  if (!value) return false;
  if (value.startsWith("data:image/")) return true;
  if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(value)) return false;
  if (/\.(jpeg|jpg|gif|png|webp|avif)(\?|#|$)/i.test(value)) return true;
  return /\/ai-images\//i.test(value);
}

export function validateRecastInputs({ videoUrl, imageUrl }) {
  if (!String(videoUrl || "").trim()) {
    return { valid: false, errorKey: "missingVideo" };
  }
  if (!String(imageUrl || "").trim()) {
    return { valid: false, errorKey: "missingImage" };
  }
  return { valid: true, errorKey: null };
}

export function buildRecastPayload({
  model,
  videoUrl,
  imageUrl,
  prompt,
  aspectRatio,
  characterOrientation,
  keepOriginalSound,
  mode,
  resolution,
}) {
  const inputs = model?.inputs || {};
  const payload = {
    model: model?.id || "kling-v3.0-pro-recast",
    video_url: String(videoUrl || "").trim(),
    image_url: String(imageUrl || "").trim(),
  };

  if (model?.hasPrompt && String(prompt || "").trim()) {
    payload.prompt = String(prompt).trim();
  }
  if (inputs.aspect_ratio) {
    const allowed = inputs.aspect_ratio.enum || [];
    payload.aspect_ratio = allowed.includes(aspectRatio)
      ? aspectRatio
      : inputs.aspect_ratio.default || allowed[0] || "16:9";
  }
  if (inputs.character_orientation) {
    const allowed = inputs.character_orientation.enum || ["image", "video"];
    payload.character_orientation = allowed.includes(characterOrientation)
      ? characterOrientation
      : inputs.character_orientation.default || "image";
  }
  if (inputs.keep_original_sound) {
    payload.keep_original_sound =
      typeof keepOriginalSound === "boolean"
        ? keepOriginalSound
        : Boolean(inputs.keep_original_sound.default ?? true);
  }
  if (inputs.mode) {
    const allowed = inputs.mode.enum || ["animate", "replace"];
    payload.mode = allowed.includes(mode)
      ? mode
      : inputs.mode.default || "animate";
  }
  if (inputs.resolution) {
    const allowed = inputs.resolution.enum || ["480p", "720p"];
    payload.resolution = allowed.includes(resolution)
      ? resolution
      : inputs.resolution.default || "480p";
  }

  return payload;
}
