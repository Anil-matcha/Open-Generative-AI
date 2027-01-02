import { scopedPersistKey } from "../persistKey.js";

export const UPLOADED_MEDIA_UPDATED_EVENT = "hg-uploaded-media-updated";
export const MAX_UPLOADED_MEDIA_PER_TYPE = 50;

const LEGACY_UPLOADED_MEDIA_KEY = "hg_uploaded_media_library_v1";

export function normalizeMediaKind(kind) {
  const k = String(kind || "").toLowerCase();
  if (k === "image" || k === "images") return "images";
  if (k === "video" || k === "videos") return "videos";
  if (k === "audio" || k === "audios") return "audio";
  return null;
}

export function getUploadedMediaStorageKey(apiKey) {
  return scopedPersistKey(LEGACY_UPLOADED_MEDIA_KEY, apiKey);
}

export function normalizeUploadedMediaList(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of items) {
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    if (!url || seen.has(url)) continue;
    seen.add(url);
    clean.push({
      url,
      name: typeof item?.name === "string" ? item.name.trim() : "",
      timestamp:
        typeof item?.timestamp === "number" && Number.isFinite(item.timestamp)
          ? item.timestamp
          : Date.now(),
    });
    if (clean.length >= MAX_UPLOADED_MEDIA_PER_TYPE) break;
  }
  return clean;
}

export function normalizeUploadedMediaStore(raw) {
  return {
    images: normalizeUploadedMediaList(raw?.images),
    videos: normalizeUploadedMediaList(raw?.videos),
    audio: normalizeUploadedMediaList(raw?.audio),
  };
}

function getStorage(storageOverride) {
  if (storageOverride) return storageOverride;
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

function notifyMediaLibraryUpdate(storageKey) {
  if (
    typeof window !== "undefined" &&
    typeof window.dispatchEvent === "function" &&
    typeof CustomEvent === "function"
  ) {
    window.dispatchEvent(
      new CustomEvent(UPLOADED_MEDIA_UPDATED_EVENT, {
        detail: { storageKey },
      }),
    );
  }
}

export function loadUploadedMediaLibrary(apiKey, storageOverride) {
  const storage = getStorage(storageOverride);
  if (!storage) return { images: [], videos: [], audio: [] };
  try {
    const raw = JSON.parse(
      storage.getItem(getUploadedMediaStorageKey(apiKey)) || "{}",
    );
    return normalizeUploadedMediaStore(raw);
  } catch {
    return { images: [], videos: [], audio: [] };
  }
}

export function saveUploadedMediaLibrary(apiKey, store, storageOverride) {
  const normalized = normalizeUploadedMediaStore(store);
  const storage = getStorage(storageOverride);
  if (!storage) return normalized;
  const storageKey = getUploadedMediaStorageKey(apiKey);
  try {
    storage.setItem(storageKey, JSON.stringify(normalized));
    notifyMediaLibraryUpdate(storageKey);
  } catch {
    /* ignore storage quota errors */
  }
  return normalized;
}

export function recordUploadedMedia(
  apiKey,
  kind,
  url,
  name = "",
  storageOverride,
) {
  const bucket = normalizeMediaKind(kind);
  const cleanUrl = typeof url === "string" ? url.trim() : "";
  if (!bucket || !cleanUrl) {
    return loadUploadedMediaLibrary(apiKey, storageOverride);
  }
  const current = loadUploadedMediaLibrary(apiKey, storageOverride);
  const entry = {
    url: cleanUrl,
    name: typeof name === "string" ? name.trim() : "",
    timestamp: Date.now(),
  };
  const nextBucket = [
    entry,
    ...current[bucket].filter((item) => item.url !== cleanUrl),
  ].slice(0, MAX_UPLOADED_MEDIA_PER_TYPE);
  return saveUploadedMediaLibrary(
    apiKey,
    { ...current, [bucket]: nextBucket },
    storageOverride,
  );
}

export function deleteUploadedMedia(apiKey, kind, url, storageOverride) {
  const bucket = normalizeMediaKind(kind);
  const cleanUrl = typeof url === "string" ? url.trim() : "";
  const current = loadUploadedMediaLibrary(apiKey, storageOverride);
  if (!bucket || !cleanUrl) return current;
  const nextBucket = current[bucket].filter((item) => item.url !== cleanUrl);
  return saveUploadedMediaLibrary(
    apiKey,
    { ...current, [bucket]: nextBucket },
    storageOverride,
  );
}
