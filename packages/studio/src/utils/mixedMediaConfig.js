// Mixed Media Effects configuration, curated Muapi models, looks, validation, and payload helpers.

export const MAX_VIDEO_SIZE_MB = 100;
export const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_SIZE_MB * 1024 * 1024;
export const MAX_IMAGE_SIZE_MB = 20;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

export const MIXED_MEDIA_PROVIDER_META = Object.freeze({
  bytedance: {
    key: "bytedance",
    name: "ByteDance",
    logo: "https://cdn.muapi.ai/models/bytedance.png",
  },
  google: {
    key: "google",
    name: "Google",
    logo: "https://cdn.muapi.ai/models/gemini.png",
  },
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
  bfl: {
    key: "bfl",
    name: "Black Forest Labs",
    logo: "https://cdn.muapi.ai/models/bfl.png",
  },
});

export const MIXED_MEDIA_ANCHOR_MODELS = Object.freeze([
  {
    id: "flux-2-klein-9b-turbo-edit",
    name: "FLUX.2 Klein 9B Turbo Edit",
    providerKey: "bfl",
    badge: "Fast Look Lock",
    description:
      "Fast image-edit model used to restyle frame 0 before running the video pass.",
  },
  {
    id: "seedream-5.0-edit",
    name: "Seedream 5.0 Edit",
    providerKey: "bytedance",
    badge: "Painterly",
    description:
      "High-detail stylized frame-0 editor ideal for anime, claymation, and illustration looks.",
  },
]);

export const DEFAULT_MIXED_MEDIA_ANCHOR_MODEL = "flux-2-klein-9b-turbo-edit";

export const MIXED_MEDIA_VIDEO_MODELS = Object.freeze([
  {
    id: "seedance-2.5-flash-video-edit",
    name: "Seedance 2.5 Flash Edit",
    providerKey: "bytedance",
    badge: "Recommended",
    supportsImagesList: true,
    requiresImagesList: false,
    supportsGenerateAudio: true,
    resolutions: ["480p", "720p"],
    defaultResolution: "720p",
    previewImageUrl:
      "https://cdn.muapi.ai/assets/280a2eb3-0b7b-48d7-b984-02d2050563cc.avif",
    description:
      "Best balance of cost and style fidelity; keeps source clip length with optional frame-0 style anchor.",
  },
  {
    id: "gemini-omni-flash-1-2-video-edit",
    name: "Gemini Omni 1.2 Flash Edit",
    providerKey: "google",
    badge: "Fastest",
    supportsImagesList: true,
    requiresImagesList: false,
    supportsAspectRatio: true,
    aspectRatios: ["16:9", "9:16", "auto"],
    defaultAspectRatio: "16:9",
    resolutions: ["360p", "720p", "1080p", "4k"],
    defaultResolution: "720p",
    previewImageUrl:
      "https://cdn.muapi.ai/assets/fa61fdf7-ec54-44c5-91ab-6d05d7ac7417.avif",
    description:
      "Lowest-cost multimodal V2V restyle (up to 15s) with optional reference image guidance.",
  },
  {
    id: "seedance-2.5-video-edit",
    name: "Seedance 2.5 Video Edit",
    providerKey: "bytedance",
    badge: "Pro Quality",
    supportsImagesList: true,
    requiresImagesList: false,
    supportsAspectRatio: true,
    aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    defaultAspectRatio: "16:9",
    supportsGenerateAudio: true,
    supportsHighBitrate: true,
    previewImageUrl:
      "https://cdn.muapi.ai/assets/923904cb-38a9-4c7f-9a33-15cc1050f899.avif",
    description:
      "Full Seedance 2.5 video-to-video editor with high-bitrate output and frame-0 anchor support.",
  },
  {
    id: "kling-o1-video-edit-fast",
    name: "Kling O1 Edit Fast",
    providerKey: "kling",
    badge: "Temporal Lock",
    supportsImagesList: true,
    requiresImagesList: true,
    supportsAspectRatio: true,
    aspectRatios: ["16:9", "9:16", "1:1"],
    defaultAspectRatio: "16:9",
    supportsKeepOriginalSound: true,
    previewVideoUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/kling-o1-video-edit-fast.mp4",
    previewImageUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/kling-o1-video-edit-fast.avif",
    description:
      "High temporal coherence restyling powered by a restyled frame-0 reference image.",
  },
  {
    id: "kling-o1-video-edit",
    name: "Kling O1 Pro Edit",
    providerKey: "kling",
    badge: "Pro Temporal",
    supportsImagesList: true,
    requiresImagesList: true,
    supportsAspectRatio: true,
    aspectRatios: ["16:9", "9:16", "1:1"],
    defaultAspectRatio: "16:9",
    supportsKeepOriginalSound: true,
    previewVideoUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/kling-o1-video-edit.mp4",
    previewImageUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/kling-o1-video-edit.avif",
    description:
      "Pro Kling O1 V2V edit with frame-0 look anchoring and original sound preservation.",
  },
  {
    id: "runway-aleph-v2v",
    name: "Runway Aleph",
    providerKey: "runway",
    badge: "1-Step Style",
    supportsImagesList: false,
    requiresImagesList: false,
    supportsAspectRatio: true,
    aspectRatios: ["9:16", "16:9", "1:1", "4:3", "3:4", "21:9"],
    defaultAspectRatio: "16:9",
    previewImageUrl:
      "https://d3adwkbyhxyrtq.cloudfront.net/muapi/homepage/runway-aleph-v2v.avif",
    description:
      "Single-pass prompt-driven V2V restyling that preserves scene motion and structure.",
  },
]);

