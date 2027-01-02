const NUMERIC_TYPES = new Set(["int", "integer", "float", "number"]);
const VIDEO_URL_RE = /\.(mp4|webm|mov|m4v)(?:$|[?#])/i;

export function getLipSyncPreviewMedia(model) {
  const videoCandidate = [model?.example_url, model?.exampleUrl, model?.image_url]
    .find((url) => VIDEO_URL_RE.test(url || ""));
  const imageCandidate = [model?.image_url, model?.imageUrl, model?.example_url, model?.exampleUrl]
    .find((url) => url && !VIDEO_URL_RE.test(url));

  if (videoCandidate) {
    return {
      url: videoCandidate,
      isVideo: true,
      posterUrl: imageCandidate || "",
    };
  }
  return {
    url: imageCandidate || "",
    isVideo: false,
    posterUrl: imageCandidate || "",
  };
}

export const LIPSYNC_PROVIDERS = {
  bytedance: {
    id: "bytedance",
    name: "ByteDance",
    logo: "https://cdn.muapi.ai/models/bytedance.png",
    invert: false,
    text: "BD",
    bg: "bg-sky-500/10 text-sky-400 border-sky-500/25",
  },
  lightricks: {
    id: "lightricks",
    name: "Lightricks",
    logo: "https://cdn.muapi.ai/models/lightricks.png",
    invert: true,
    text: "LT",
    bg: "bg-purple-500/10 text-purple-400 border-purple-500/25",
  },
  kling: {
    id: "kling",
    name: "Kling",
    logo: "https://cdn.muapi.ai/models/kling.png",
    invert: false,
    text: "KL",
    bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  },
  alibaba: {
    id: "alibaba",
    name: "Alibaba",
    logo: "https://cdn.muapi.ai/models/alibaba.png",
    invert: false,
    text: "QW",
    bg: "bg-orange-500/10 text-orange-400 border-orange-500/25",
  },
  meigenai: {
    id: "meigenai",
    name: "MeiGen AI",
    logo: null,
    invert: false,
    text: "MG",
    bg: "bg-indigo-500/10 text-indigo-400 border-indigo-500/25",
  },
  volcengine: {
    id: "volcengine",
    name: "Volcengine",
    logo: "https://cdn.muapi.ai/models/bytedance.png",
    invert: false,
    text: "VE",
    bg: "bg-cyan-500/10 text-cyan-400 border-cyan-500/25",
  },
  sync: {
    id: "sync",
    name: "Sync",
    logo: null,
    invert: false,
    text: "SY",
    bg: "bg-teal-500/10 text-teal-400 border-teal-500/25",
  },
  latentsync: {
    id: "latentsync",
    name: "LatentSync",
    logo: "https://cdn.muapi.ai/models/bytedance.png",
    invert: false,
    text: "LS",
    bg: "bg-violet-500/10 text-violet-400 border-violet-500/25",
  },
  creatify: {
    id: "creatify",
    name: "Creatify",
    logo: null,
    invert: false,
    text: "CR",
    bg: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  },
  veed: {
    id: "veed",
    name: "VEED",
    logo: null,
    invert: false,
    text: "VD",
    bg: "bg-pink-500/10 text-pink-400 border-pink-500/25",
  },
  muapi: {
    id: "muapi",
    name: "MuAPI",
    logo: "https://cdn.muapi.ai/models/muapi.png",
    invert: false,
    text: "MU",
    bg: "bg-primary/10 text-primary border-primary/25",
  },
};

export function resolveLipSyncProvider(model) {
  const id = String(model?.id || "").toLowerCase();
  const provider = String(model?.provider || "").toLowerCase();
  const family = String(model?.family || "").toLowerCase();

  if (provider === "bytedance" || family === "omnihuman" || id.startsWith("omnihuman")) {
    return LIPSYNC_PROVIDERS.bytedance;
  }
  if (provider === "lightricks" || family.startsWith("ltx") || id.startsWith("ltx-")) {
    return LIPSYNC_PROVIDERS.lightricks;
  }
  if (provider === "kling" || family.startsWith("kling") || id.startsWith("kling-")) {
    return LIPSYNC_PROVIDERS.kling;
  }
  if (provider === "alibaba" || family === "wan" || id.startsWith("wan")) {
    return LIPSYNC_PROVIDERS.alibaba;
  }
  if (provider === "meigenai" || family === "infinitetalk" || id.startsWith("infinitetalk")) {
    return LIPSYNC_PROVIDERS.meigenai;
  }
  if (provider === "volcengine" || family === "volcengine-lipsync" || id.startsWith("volcengine")) {
    return LIPSYNC_PROVIDERS.volcengine;
  }
  if (provider === "sync" || id === "sync-lipsync") {
    return LIPSYNC_PROVIDERS.sync;
  }
  if (provider === "latentsync" || id === "latent-sync") {
    return LIPSYNC_PROVIDERS.latentsync;
  }
  if (provider === "creatify" || id === "creatify-lipsync") {
    return LIPSYNC_PROVIDERS.creatify;
  }
  if (provider === "veed" || id === "veed-lipsync") {
    return LIPSYNC_PROVIDERS.veed;
  }
  return LIPSYNC_PROVIDERS.muapi;
}

export function groupLipSyncModelsByProvider(models = []) {
  const groups = [];
  const byProvider = new Map();
  for (const model of models) {
    const provider = resolveLipSyncProvider(model);
    let group = byProvider.get(provider.id);
    if (!group) {
      group = { ...provider, models: [] };
      byProvider.set(provider.id, group);
      groups.push(group);
    }
    group.models.push(model);
  }
  return groups;
}

export function getLipSyncEnumOptions(schema) {
  if (!Array.isArray(schema?.enum)) return [];
  return schema.enum.map((opt) =>
    opt !== null && typeof opt === "object"
      ? { value: opt.value, label: opt.label ?? String(opt.value) }
      : { value: opt, label: String(opt) },
  );
}

export function getLipSyncNumericSpec(schema) {
  const isNumeric = NUMERIC_TYPES.has(schema?.type);
  if (!isNumeric) {
    return {
      isNumeric: false,
      isInteger: false,
      min: undefined,
      max: undefined,
      hasRange: false,
      step: 1,
    };
  }
  const min = schema.minValue ?? schema.minimum;
  const max = schema.maxValue ?? schema.maximum;
  const hasRange = min !== undefined && max !== undefined;
  const isInteger = schema.type === "int" || schema.type === "integer";
  const step = schema.step ?? (isInteger ? 1 : 0.5);
  return { isNumeric: true, isInteger, min, max, hasRange, step };
}

function isValidEnumOption(schema, value) {
  if (value === undefined || value === null || value === "") return false;
  return getLipSyncEnumOptions(schema).some((opt) => String(opt.value) === String(value));
}

export function getLipSyncRequiredFields(model) {
  if (!model) return [];
  if (Array.isArray(model.required)) return model.required;
  return model.category === "video"
    ? ["audio_url", "video_url"]
    : ["audio_url", "image_url"];
}

export function sanitizeLipSyncParams(
  model,
  prevParams = {},
  { preservePrompt = true } = {},
) {
  const inputs = model?.inputs || {};
  const next = {};

  if (model?.hasPrompt) {
    if (preservePrompt && typeof prevParams.prompt === "string" && prevParams.prompt.trim() !== "") {
      next.prompt = prevParams.prompt;
    } else if (typeof inputs.prompt?.default === "string") {
      next.prompt = inputs.prompt.default;
    } else {
      next.prompt = "";
    }
  }

  for (const [key, schema] of Object.entries(inputs)) {
    if (["prompt", "image_url", "video_url", "audio_url"].includes(key)) continue;
    const raw = prevParams[key];

    if (schema.type === "boolean") {
      next[key] =
        typeof raw === "boolean" ? raw : Boolean(schema.default ?? false);
      continue;
    }

    if (schema.enum) {
      if (isValidEnumOption(schema, raw)) {
        const matched = getLipSyncEnumOptions(schema).find(
          (opt) => String(opt.value) === String(raw),
        );
        next[key] = matched ? matched.value : raw;
      } else {
        next[key] = schema.default ?? getLipSyncEnumOptions(schema)[0]?.value ?? "";
      }
      continue;
    }

    const { isNumeric, isInteger, min, max, hasRange } = getLipSyncNumericSpec(schema);
    if (isNumeric) {
      const parsed = raw === "" || raw === null || raw === undefined ? "" : Number(raw);
      if (parsed === "" || !Number.isFinite(parsed)) {
        next[key] = schema.default !== undefined && schema.default !== null ? schema.default : "";
      } else {
        let val = isInteger ? Math.round(parsed) : parsed;
        if (hasRange) val = Math.min(max, Math.max(min, val));
        next[key] = val;
      }
      continue;
    }

    next[key] = typeof raw === "string" ? raw : (schema.default ?? "");
  }

  if (model?.hasSeed && !Object.prototype.hasOwnProperty.call(inputs, "seed")) {
    const rawSeed = prevParams.seed;
    next.seed =
      rawSeed !== undefined && rawSeed !== null && rawSeed !== "" && Number.isFinite(Number(rawSeed))
        ? Math.round(Number(rawSeed))
        : -1;
  }

  return next;
}

export function validateLipSyncParams(
  model,
  { audioUrl, imageUrl, videoUrl, params = {} } = {},
  errors = {},
) {
  if (!model) return errors.generationFailed || "Lip sync generation failed";
  const required = new Set(getLipSyncRequiredFields(model));

  if ((required.has("audio_url") || !required.size) && !audioUrl) {
    return errors.needAudio || "Please upload an audio file first.";
  }
  if (model.category === "video" && required.has("video_url") && !videoUrl) {
    return errors.needVideo || "Please upload a source video first.";
  }
  if (model.category !== "video" && required.has("image_url") && !imageUrl) {
    return errors.needImage || "Please upload a portrait image first.";
  }
  if (required.has("prompt") && !String(params.prompt || "").trim()) {
    return errors.needPrompt || "Please enter a prompt for this model.";
  }

  const inputs = model.inputs || {};
  for (const [key, schema] of Object.entries(inputs)) {
    const { isNumeric, min, max, hasRange } = getLipSyncNumericSpec(schema);
    if (!isNumeric) continue;
    const raw = params[key];
    if (raw === "" || raw === undefined || raw === null) continue;
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      return `${schema.title || key} must be a valid number.`;
    }
    if (hasRange && (num < min || num > max)) {
      return `${schema.title || key} must be between ${min} and ${max}.`;
    }
  }

  return null;
}

export function buildLipSyncPayload(modelInfo, params = {}) {
  const payload = {};
  if (params.audio_url) payload.audio_url = params.audio_url;
  if (modelInfo?.category === "video") {
    if (params.video_url) payload.video_url = params.video_url;
  } else {
    if (params.image_url) payload.image_url = params.image_url;
  }

  if (modelInfo?.hasPrompt) {
    const promptVal = typeof params.prompt === "string" ? params.prompt : "";
    if (promptVal.trim() !== "" || getLipSyncRequiredFields(modelInfo).includes("prompt")) {
      payload.prompt = promptVal;
    } else if (params.prompt !== undefined) {
      payload.prompt = "";
    }
  }

  const inputs = modelInfo?.inputs || {};
  for (const [key, schema] of Object.entries(inputs)) {
    if (["prompt", "image_url", "video_url", "audio_url"].includes(key)) continue;
    const raw = params[key];
    if (raw === undefined || raw === null || raw === "") continue;

    if (schema.type === "boolean") {
      payload[key] = Boolean(raw);
      continue;
    }

    const { isNumeric, isInteger } = getLipSyncNumericSpec(schema);
    if (isNumeric) {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) continue;
      if (key === "seed" && parsed === -1 && schema.default === -1) continue;
      if (key === "seed" && parsed < 0 && (schema.minValue ?? schema.minimum ?? 0) >= 0) continue;
      payload[key] = isInteger ? Math.round(parsed) : parsed;
      continue;
    }

    payload[key] = raw;
  }

  // Fallback for legacy callers passing resolution or seed directly
  if (params.resolution && payload.resolution === undefined && inputs.resolution) {
    payload.resolution = params.resolution;
  }
  if (
    params.seed !== undefined &&
    params.seed !== -1 &&
    params.seed !== "" &&
    payload.seed === undefined &&
    (modelInfo?.hasSeed || inputs.seed)
  ) {
    const num = Number(params.seed);
    if (Number.isFinite(num)) payload.seed = Math.round(num);
  }

  return payload;
}
