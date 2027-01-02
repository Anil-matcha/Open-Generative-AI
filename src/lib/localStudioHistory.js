// History of the desktop app's local studios (newest first).
import { saveGenerationHistory } from './generationHistory.js';
import { LOCAL_MODEL_CATALOG } from './localModels.js';

const HISTORY_KEY = 'local_studio_history';
const HISTORY_LIMIT = 50;
// Histories written by earlier versions, which mixed local and cloud results.
const OLD_HISTORY_KEYS = ['muapi_history', 'video_history'];

function readList(key) {
    try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : []; }
    catch { return []; }
}

export function loadHistory() {
    if (localStorage.getItem(HISTORY_KEY) !== null) return readList(HISTORY_KEY);
    const localIds = new Set(LOCAL_MODEL_CATALOG.map((model) => model.id));
    return OLD_HISTORY_KEYS.flatMap(readList)
        .filter((entry) => entry?.url && localIds.has(String(entry.model).replace(/^local:/, '')))
        .map((entry) => {
            const model = String(entry.model).replace(/^local:/, '');
            return { ...entry, model, kind: LOCAL_MODEL_CATALOG.find((m) => m.id === model).type === 'video' ? 'video' : 'image' };
        });
}

// Adds a result and returns the list to show. Local images are data URLs of a
// megabyte or more, so the oldest ones are dropped from storage once it is full.
export function addToLocalHistory(entry) {
    const entries = [entry, ...loadHistory()].slice(0, HISTORY_LIMIT);
    saveGenerationHistory(HISTORY_KEY, entries, HISTORY_LIMIT);
    return entries;
}
