// Serves app://studio: the built interface, generated local files, and the
// /api/* routes that the Next.js server provides on the web.
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { APP_SCHEME, LOCAL_MEDIA_PATH, isAppUrl, isInside } = require('./appUrls');

const MUAPI_BASE = 'https://api.muapi.ai';
const UPLOAD_PATHS = new Set(['/api/upload-binary', '/api/v1/upload-binary']);

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
    '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
    '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};

const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "connect-src 'self' data: blob: https:",
    "frame-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
].join('; ');

// Same mapping as the route handlers under app/api/ and middleware.js.
function mapApiPath(pathname) {
    const rules = [
        ['/api/api/v1', '/api/v1'],
        ['/api/v1/get_upload_url', '/app/get_file_upload_url'],
        ['/api/v1', '/api/v1'],
        ['/api/workflow', '/workflow'],
        ['/api/agents', '/agents'],
        ['/api/app', '/app'],
    ];
    for (const [from, to] of rules) {
        if (pathname === from || pathname.startsWith(`${from}/`)) {
            const mapped = to + pathname.slice(from.length);
            return mapped === '/app/get_upload_file' ? '/app/get_file_upload_url' : mapped;
        }
    }
    return null;
}

// Presigned uploads may only go to S3 over https.
function isUploadTarget(raw) {
    let url;
    try { url = new URL(String(raw)); } catch { return false; }
    return url.protocol === 'https:' && !url.port && !url.username && !url.password
        && /^([a-z0-9.-]+\.)?s3([.-][a-z0-9-]+)?\.amazonaws\.com$/.test(url.hostname);
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

async function relay(upstream) {
    const headers = new Headers();
    const type = upstream.headers.get('content-type');
    if (type) headers.set('content-type', type);
    const empty = [101, 103, 204, 205, 304].includes(upstream.status);
    return new Response(empty ? null : await upstream.arrayBuffer(), { status: upstream.status, headers });
}

async function proxyUpload(request, fetchImpl) {
    const form = await request.formData();
    const target = form.get('x-proxy-target-url');
    if (!isUploadTarget(target)) return json(400, { error: 'Invalid upload target' });
    const upload = new FormData();
    for (const [key, value] of form.entries()) {
        if (key !== 'x-proxy-target-url') upload.append(key, value);
    }
    const response = await fetchImpl(String(target), { method: 'POST', body: upload, redirect: 'manual' });
    if (response.status >= 300 && response.status < 400) return json(502, { error: 'Upload target answered with a redirect' });
    return response.ok ? new Response(null, { status: 204 }) : relay(response);
}

async function proxyApi(request, url, fetchImpl) {
    if (UPLOAD_PATHS.has(url.pathname)) return proxyUpload(request, fetchImpl);
    const mapped = mapApiPath(url.pathname);
    if (!mapped) return json(404, { error: 'Not found' });

    const headers = new Headers();
    for (const name of ['accept', 'content-type', 'x-api-key']) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
    }
    const init = { method: request.method, headers, credentials: 'omit' };
    if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer();
    const response = await fetchImpl(`${MUAPI_BASE}${mapped}${url.search}`, init);

    // Send browser uploads back through this app: S3 does not accept its origin.
    if (mapped === '/app/get_file_upload_url' && url.pathname.startsWith('/api/app') && response.ok) {
        const data = await response.json();
        if (data?.url) {
            data.fields = { ...data.fields, 'x-proxy-target-url': data.url };
            data.url = '/api/upload-binary';
        }
        return json(response.status, data);
    }
    return relay(response);
}

// Streams a file, honouring Range so videos can be seeked.
function serveFile(filePath, request) {
    let stat;
    try { stat = fs.statSync(filePath); } catch { return json(404, { error: 'Not found' }); }
    if (!stat.isFile()) return json(404, { error: 'Not found' });
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' };
    if (type.startsWith('text/html')) headers['content-security-policy'] = CONTENT_SECURITY_POLICY;

    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
    let start = 0;
    let end = stat.size - 1;
    let status = 200;
    if (range && (range[1] || range[2])) {
        start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
        if (range[1] && range[2]) end = Math.min(Number(range[2]), end);
        if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${stat.size}` } });
        status = 206;
        headers['content-range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['content-length'] = String(stat.size === 0 ? 0 : end - start + 1);
    const body = stat.size === 0 ? null : Readable.toWeb(fs.createReadStream(filePath, { start, end }));
    return new Response(body, { status, headers });
}

// `mediaDirs` are the only folders local media may be read from.
function createAppHandler({ distDir, mediaDirs, fetchImpl }) {
    return async function handle(request) {
        try {
            const url = new URL(request.url);
            if (!isAppUrl(request.url)) return json(404, { error: 'Not found' });
            if (url.pathname.startsWith('/api/')) return await proxyApi(request, url, fetchImpl);

            if (url.pathname === LOCAL_MEDIA_PATH) {
                const filePath = url.searchParams.get('path') || '';
                let real;
                try { real = fs.realpathSync(filePath); } catch { return json(404, { error: 'Not found' }); }
                const isMedia = /^(image|video|audio)\//.test(MIME_TYPES[path.extname(real).toLowerCase()] || '');
                const allowed = mediaDirs.some((dir) => fs.existsSync(dir) && isInside(fs.realpathSync(dir), real));
                return isMedia && allowed ? serveFile(real, request) : json(403, { error: 'Forbidden' });
            }

            let relative;
            try { relative = decodeURIComponent(url.pathname); } catch { return json(400, { error: 'Bad request' }); }
            const asset = path.join(distDir, relative);
            if (isInside(distDir, asset) && fs.existsSync(asset) && fs.statSync(asset).isFile()) return serveFile(asset, request);
            // Anything without a file extension is a page route of the single-page app.
            if (!path.extname(relative)) return serveFile(path.join(distDir, 'index.html'), request);
            return json(404, { error: 'Not found' });
        } catch (error) {
            return json(502, { error: error?.message || 'Request failed' });
        }
    };
}

// Must run before app.whenReady().
function registerAppScheme(protocol) {
    protocol.registerSchemesAsPrivileged([{
        scheme: APP_SCHEME,
        privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
    }]);
}

module.exports = { mapApiPath, isUploadTarget, createAppHandler, registerAppScheme };
