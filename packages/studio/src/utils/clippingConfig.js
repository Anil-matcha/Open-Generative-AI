export const MAX_VIDEO_SIZE_MB = 100;
export const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_SIZE_MB * 1024 * 1024;
export const CLIPPING_ASPECT_RATIOS = ["9:16", "16:9", "1:1", "4:5", "4:3", "3:4"];
export const DEFAULT_NUM_HIGHLIGHTS = 3;
export const MIN_HIGHLIGHTS = 1;
export const MAX_HIGHLIGHTS = 60;

export function clampNumHighlights(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_NUM_HIGHLIGHTS;
  return Math.min(MAX_HIGHLIGHTS, Math.max(MIN_HIGHLIGHTS, Math.round(num)));
}

export function buildClippingParams({
  videoUrl,
  numHighlights = DEFAULT_NUM_HIGHLIGHTS,
  aspectRatio = "9:16",
  returnCoordinatesOnly = false,
}) {
  return {
    video_url: videoUrl,
    num_highlights: clampNumHighlights(numHighlights),
    aspect_ratio: aspectRatio || "9:16",
    return_coordinates_only: Boolean(returnCoordinatesOnly),
  };
}

export function getAspectClass(ar) {
  switch (ar) {
    case "16:9":
      return "aspect-video";
    case "1:1":
      return "aspect-square";
    case "4:5":
      return "aspect-[4/5]";
    case "4:3":
      return "aspect-[4/3]";
    case "3:4":
      return "aspect-[3/4]";
    case "9:16":
    default:
      return "aspect-[9/16]";
  }
}

export function formatSeconds(totalSeconds) {
  if (
    totalSeconds === null ||
    totalSeconds === undefined ||
    Number.isNaN(Number(totalSeconds))
  ) {
    return "0:00";
  }
  const safe = Math.max(0, Number(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}
