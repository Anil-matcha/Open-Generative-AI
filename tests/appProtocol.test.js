const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { mapApiPath, isUploadTarget, createAppHandler } = require('../electron/lib/appProtocol');
const { localMediaUrl } = require('../electron/lib/appUrls');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-protocol-'));
const distDir = path.join(root, 'dist');
const mediaDir = path.join(root, 'media');
fs.mkdirSync(distDir);
fs.mkdirSync(mediaDir);
fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html>app');
fs.writeFileSync(path.join(mediaDir, 'out.mp4'), '0123456789');
fs.writeFileSync(path.join(mediaDir, 'settings.json'), '{}');
fs.writeFileSync(path.join(root, 'secret.png'), 'secret');
test.after(() => fs.rmSync(root, { recursive: true, force: true }));

const calls = [];
const handle = createAppHandler({
    distDir,
    mediaDirs: [mediaDir],
    fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return new Response(JSON.stringify({ url: 'https://bucket.s3.amazonaws.com/', fields: { key: 'k' } }), { headers: { 'content-type': 'application/json' } });
    },
});
const get = (url, headers) => handle(new Request(url, { headers }));

test('API paths map to the same upstream routes as the web server', () => {
    assert.equal(mapApiPath('/api/api/v1/account/balance'), '/api/v1/account/balance');
    assert.equal(mapApiPath('/api/v1/flux'), '/api/v1/flux');
    assert.equal(mapApiPath('/api/workflow/get-templates'), '/workflow/get-templates');
    assert.equal(mapApiPath('/api/agents/templates/agents'), '/agents/templates/agents');
    assert.equal(mapApiPath('/api/app/get_upload_file'), '/app/get_file_upload_url');
    assert.equal(mapApiPath('/api/v1/get_upload_url'), '/app/get_file_upload_url');
    assert.equal(mapApiPath('/api/other'), null);
});

test('page routes get the app and missing assets do not', async () => {
    assert.equal(await (await get('app://studio/studio/video')).text(), '<!doctype html>app');
    assert.equal((await get('app://studio/assets/nope.js')).status, 404);
    assert.equal((await get('app://studio/%2e%2e%2fsecret.png')).status, 404);
});

test('API requests forward the key and nothing from the page session', async () => {
    calls.length = 0;
    await get('app://studio/api/api/v1/account/balance?x=1', { 'x-api-key': 'test-key', cookie: 'muapi_key=other' });
    assert.equal(calls[0].url, 'https://api.muapi.ai/api/v1/account/balance?x=1');
    assert.equal(calls[0].init.headers.get('x-api-key'), 'test-key');
    assert.equal(calls[0].init.headers.get('cookie'), null);
});

test('browser uploads are routed back through the app', async () => {
    const data = await (await get('app://studio/api/app/get_file_upload_url?filename=a.png')).json();
    assert.equal(data.url, '/api/upload-binary');
    assert.equal(data.fields['x-proxy-target-url'], 'https://bucket.s3.amazonaws.com/');
});

test('uploads only go to S3 over https', () => {
    assert.equal(isUploadTarget('https://bucket.s3.us-east-1.amazonaws.com/'), true);
    for (const url of ['http://bucket.s3.amazonaws.com/', 'https://evil.example/', 'https://s3.amazonaws.com.evil.example/', 'https://user@bucket.s3.amazonaws.com/', 'file:///etc/passwd', null]) {
        assert.equal(isUploadTarget(url), false, String(url));
    }
});

test('local media is limited to media files inside the output folders', async () => {
    const ok = await get(localMediaUrl(path.join(mediaDir, 'out.mp4')), { range: 'bytes=2-4' });
    assert.equal(ok.status, 206);
    assert.equal(await ok.text(), '234');
    assert.equal((await get(localMediaUrl(path.join(root, 'secret.png')))).status, 403);
    assert.equal((await get(localMediaUrl(path.join(mediaDir, '..', 'secret.png')))).status, 403);
    assert.equal((await get(localMediaUrl(path.join(mediaDir, 'settings.json')))).status, 403);
});
