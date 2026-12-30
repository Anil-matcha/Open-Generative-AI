// Saves a studio's history (newest first) to localStorage.
//
// Local models return images as data URLs of a megabyte or more, so a handful
// fills the browser's quota and setItem() throws. Drop the oldest entries until
// the rest fits, and never throw: a result that was generated must still be shown.
export function saveGenerationHistory(storageKey, entries, limit) {
    for (let count = Math.min(entries.length, limit); count >= 0; count--) {
        // Not even the newest entry fits: keep what is already stored.
        if (count === 0 && entries.length > 0) break;
        try {
            localStorage.setItem(storageKey, JSON.stringify(entries.slice(0, count)));
            return count;
        } catch {
            /* over quota: retry with one entry less */
        }
    }
    console.warn(`[History] Could not save ${storageKey}: browser storage is full or unavailable.`);
    return 0;
}
