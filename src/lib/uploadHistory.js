const STORAGE_KEY = 'muapi_uploads';
const MAX_UPLOADS = 20;

export function getUploadHistory() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
        return [];
    }
}

export function saveUpload({ id, name, uploadedUrl, thumbnail, timestamp }) {
    const history = getUploadHistory();
    history.unshift({ id, name, uploadedUrl, thumbnail, timestamp });
    // The upload itself has already succeeded, so a full localStorage must not
    // make it fail. Drop the oldest entries until the rest fits.
    for (let count = Math.min(history.length, MAX_UPLOADS); count > 0; count--) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, count)));
            return;
        } catch {
            /* over quota: retry with one entry less */
        }
    }
    console.warn('[UploadHistory] Could not save the upload: browser storage is full or unavailable.');
}

// blob: URLs from local mode stop working when the app closes.
export function isReusableUpload(url) {
    return typeof url === 'string' && !url.startsWith('blob:');
}

// The API needs a hosted image, while local engines read the file from disk.
export function isUploadUsable(url, { local }) {
    return isReusableUpload(url) && url.startsWith('file:') === Boolean(local);
}

export function removeUpload(id) {
    const history = getUploadHistory().filter(e => e.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

/**
 * Generates a square 80×80 base64 JPEG thumbnail from a File.
 * @param {File} file
 * @returns {Promise<string|null>}
 */
export async function generateThumbnail(file) {
    return new Promise((resolve) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const SIZE = 80;
            const canvas = document.createElement('canvas');
            canvas.width = SIZE;
            canvas.height = SIZE;
            const ctx = canvas.getContext('2d');
            // Center-crop to square
            const size = Math.min(img.width, img.height);
            const sx = (img.width - size) / 2;
            const sy = (img.height - size) / 2;
            ctx.drawImage(img, sx, sy, size, size, 0, 0, SIZE, SIZE);
            URL.revokeObjectURL(objectUrl);
            resolve(canvas.toDataURL('image/jpeg', 0.6));
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(null);
        };
        img.src = objectUrl;
    });
}
