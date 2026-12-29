const NUMERIC_TYPES = new Set(["int", "integer", "float", "number"]);

export function getEnumOptions(schema) {
  if (!Array.isArray(schema?.enum)) return [];
  return schema.enum.map((opt) =>
    opt !== null && typeof opt === "object"
      ? { value: opt.value, label: opt.label ?? String(opt.value) }
      : { value: opt, label: String(opt) },
  );
}

export function getSelectedEnumLabel(schema, value, fallback = "Select option") {
  if (value === undefined || value === null || value === "") return fallback;
  const matched = getEnumOptions(schema).find(
    (opt) => String(opt.value) === String(value),
  );
  return matched ? matched.label : String(value);
}

export function isValidEnumValue(schema, value) {
  if (value === undefined || value === null || value === "") return false;
  if (schema?.typing) return typeof value === "string" && value.trim() !== "";
  return getEnumOptions(schema).some((opt) => String(opt.value) === String(value));
}

export function getNumericSpec(schema) {
  const isNumeric = NUMERIC_TYPES.has(schema?.type);
  if (!isNumeric) {
    return { isNumeric: false, isInteger: false, min: undefined, max: undefined, hasRange: false, step: 1 };
  }
  const min = schema.minValue ?? schema.minimum;
  const max = schema.maxValue ?? schema.maximum;
  const hasRange = min !== undefined && max !== undefined;
  const hasDecimalStep = Number.isFinite(schema.step) && !Number.isInteger(schema.step);
  const hasDecimalDefault = Number.isFinite(schema.default) && !Number.isInteger(schema.default);
  const hasDecimalBounds =
    (Number.isFinite(min) && !Number.isInteger(min)) ||
    (Number.isFinite(max) && !Number.isInteger(max));
  const isInteger =
    (schema.type === "integer" || schema.type === "int") &&
    !hasDecimalStep &&
    !hasDecimalDefault &&
    !hasDecimalBounds;
  const step =
    schema.step ??
    (isInteger ? 1 : hasRange && max - min <= 2 ? 0.05 : 0.1);

  return { isNumeric: true, isInteger, min, max, hasRange, step };
}

export function createEmptyAudioItem(itemSchema) {
  if (itemSchema?.type !== "object") return "";
  const item = {};
  for (const [propKey, propSchema] of Object.entries(itemSchema.properties || {})) {
    if (propSchema.default !== undefined && propSchema.default !== null) {
      item[propKey] = propSchema.default;
    } else if (propSchema.type === "boolean") {
      item[propKey] = false;
    } else {
      item[propKey] = "";
    }
  }
  return item;
}

function getSchemaDefaultValue(schema) {
  if (schema?.default !== undefined && schema?.default !== null) {
    return schema.default;
  }
  if (schema?.type === "array") return [];
  return "";
}

function isBlankValue(schema, value) {
  if (schema?.type === "boolean") return typeof value !== "boolean";
  if (schema?.type === "array") return !Array.isArray(value) || value.length === 0;
  if (NUMERIC_TYPES.has(schema?.type)) {
    return value === undefined || value === null || value === "" || Number.isNaN(Number(value));
  }
  return value === undefined || value === null || String(value).trim() === "";
}

function sanitizeArrayItem(itemSchema, rawItem) {
  if (itemSchema?.type !== "object") {
    return typeof rawItem === "string" ? rawItem : "";
  }
  const source = rawItem && typeof rawItem === "object" && !Array.isArray(rawItem) ? rawItem : {};
  const cleaned = {};
  for (const [propKey, propSchema] of Object.entries(itemSchema.properties || {})) {
    const rawVal = source[propKey];
    if (propSchema.type === "boolean") {
      cleaned[propKey] = typeof rawVal === "boolean" ? rawVal : Boolean(propSchema.default ?? false);
    } else if (propSchema.enum) {
      cleaned[propKey] = isValidEnumValue(propSchema, rawVal)
        ? rawVal
        : (propSchema.default ?? "");
    } else if (NUMERIC_TYPES.has(propSchema.type)) {
      const { isInteger, min, max, hasRange } = getNumericSpec(propSchema);
      const parsed = rawVal === "" || rawVal === null || rawVal === undefined ? "" : Number(rawVal);
      if (parsed === "" || !Number.isFinite(parsed)) {
        cleaned[propKey] = propSchema.default ?? "";
      } else {
        let num = isInteger ? Math.round(parsed) : parsed;
        if (hasRange) num = Math.min(max, Math.max(min, num));
        cleaned[propKey] = num;
      }
    } else {
      cleaned[propKey] = rawVal !== undefined && rawVal !== null ? String(rawVal) : (propSchema.default ?? "");
    }
  }
  return cleaned;
}

