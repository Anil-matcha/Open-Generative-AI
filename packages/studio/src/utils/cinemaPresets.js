export const CAMERA_MAP = {
  "Modular 8K Digital": "modular 8K digital cinema camera",
  "Full-Frame Cine Digital": "full-frame digital cinema camera",
  "Grand Format 70mm Film": "grand format 70mm film camera",
  "Studio Digital S35": "Super 35 studio digital camera",
  "Classic 16mm Film": "classic 16mm film camera",
  "Premium Large Format Digital": "premium large-format digital cinema camera",
};

export const LENS_MAP = {
  "Creative Tilt Lens": "creative tilt lens effect",
  "Compact Anamorphic": "compact anamorphic lens",
  "Extreme Macro": "extreme macro lens",
  "70s Cinema Prime": "1970s cinema prime lens",
  "Classic Anamorphic": "classic anamorphic lens",
  "Premium Modern Prime": "premium modern prime lens",
  "Warm Cinema Prime": "warm-toned cinema prime lens",
  "Swirl Bokeh Portrait": "swirl bokeh portrait lens",
  "Vintage Prime": "vintage prime lens",
  "Halation Diffusion": "halation diffusion filter",
  "Clinical Sharp Prime": "ultra-sharp clinical prime lens",
};

export const FOCAL_PERSPECTIVE = {
  8: "ultra-wide perspective",
  14: "wide-angle perspective",
  24: "wide-angle dynamic perspective",
  35: "natural cinematic perspective",
  50: "standard portrait perspective",
  85: "classic portrait perspective",
};

export const APERTURE_EFFECT = {
  "f/1.4": "shallow depth of field, creamy bokeh",
  "f/4": "balanced depth of field",
  "f/11": "deep focus clarity, sharp foreground to background",
};

export const ASSET_URLS = {
  "Modular 8K Digital": "/assets/cinema/modular_8k_digital.webp",
  "Full-Frame Cine Digital": "/assets/cinema/full_frame_cine_digital.webp",
  "Grand Format 70mm Film": "/assets/cinema/grand_format_70mm_film.webp",
  "Studio Digital S35": "/assets/cinema/studio_digital_s35.webp",
  "Classic 16mm Film": "/assets/cinema/classic_16mm_film.webp",
  "Premium Large Format Digital": "/assets/cinema/premium_large_format_digital.webp",
  "Creative Tilt Lens": "/assets/cinema/creative_tilt_lens.webp",
  "Compact Anamorphic": "/assets/cinema/compact_anamorphic.webp",
  "Extreme Macro": "/assets/cinema/extreme_macro.webp",
  "70s Cinema Prime": "/assets/cinema/70s_cinema_prime.webp",
  "Classic Anamorphic": "/assets/cinema/classic_anamorphic.webp",
  "Premium Modern Prime": "/assets/cinema/premium_modern_prime.webp",
  "Warm Cinema Prime": "/assets/cinema/warm_cinema_prime.webp",
  "Swirl Bokeh Portrait": "/assets/cinema/swirl_bokeh_portrait.webp",
  "Vintage Prime": "/assets/cinema/vintage_prime.webp",
  "Halation Diffusion": "/assets/cinema/halation_diffusion.webp",
  "Clinical Sharp Prime": "/assets/cinema/clinical_sharp_prime.webp",
  "f/1.4": "/assets/cinema/f_1_4.webp",
  "f/4": "/assets/cinema/f_4.webp",
  "f/11": "/assets/cinema/f_11.webp",
};

export const ASPECT_RATIOS = ["16:9", "21:9", "9:16", "1:1", "4:5"];
export const RESOLUTIONS = ["1K", "2K", "4K"];
export const CAMERAS = Object.keys(CAMERA_MAP);
export const LENSES = Object.keys(LENS_MAP);
export const FOCAL_LENGTHS = Object.keys(FOCAL_PERSPECTIVE).map((k) => parseInt(k, 10));
export const APERTURES = Object.keys(APERTURE_EFFECT);

