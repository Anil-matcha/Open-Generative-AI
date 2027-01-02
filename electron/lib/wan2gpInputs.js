// Start-frame input validation for Wan2GP runs.
// Remote runs upload the file bytes to the MCP server, so an arbitrary local
// path would let a caller exfiltrate any readable file. Only files that
// saveInput() wrote to the inputs folder are accepted.
const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');
const { localMediaPath } = require('./appUrls');

const NOT_AVAILABLE = 'Start-frame image is not available on this machine — upload it again.';
const NOT_UPLOADED = 'Start-frame image must be uploaded through the app.';

function resolveInputPath(image, inputsDir) {
    if (!image) return null;
    const filePath = localMediaPath(image)
        ?? (String(image).startsWith('file:') ? fileURLToPath(image) : String(image));
    if (!path.isAbsolute(filePath) || !fs.existsSync(filePath)) {
        throw new Error(NOT_AVAILABLE);
    }
    let realFile;
    let realDir;
    try {
        realFile = fs.realpathSync(filePath);
        realDir = fs.realpathSync(inputsDir);
    } catch {
        throw new Error(NOT_AVAILABLE);
    }
    const rel = path.relative(realDir, realFile);
    if (rel === '' || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel) || !fs.statSync(realFile).isFile()) {
        throw new Error(NOT_UPLOADED);
    }
    return realFile;
}

module.exports = { resolveInputPath };