export function sanitizeParamsForModel(
  model,
  prevParams = {},
  { preserveShared = true, isSameModel = false, prevInputs = null } = {},
) {
  const inputs = model?.inputs || {};
  const next = {};

  for (const [key, schema] of Object.entries(inputs)) {
    const prevVal = prevParams?.[key];
    const prevSchema = prevInputs?.[key];

    if (!preserveShared || prevVal === undefined) {
      next[key] = getSchemaDefaultValue(schema);
      continue;
    }

    if (!isSameModel) {
      // Switching to a different model only carries over shared text or compatible uploaded media.
      const isSharedText =
        (key === "prompt" || key === "lyrics") &&
        schema.type === "string" &&
        !schema.enum &&
        !schema.field;
      const isCompatibleMedia =
        Boolean(schema.field) &&
        prevSchema?.field === schema.field &&
        prevSchema?.type === schema.type;

      if (isSharedText && typeof prevVal === "string" && prevVal.trim() !== "") {
        next[key] = prevVal;
      } else if (isCompatibleMedia) {
        if (schema.type === "array" && Array.isArray(prevVal)) {
          const filtered = prevVal.filter((item) => typeof item === "string" && item.trim() !== "");
          next[key] = schema.maxItems ? filtered.slice(0, schema.maxItems) : filtered;
        } else if (schema.type === "string" && typeof prevVal === "string" && prevVal.trim() !== "") {
          next[key] = prevVal;
        } else {
          next[key] = getSchemaDefaultValue(schema);
        }
      } else {
        next[key] = getSchemaDefaultValue(schema);
      }
      continue;
    }

    // Restoring or validating params for the same model.
    if (schema.type === "boolean") {
      next[key] = typeof prevVal === "boolean" ? prevVal : Boolean(schema.default ?? false);
    } else if (schema.type === "array") {
      if (!Array.isArray(prevVal)) {
        next[key] = [];
      } else {
        const mapped = prevVal.map((item) => sanitizeArrayItem(schema.items, item));
        const limited = schema.maxItems ? mapped.slice(0, schema.maxItems) : mapped;
        next[key] = schema.items?.type === "object"
          ? limited
          : limited.filter((item) => typeof item === "string" && item.trim() !== "");
      }
    } else if (schema.enum) {
      if (prevVal === "" || prevVal === null) {
        next[key] = "";
      } else if (isValidEnumValue(schema, prevVal)) {
        const matched = getEnumOptions(schema).find(
          (opt) => String(opt.value) === String(prevVal),
        );
        next[key] = matched ? matched.value : prevVal;
      } else {
        next[key] = getSchemaDefaultValue(schema);
      }
    } else if (NUMERIC_TYPES.has(schema.type)) {
      if (prevVal === "" || prevVal === null) {
        next[key] = "";
      } else {
        const parsed = Number(prevVal);
        if (!Number.isFinite(parsed)) {
          next[key] = getSchemaDefaultValue(schema);
        } else {
          const { isInteger, min, max, hasRange } = getNumericSpec(schema);
          let num = isInteger ? Math.round(parsed) : parsed;
          if (hasRange) num = Math.min(max, Math.max(min, num));
          next[key] = num;
        }
      }
    } else {
      next[key] = typeof prevVal === "string" ? prevVal : getSchemaDefaultValue(schema);
    }
  }

  return next;
}

export function validateAudioParams(model, params = {}, messages = {}) {
  if (!model) return null;
  const requiredFields = Array.isArray(model.required) ? model.required : [];
  const requiredTemplate = messages.requiredFieldError || "Please complete the required field: {field}";
  const itemTemplate =
    messages.requiredArrayItemError || "Please complete {itemField} in {field} #{index}";

  for (const field of requiredFields) {
    const schema = model.inputs?.[field] || {};
    const label = schema.title || field;
    const value = params?.[field];

    if (isBlankValue(schema, value)) {
      return requiredTemplate.replace("{field}", label);
    }

    if (schema.type === "array" && schema.items?.type === "object") {
      const itemRequired = Array.isArray(schema.items.required) ? schema.items.required : [];
      for (let idx = 0; idx < value.length; idx += 1) {
        const entry = value[idx];
        for (const reqProp of itemRequired) {
          const propSchema = schema.items.properties?.[reqProp] || {};
          if (isBlankValue(propSchema, entry?.[reqProp])) {
            return itemTemplate
              .replace("{itemField}", propSchema.title || reqProp)
              .replace("{field}", label)
              .replace("{index}", String(idx + 1));
          }
        }
      }
    }
  }

  return null;
}