export const DEFAULT_MIXED_MEDIA_MODEL = "seedance-2.5-flash-video-edit";

export const MIXED_MEDIA_LOOKS = Object.freeze([
  {
    id: "anime",
    name: "Anime",
    thumb: "/assets/home/mixed-media/anime.png",
    stylePrompt:
      "Japanese TV anime style, cel shading, clean line art, vibrant flat colors; people drawn as anime characters with expressive eyes, keeping their exact pose, hair, and outfit",
  },
  {
    id: "claymation",
    name: "Claymation",
    thumb: "/assets/home/mixed-media/claymation.png",
    stylePrompt:
      "Stop-motion claymation, hand-sculpted plasticine figures and miniature clay world, subtle fingerprint textures, soft studio lighting",
  },
  {
    id: "watercolor",
    name: "Watercolor",
    thumb: "/assets/home/mixed-media/watercolor.png",
    stylePrompt:
      "Loose watercolor painting on textured cold-press paper, soft bleeding washes, wet pigment edges, hand-painted brush marks, no photographic texture",
  },
  {
    id: "comic-book",
    name: "Comic book",
    thumb: "/assets/home/mixed-media/comic-book.png",
    stylePrompt:
      "American comic book style, bold black ink outlines, halftone dot shading, dynamic cross-hatching, saturated print colors",
  },
  {
    id: "felt-toy",
    name: "Felt toy",
    thumb: "/assets/home/mixed-media/felt-toy.png",
    stylePrompt:
      "Handmade needle-felted wool and soft felt diorama, visible stitched seams and fuzzy fabric fibers, miniature tactile lighting",
  },
  {
    id: "oil-painting",
    name: "Oil painting",
    thumb: "/assets/home/mixed-media/oil-painting.png",
    stylePrompt:
      "Thick impasto oil painting on canvas, expressive palette-knife and bristle brush strokes, classical rich pigments",
  },
  {
    id: "brick-toy",
    name: "Brick toy",
    thumb: "/assets/home/mixed-media/brick-toy.png",
    stylePrompt:
      "World and characters rebuilt out of interlocking plastic toy bricks, glossy ABS studs, miniature stop-motion brickfilm aesthetic",
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    thumb: "/assets/home/mixed-media/cyberpunk.png",
    stylePrompt:
      "Futuristic cyberpunk neon night aesthetic, glowing magenta and cyan rim lights, holographic reflections, wet chrome surfaces",
  },
  {
    id: "paper-cutout",
    name: "Paper cutout",
    thumb: "/assets/home/mixed-media/paper-cutout.png",
    stylePrompt:
      "Layered papercraft cutout animation, stacked matte colored paper shapes, crisp cut edges, soft drop shadows between depth layers",
  },
  {
    id: "pencil-sketch",
    name: "Pencil sketch",
    thumb: "/assets/home/mixed-media/pencil-sketch.png",
    stylePrompt:
      "Graphite pencil sketch on white sketch paper, hand-drawn contour lines, fine cross-hatching shading, monochrome illustration",
  },
  {
    id: "film-noir",
    name: "Film noir",
    thumb: "/assets/home/mixed-media/film-noir.png",
    stylePrompt:
      "1940s black and white film noir cinematography, high-contrast chiaroscuro shadows, dramatic key lighting, subtle silver halide grain",
  },
  {
    id: "ukiyo-e",
    name: "Ukiyo-e",
    thumb: "/assets/home/mixed-media/ukiyo-e.png",
    stylePrompt:
      "Traditional Japanese ukiyo-e woodblock print, flat mineral pigment fills, bold carved sumi ink outlines, textured washi paper grain",
  },
  {
    id: "stained-glass",
    name: "Stained glass",
    thumb: "/assets/home/mixed-media/stained-glass.png",
    stylePrompt:
      "Illuminated stained glass mosaic window, every subject and background divided into glowing translucent colored glass panes joined by dark lead lines",
  },
  {
    id: "low-poly-3d",
    name: "Low-poly 3D",
    thumb: "/assets/home/mixed-media/low-poly-3d.png",
    stylePrompt:
      "Stylized low-poly 3D render, crisp faceted geometric triangles, flat-shaded polygons, clean pastel studio lighting",
  },
  {
    id: "charcoal",
    name: "Charcoal",
    thumb: "/assets/home/mixed-media/charcoal.png",
    stylePrompt:
      "Expressive charcoal drawing on rough tooth paper, deep velvety blacks, smudged tonal gradients, raw sketch strokes",
  },
  {
    id: "pop-art",
    name: "Pop art",
    thumb: "/assets/home/mixed-media/pop-art.png",
    stylePrompt:
      "Vibrant 1960s pop art screenprint, Ben-Day halftone dots, high-contrast primary colors, thick graphic black outlines",
  },
]);

