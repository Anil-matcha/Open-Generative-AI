import test from 'node:test';
import assert from 'node:assert/strict';
import {
    downloadImage,
    getImageDownloadFilename,
} from '../packages/studio/src/utils/downloadImage.js';

test('the file extension follows the real image type', () => {
    assert.equal(getImageDownloadFilename('muapi-1.jpg', 'image/png'), 'muapi-1.png');
    assert.equal(getImageDownloadFilename('muapi-1.jpg', 'image/webp'), 'muapi-1.webp');
    assert.equal(getImageDownloadFilename('muapi-1.png', 'image/jpeg'), 'muapi-1.jpg');
});

test('an unknown type keeps the given name', () => {
    assert.equal(getImageDownloadFilename('muapi-1.jpg', ''), 'muapi-1.jpg');
    assert.equal(getImageDownloadFilename('muapi-1.jpg', 'application/json'), 'muapi-1.jpg');
});

test('a name without an extension gets one', () => {
    assert.equal(getImageDownloadFilename('muapi-1', 'image/png'), 'muapi-1.png');
});

function installBrowserStubs(response) {
    const saved = {
        fetch: globalThis.fetch,
        window: globalThis.window,
        document: globalThis.document,
        createObjectURL: URL.createObjectURL,
        revokeObjectURL: URL.revokeObjectURL,
    };
    const calls = { opened: [], anchors: [] };

    globalThis.fetch = async () => response;
    globalThis.window = { open: (url, target) => calls.opened.push({ url, target }) };
    globalThis.document = {
        createElement: () => {
            const anchor = { click() { calls.anchors.push({ href: this.href, download: this.download }); } };
            return anchor;
        },
        body: { appendChild() {}, removeChild() {} },
    };
    URL.createObjectURL = () => 'blob:stub';
    URL.revokeObjectURL = () => {};

    const restore = () => {
        globalThis.fetch = saved.fetch;
        globalThis.window = saved.window;
        globalThis.document = saved.document;
        URL.createObjectURL = saved.createObjectURL;
        URL.revokeObjectURL = saved.revokeObjectURL;
    };
    return { calls, restore };
}

test('a PNG result is saved with a .png name', async () => {
    const { calls, restore } = installBrowserStubs({
        ok: true,
        status: 200,
        blob: async () => new Blob(['x'], { type: 'image/png' }),
    });
    try {
        await downloadImage('https://example.test/a.png', 'muapi-1.jpg');
    } finally {
        restore();
    }
    assert.deepEqual(calls.anchors, [{ href: 'blob:stub', download: 'muapi-1.png' }]);
    assert.deepEqual(calls.opened, []);
});

test('an HTTP error opens the URL instead of saving the error body', async () => {
    const { calls, restore } = installBrowserStubs({
        ok: false,
        status: 403,
        blob: async () => new Blob(['<Error>AccessDenied</Error>'], { type: 'application/xml' }),
    });
    try {
        await downloadImage('https://example.test/a.png', 'muapi-1.jpg');
    } finally {
        restore();
    }
    assert.deepEqual(calls.anchors, []);
    assert.deepEqual(calls.opened, [{ url: 'https://example.test/a.png', target: '_blank' }]);
});