export function buildAudioPayload(model, params = {}) {
  if (!model) return {};
  const payload = {};
  const inputs = model.inputs || {};

  for (const [key, schema] of Object.entries(inputs)) {
    const raw = params?.[key];
    if (raw === undefined || raw === null) continue;

    if (schema.type === "boolean") {
      if (typeof raw === "boolean") payload[key] = raw;
      continue;
    }

    if (schema.type === "array") {
      if (!Array.isArray(raw) || raw.length === 0) continue;
      if (schema.items?.type === "object") {
        const items = raw
          .map((item) => {
            if (!item || typeof item !== "object" || Array.isArray(item)) return null;
            const cleanedItem = {};
            for (const [propKey, propSchema] of Object.entries(schema.items.properties || {})) {
              const propVal = item[propKey];
              if (propVal === undefined || propVal === null) continue;
              if (propSchema.type === "boolean") {
                cleanedItem[propKey] = Boolean(propVal);
              } else if (NUMERIC_TYPES.has(propSchema.type)) {
                if (propVal === "") continue;
                const parsed = Number(propVal);
                if (Number.isFinite(parsed)) cleanedItem[propKey] = parsed;
              } else if (String(propVal).trim() !== "") {
                cleanedItem[propKey] = propVal;
              }
            }
            return Object.keys(cleanedItem).length > 0 ? cleanedItem : null;
          })
          .filter(Boolean);
        if (items.length > 0) {
          payload[key] = schema.maxItems ? items.slice(0, schema.maxItems) : items;
        }
      } else {
        const items = raw
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean);
        if (items.length > 0) {
          payload[key] = schema.maxItems ? items.slice(0, schema.maxItems) : items;
        }
      }
      continue;
    }

    if (NUMERIC_TYPES.has(schema.type)) {
      if (raw === "") continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) continue;
      const { isInteger } = getNumericSpec(schema);
      payload[key] = isInteger ? Math.round(parsed) : parsed;
      continue;
    }

    if (schema.enum) {
      if (raw === "") continue;
      const matched = getEnumOptions(schema).find(
        (opt) => String(opt.value) === String(raw),
      );
      if (matched) {
        payload[key] = matched.value;
      } else if (schema.typing && String(raw).trim() !== "") {
        payload[key] = String(raw).trim();
      }
      continue;
    }

    if (typeof raw === "string") {
      if (raw.trim() !== "") payload[key] = raw;
    } else {
      payload[key] = raw;
    }
  }

  return payload;
}

export const AUDIO_PROVIDERS = {
  suno: {
    id: "suno",
    name: "Suno",
    logo: "https://cdn.muapi.ai/models/suno.png",
    invert: false,
    text: "SU",
    bg: "bg-orange-500/10 text-orange-400 border-orange-500/25",
  },
  minimax: {
    id: "minimax",
    name: "MiniMax",
    logo: "https://cdn.muapi.ai/models/minimax.png",
    invert: false,
    text: "MX",
    bg: "bg-pink-500/10 text-pink-400 border-pink-500/25",
  },
  google: {
    id: "google",
    name: "Google",
    logo: "https://cdn.muapi.ai/models/gemini.png",
    invert: false,
    text: "G",
    bg: "bg-blue-500/10 text-blue-400 border-blue-500/25",
  },
  elevenlabs: {
    id: "elevenlabs",
    name: "ElevenLabs",
    logo: "https://cdn.muapi.ai/models/elevenlabs-v1.png",
    invert: true,
    text: "XI",
    bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  },
  fishaudio: {
    id: "fishaudio",
    name: "Fish Audio",
    logo: null,
    invert: false,
    text: "FA",
    bg: "bg-sky-500/10 text-sky-400 border-sky-500/25",
  },
  mmaudio: {
    id: "mmaudio",
    name: "MMAudio",
    logo: null,
    invert: false,
    text: "MA",
    bg: "bg-violet-500/10 text-violet-400 border-violet-500/25",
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

export function resolveAudioProvider(model) {
  const id = String(model?.id || "").toLowerCase();
  const provider = String(model?.provider || "").toLowerCase();
  const family = String(model?.family || "").toLowerCase();

  if (id.startsWith("suno") || provider === "suno" || family === "suno") {
    return AUDIO_PROVIDERS.suno;
  }
  if (id.startsWith("minimax") || provider === "minimax" || family.startsWith("minimax")) {
    return AUDIO_PROVIDERS.minimax;
  }
  if (
    provider === "google" ||
    id.startsWith("gemini") ||
    id.startsWith("lyria") ||
    family === "gemini-tts" ||
    family === "lyria"
  ) {
    return AUDIO_PROVIDERS.google;
  }
  if (provider === "elevenlabs" || id.startsWith("elevenlabs")) {
    return AUDIO_PROVIDERS.elevenlabs;
  }
  if (id.startsWith("fish")) {
    return AUDIO_PROVIDERS.fishaudio;
  }
  if (id.startsWith("mmaudio") || family === "mmaudio") {
    return AUDIO_PROVIDERS.mmaudio;
  }
  return AUDIO_PROVIDERS.muapi;
}

export function groupAudioModelsByProvider(models = []) {
  const groups = [];
  const byProvider = new Map();
  for (const model of models) {
    const provider = resolveAudioProvider(model);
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