export const CINEMA_PRESETS = [
  {
    id: "imax-anamorphic",
    name: "70mm Anamorphic Epic",
    tagline: "Grand Format 70mm Film · Classic Anamorphic · 35mm · f/1.4",
    camera: "Grand Format 70mm Film",
    lens: "Classic Anamorphic",
    focal: 35,
    aperture: "f/1.4",
    aspect_ratio: "21:9",
    resolution: "4K",
    image: ASSET_URLS["Grand Format 70mm Film"],
    samplePrompt: "Lone astronaut standing before a towering monolith on a windswept red desert at blue hour, dramatic volumetric rays",
  },
  {
    id: "modern-blockbuster",
    name: "Modular 8K Action",
    tagline: "Modular 8K Digital · Premium Modern Prime · 24mm · f/4",
    camera: "Modular 8K Digital",
    lens: "Premium Modern Prime",
    focal: 24,
    aperture: "f/4",
    aspect_ratio: "16:9",
    resolution: "2K",
    image: ASSET_URLS["Modular 8K Digital"],
    samplePrompt: "Neon-lit wet cobblestone alley in Tokyo during light rain, crisp reflections and atmospheric steam",
  },
  {
    id: "intimate-portrait",
    name: "Large Format Portrait",
    tagline: "Premium Large Format Digital · Swirl Bokeh Portrait · 85mm · f/1.4",
    camera: "Premium Large Format Digital",
    lens: "Swirl Bokeh Portrait",
    focal: 85,
    aperture: "f/1.4",
    aspect_ratio: "4:5",
    resolution: "2K",
    image: ASSET_URLS["Swirl Bokeh Portrait"],
    samplePrompt: "Close-up character study by candlelit window at twilight, warm skin tones and painterly background bokeh",
  },
  {
    id: "indie-16mm",
    name: "16mm Film Grain",
    tagline: "Classic 16mm Film · 70s Cinema Prime · 35mm · f/1.4",
    camera: "Classic 16mm Film",
    lens: "70s Cinema Prime",
    focal: 35,
    aperture: "f/1.4",
    aspect_ratio: "16:9",
    resolution: "2K",
    image: ASSET_URLS["Classic 16mm Film"],
    samplePrompt: "Vintage convertible parked outside a desert diner at dusk, warm tungsten neon glow and subtle halation",
  },
  {
    id: "halation-dream",
    name: "Halation Bloom",
    tagline: "Full-Frame Cine Digital · Halation Diffusion · 50mm · f/1.4",
    camera: "Full-Frame Cine Digital",
    lens: "Halation Diffusion",
    focal: 50,
    aperture: "f/1.4",
    aspect_ratio: "16:9",
    resolution: "2K",
    image: ASSET_URLS["Halation Diffusion"],
    samplePrompt: "Jazz saxophonist under smoky warm club spotlights, soft halation highlights and deep velvety shadows",
  },
  {
    id: "architectural-deep",
    name: "Ultra-Wide Architectural",
    tagline: "Studio Digital S35 · Clinical Sharp Prime · 14mm · f/11",
    camera: "Studio Digital S35",
    lens: "Clinical Sharp Prime",
    focal: 14,
    aperture: "f/11",
    aspect_ratio: "21:9",
    resolution: "4K",
    image: ASSET_URLS["Studio Digital S35"],
    samplePrompt: "Brutalist concrete atrium bathed in sharp geometric skylight beams, deep focus from foreground floor to ceiling",
  },
  {
    id: "macro-miniature",
    name: "Extreme Cinema Macro",
    tagline: "Full-Frame Cine Digital · Extreme Macro · 85mm · f/1.4",
    camera: "Full-Frame Cine Digital",
    lens: "Extreme Macro",
    focal: 85,
    aperture: "f/1.4",
    aspect_ratio: "1:1",
    resolution: "2K",
    image: ASSET_URLS["Extreme Macro"],
    samplePrompt: "Water droplets glistening on emerald fern leaves at sunrise, razor-thin plane of focus",
  },
  {
    id: "tilt-shift-city",
    name: "Creative Tilt Scene",
    tagline: "Modular 8K Digital · Creative Tilt Lens · 50mm · f/4",
    camera: "Modular 8K Digital",
    lens: "Creative Tilt Lens",
    focal: 50,
    aperture: "f/4",
    aspect_ratio: "9:16",
    resolution: "2K",
    image: ASSET_URLS["Creative Tilt Lens"],
    samplePrompt: "Rain-slicked train platform in alpine valley at blue hour with selective tilt plane focus",
  },
];

export function buildNanoBananaPrompt(
  basePrompt,
  camera,
  lens,
  focalLength,
  aperture,
) {
  const cameraDesc = CAMERA_MAP[camera] || camera;
  const lensDesc = LENS_MAP[lens] || lens;
  const perspective = FOCAL_PERSPECTIVE[focalLength] || "";
  const depthEffect = APERTURE_EFFECT[aperture] || "";
  const qualityTags = [
    "professional photography",
    "ultra-detailed",
    "8K resolution",
  ];
  const parts = [
    basePrompt,
    `shot on a ${cameraDesc}`,
    `using a ${lensDesc} at ${focalLength}mm ${perspective ? `(${perspective})` : ""}`,
    `aperture ${aperture}`,
    depthEffect,
    "cinematic lighting",
    "natural color science",
    "high dynamic range",
    qualityTags.join(", "),
  ];
  return parts.filter((p) => p && p.trim() !== "").join(", ");
}

export function buildCinemaPayload({
  prompt = "",
  camera = CAMERAS[0],
  lens = LENSES[0],
  focal = 35,
  aperture = "f/1.4",
  aspect_ratio = "16:9",
  resolution = "2K",
  uploadedImage = null,
} = {}) {
  const trimmed = String(prompt || "").trim();
  const model = uploadedImage ? "nano-banana-pro-edit" : "nano-banana-pro";
  return {
    model,
    prompt: buildNanoBananaPrompt(trimmed, camera, lens, focal, aperture),
    aspect_ratio,
    resolution: String(resolution || "2K").toLowerCase(),
    negative_prompt: "blurry, low quality, distortion, bad composition",
    images_list: uploadedImage ? [uploadedImage] : [],
  };
}