export function getMixedMediaLookById(lookId) {
  return (
    MIXED_MEDIA_LOOKS.find((item) => item.id === lookId) || MIXED_MEDIA_LOOKS[0]
  );
}

export function getMixedMediaVideoModel(modelId) {
  return (
    MIXED_MEDIA_VIDEO_MODELS.find((item) => item.id === modelId) ||
    MIXED_MEDIA_VIDEO_MODELS[0]
  );
}

export function getMixedMediaAnchorModel(modelId) {
  return (
    MIXED_MEDIA_ANCHOR_MODELS.find((item) => item.id === modelId) ||
    MIXED_MEDIA_ANCHOR_MODELS[0]
  );
}

export function buildMixedMediaFrameEditPrompt({
  lookId,
  details = "",
  negativePrompt = "",
}) {
  const look = getMixedMediaLookById(lookId);
  const parts = [
    `Redraw this exact frame in ${look.name} style, preserving the exact composition, people, poses, expressions, and setting: ${look.stylePrompt}`,
  ];
  const trimmedDetails = String(details || "").trim();
  if (trimmedDetails) {
    parts.push(`Scene details: ${trimmedDetails}`);
  }
  const trimmedNeg = String(negativePrompt || "").trim();
  if (trimmedNeg) {
    parts.push(`Avoid: ${trimmedNeg}`);
  }
  return parts.join(". ");
}

export function buildMixedMediaVideoPrompt({
  lookId,
  details = "",
  negativePrompt = "",
  hasAnchorFrame = false,
}) {
  const look = getMixedMediaLookById(lookId);
  const parts = [
    hasAnchorFrame
      ? `Transform this entire video into ${look.name} style matching the reference frame's exact visual aesthetic across every frame while preserving the source video's motion, timing, camera movement, and composition: ${look.stylePrompt}`
      : `Transform this entire video into ${look.name} style across every frame while preserving the original motion, composition, timing, and camera movement: ${look.stylePrompt}`,
  ];
  const trimmedDetails = String(details || "").trim();
  if (trimmedDetails) {
    parts.push(trimmedDetails);
  }
  const trimmedNeg = String(negativePrompt || "").trim();
  if (trimmedNeg) {
    parts.push(`Avoid ${trimmedNeg}`);
  }
  return parts.join(". ");
}

