const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { pathToFileURL } = require('node:url');
const {
    isAppUrl,
    classifyExternalUrl,
    hardenWindow,
    restrictIpcToApp,
} = require('../electron/lib/windowSecurity');
const { localMediaUrl } = require('../electron/lib/appUrls');

const INDEX_URL = 'app://studio/studio/image';

test('only pages served by this app count as the app', () => {
    assert.equal(isAppUrl(INDEX_URL), true);
    assert.equal(isAppUrl('app://studio/local/video'), true);
    for (const url of ['https://evil.example/', 'https://studio/', 'app://other/index.html', 'app://studio.evil.example/', 'file:///tmp/index.html', undefined]) {
        assert.equal(isAppUrl(url), false, String(url));
    }
});

test('only web and mail links are opened externally', () => {
    assert.deepEqual(classifyExternalUrl('https://muapi.ai/access-keys'), { action: 'external', url: 'https://muapi.ai/access-keys' });
    assert.equal(classifyExternalUrl('mailto:hi@example.com').action, 'external');
    for (const url of ['smb://host/share/x.exe', 'ms-msdt:/id', 'javascript:alert(1)', 'not a url', '']) {
        assert.equal(classifyExternalUrl(url).action, 'ignore', url);
    }
});

test('local output files are revealed, never executed', () => {
    const file = path.resolve('/tmp/out/video.mp4');
    const decision = classifyExternalUrl(pathToFileURL(file).href);
    assert.deepEqual(decision, { action: 'reveal', filePath: file });
});

test('generated media served by the app is revealed in its folder', () => {
    const file = path.resolve('/tmp/out/video.mp4');
    assert.deepEqual(classifyExternalUrl(localMediaUrl(file)), { action: 'reveal', filePath: file });
    assert.equal(classifyExternalUrl('app://studio/studio/image').action, 'ignore');
});

function fakeWindow() {
    const contents = new EventEmitter();
    contents.setWindowOpenHandler = (fn) => { contents.openHandler = fn; };
    return { webContents: contents };
}

function fakeShell() {
    const calls = [];
    return {
        calls,
        openExternal: (url) => calls.push(['open', url]),
        showItemInFolder: (file) => calls.push(['reveal', file]),
    };
}

function navEvent() {
    return { prevented: false, preventDefault() { this.prevented = true; } };
}

test('the window cannot be navigated away from the app bundle', () => {
    const win = fakeWindow();
    const shell = fakeShell();
    hardenWindow(win, { shell });

    const inside = navEvent();
    win.webContents.emit('will-navigate', inside, INDEX_URL);
    assert.equal(inside.prevented, false);

    const outside = navEvent();
    win.webContents.emit('will-navigate', outside, 'https://evil.example/');
    assert.equal(outside.prevented, true);
    assert.deepEqual(shell.calls, [['open', 'https://evil.example/']]);

    const webview = navEvent();
    win.webContents.emit('will-attach-webview', webview);
    assert.equal(webview.prevented, true);
});

test('window.open is denied and unsafe schemes never reach the OS', () => {
    const win = fakeWindow();
    const shell = fakeShell();
    hardenWindow(win, { shell });

    assert.deepEqual(win.webContents.openHandler({ url: 'smb://host/x.exe' }), { action: 'deny' });
    assert.deepEqual(win.webContents.openHandler({ url: 'https://muapi.ai' }), { action: 'deny' });
    assert.deepEqual(shell.calls, [['open', 'https://muapi.ai/']]);
});

test('IPC handlers registered after restrictIpcToApp reject untrusted senders', async () => {
    const handlers = new Map();
    const ipcMain = { handle: (channel, fn) => handlers.set(channel, fn) };
    restrictIpcToApp(ipcMain);
    restrictIpcToApp(ipcMain); // idempotent
    ipcMain.handle('wan2gp:set-config', (_event, cfg) => ({ ok: true, cfg }));

    const handler = handlers.get('wan2gp:set-config');
    assert.deepEqual(
        await handler({ senderFrame: { url: INDEX_URL } }, { dir: '/x' }),
        { ok: true, cfg: { dir: '/x' } }
    );
    assert.throws(() => handler({ senderFrame: { url: 'https://evil.example/' } }, {}), /untrusted/);
    assert.throws(() => handler({ senderFrame: null }, {}), /untrusted/);
});
