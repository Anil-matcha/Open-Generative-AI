import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldAttachApiKey, installApiKeyInterceptor } from '../lib/apiKeyScope.js';

const origin = 'https://studio.example.com';
const attach = (url, extra = {}) => shouldAttachApiKey(url, { origin, ...extra });

test('relative proxy paths get the key', () => {
    for (const url of ['/api/workflow/create', '/api/agents/by-slug/x', '/api/app/get_file_upload_url', '/api/v1/creative-agent/sessions', 'api/workflow/x']) {
        assert.equal(attach(url), true, url);
    }
});

test('absolute same-origin URLs and api.muapi.ai over https get the key', () => {
    assert.equal(attach('https://studio.example.com/api/v1/x'), true);
    assert.equal(attach('https://api.muapi.ai/api/v1/flux'), true);
});

test('third-party hosts never get the key, even when the path looks like a proxy path', () => {
    assert.equal(attach('https://evil.example/api/v1/steal'), false);
    assert.equal(attach('https://cdn.example.net/api/workflow/a.png'), false);
    assert.equal(attach('//evil.example/api/agents'), false);
    assert.equal(attach('https://api.muapi.ai.evil.example/api/v1'), false);
});

test('presigned S3 upload targets do not get the key', () => {
    assert.equal(attach('https://bucket.s3.amazonaws.com/'), false);
});

test('plain http to MuAPI is refused', () => {
    assert.equal(attach('http://api.muapi.ai/api/v1/x'), false);
});

test('a relative url under an external baseURL does not get the key', () => {
    assert.equal(attach('/api/v1/x', { baseURL: 'https://evil.example' }), false);
    assert.equal(attach('/x', { baseURL: '/api/workflow' }), true);
});

test('without a page origin (SSR) nothing is attached', () => {
    assert.equal(shouldAttachApiKey('/api/v1/x', {}), false);
});

test('installApiKeyInterceptor adds the header only where allowed', () => {
    globalThis.window = { location: { origin } };
    try {
        let interceptor;
        const fakeAxios = { interceptors: { request: { use: (fn) => { interceptor = fn; return 7; } } } };
        assert.equal(installApiKeyInterceptor(fakeAxios, 'k-123'), 7);

        const internal = interceptor({ url: '/api/workflow/create', headers: {} });
        assert.equal(internal.headers['x-api-key'], 'k-123');

        const external = interceptor({ url: 'https://evil.example/api/v1/x', headers: {} });
        assert.equal(external.headers['x-api-key'], undefined);

        // A request without a url (baseURL-only) no longer throws.
        assert.doesNotThrow(() => interceptor({ headers: {} }));
    } finally {
        delete globalThis.window;
    }
});