export function validateMixedMediaInputs({
  videoUrl,
  modelId,
  restyleFirstFrame = true,
  hasFirstFrameSource = false,
}) {
  if (!String(videoUrl || "").trim()) {
    return { valid: false, errorKey: "missingVideo" };
  }
  const model = getMixedMediaVideoModel(modelId);
  if (model.requiresImagesList && !restyleFirstFrame && !hasFirstFrameSource) {
    return { valid: false, errorKey: "requiresAnchorFrame" };
  }
  return { valid: true, errorKey: null };
}

export function buildMixedMediaFrameEditPayload({
  anchorModelId = DEFAULT_MIXED_MEDIA_ANCHOR_MODEL,
  firstFrameUrl,
  lookId,
  details = "",
  negativePrompt = "",
  aspectRatio,
}) {
  const anchorModel = getMixedMediaAnchorModel(anchorModelId);
  return {
    model: anchorModel.id,
    images_list: [String(firstFrameUrl || "").trim()],
    prompt: buildMixedMediaFrameEditPrompt({
      lookId,
      details,
      negativePrompt,
    }),
    ...(aspectRatio && aspectRatio !== "auto" ? { aspect_ratio: aspectRatio } : {}),
  };
}

export function buildMixedMediaVideoPayload({
  modelId = DEFAULT_MIXED_MEDIA_MODEL,
  videoUrl,
  lookId,
  details = "",
  negativePrompt = "",
  styledFrameUrl = null,
  resolution,
  aspectRatio,
  generateAudio = true,
  keepOriginalSound = true,
  highBitrate = false,
  seed = -1,
}) {
  const model = getMixedMediaVideoModel(modelId);
  const hasAnchor = Boolean(model.supportsImagesList && styledFrameUrl);
  const payload = {
    model: model.id,
    video_url: String(videoUrl || "").trim(),
    prompt: buildMixedMediaVideoPrompt({
      lookId,
      details,
      negativePrompt,
      hasAnchorFrame: hasAnchor,
    }),
  };

  if (hasAnchor) {
    payload.images_list = [String(styledFrameUrl).trim()];
  }

  if (Array.isArray(model.resolutions) && model.resolutions.length > 0) {
    payload.resolution = model.resolutions.includes(resolution)
      ? resolution
      : model.defaultResolution || model.resolutions[0];
  }

  if (model.supportsAspectRatio && Array.isArray(model.aspectRatios)) {
    payload.aspect_ratio = model.aspectRatios.includes(aspectRatio)
      ? aspectRatio
      : model.defaultAspectRatio || model.aspectRatios[0];
  }

  if (model.supportsGenerateAudio) {
    payload.generate_audio = Boolean(generateAudio);
  }

  if (model.supportsKeepOriginalSound) {
    payload.keep_original_sound = Boolean(keepOriginalSound);
  }

  if (model.supportsHighBitrate) {
    payload.high_bitrate = Boolean(highBitrate);
  }

  if (seed !== undefined && seed !== null && Number(seed) !== -1 && Number.isFinite(Number(seed))) {
    payload.seed = Number(seed);
  }

  return payload;
}

/**
 * Capture frame 0 from a browser Video File or CORS-accessible URL as a JPEG Blob.
 * Returns null gracefully if decoding fails or a remote video taints the canvas.
 */
export async function extractFirstFrameBlob(videoSource) {
  if (typeof document === "undefined" || !videoSource) return null;

  const isFile = typeof File !== "undefined" && videoSource instanceof File;
  const isBlob = typeof Blob !== "undefined" && videoSource instanceof Blob;
  const src = isFile || isBlob ? URL.createObjectURL(videoSource) : String(videoSource);

  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    if (!isFile && !isBlob) {
      video.crossOrigin = "anonymous";
    }
    video.preload = "auto";

    let settled = false;
    const cleanup = () => {
      if (isFile || isBlob) {
        URL.revokeObjectURL(src);
      }
      video.removeAttribute("src");
      video.load();
    };

    const finish = (result) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), 8000);

    const captureFrame = () => {
      try {
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (!width || !height) {
          finish(null);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              finish(null);
              return;
            }
            finish(new File([blob], "mixed-media-frame0.jpg", { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.92,
        );
      } catch {
        // Cross-origin video without CORS headers taints the canvas; fall back cleanly.
        finish(null);
      }
    };

    video.onloadeddata = () => {
      if (video.readyState >= 2) {
        captureFrame();
      }
    };
    video.onerror = () => finish(null);
    video.src = src;
  });
}
