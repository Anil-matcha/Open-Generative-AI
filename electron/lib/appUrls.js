// The desktop app's own address. The bundle is served from app://studio so the
// web studios can use normal paths (/studio/video), root-relative assets and
// /api/* requests, none of which work from file://. No electron import here.
const path = require('path');

const APP_SCHEME = 'app';
const APP_HOST = 'studio';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const LOCAL_MEDIA_PATH = '/__local';

function parseUrl(raw) {
    try { return new URL(String(raw)); } catch { return null; }
}

// True only for pages and files served by this app.
function isAppUrl(rawUrl) {
    const url = parseUrl(rawUrl);
    return !!url && url.protocol === `${APP_SCHEME}:` && url.host === APP_HOST;
}

// URL the page can load for a generated file on disk.
function localMediaUrl(filePath) {
    return `${APP_ORIGIN}${LOCAL_MEDIA_PATH}?path=${encodeURIComponent(filePath)}`;
}

// The file path behind a local media URL, or null if it is something else.
function localMediaPath(rawUrl) {
    const url = parseUrl(rawUrl);
    if (!url || !isAppUrl(rawUrl) || url.pathname !== LOCAL_MEDIA_PATH) return null;
    return url.searchParams.get('path');
}

// True when `filePath` is inside `rootDir` (not the directory itself).
function isInside(rootDir, filePath) {
    const rel = path.relative(path.resolve(rootDir), path.resolve(filePath));
    return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

module.exports = { APP_SCHEME, APP_HOST, APP_ORIGIN, LOCAL_MEDIA_PATH, isAppUrl, localMediaUrl, localMediaPath, isInside };
