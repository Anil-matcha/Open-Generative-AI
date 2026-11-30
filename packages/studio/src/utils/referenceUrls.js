// Reference image list helpers for the Image Studio.
//
// Dropping files on the studio should add them to the reference images that
// are already attached, the same way the Video Studio does, instead of
// replacing the whole list.

/**
 * Adds newly uploaded reference URLs to the ones already attached.
 *
 * Order is kept, duplicates are skipped and the result never exceeds `limit`.
 * A model that takes a single reference image (limit 1) gets the new image in
 * place of the old one, so dropping a picture on it still swaps the image.
 */
export function appendReferenceUrls(current, incoming, limit) {
  const existing = Array.isArray(current) ? current : [];
  const added = (Array.isArray(incoming) ? incoming : []).filter(Boolean);
  if (limit <= 1) {
    return added.length > 0 ? [added[0]] : existing.slice(0, 1);
  }
  return [...new Set([...existing, ...added])].slice(0, limit);
}

/**
 * How many more reference images can be added before reaching `limit`.
 * A single-image model always has room for one, because it replaces.
 */
export function remainingReferenceSlots(current, limit) {
  if (limit <= 1) return 1;
  const count = Array.isArray(current) ? current.length : 0;
  return Math.max(limit - count, 0);
}
