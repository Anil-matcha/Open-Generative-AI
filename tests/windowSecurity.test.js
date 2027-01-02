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

const APP_DIR = path.resolve(__dirname, 'fixtures', 'app-dist');
const INDEX_URL = pathToFileURL(path.join(APP_DIR, 'index.html')).href;

test('only file URLs inside the app bundle count as the app', () => {
    assert.equal(isAppUrl(INDEX_URL, APP_DIR), true);
    assert.equal(isAppUrl(`${INDEX_URL}#/studio/video`, APP_DIR), true);
    assert.equal(isAppUrl('https://evil.example/', APP_DIR), false);
    assert.equal(isAppUrl(pathToFileURL(path.join(APP_DIR, '..', 'other.html')).href, APP_DIR), false);
    assert.equal(isAppUrl(pathToFileURL(`${APP_DIR}-evil/index.html`).href, APP_DIR), false);
    assert.equal(isAppUrl(undefined, APP_DIR), false);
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
    hardenWindow(win, { appDir: APP_DIR, shell });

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
    hardenWindow(win, { appDir: APP_DIR, shell });

    assert.deepEqual(win.webContents.openHandler({ url: 'smb://host/x.exe' }), { action: 'deny' });
    assert.deepEqual(win.webContents.openHandler({ url: 'https://muapi.ai' }), { action: 'deny' });
    assert.deepEqual(shell.calls, [['open', 'https://muapi.ai/']]);
});

test('IPC handlers registered after restrictIpcToApp reject untrusted senders', async () => {
    const handlers = new Map();
    const ipcMain = { handle: (channel, fn) => handlers.set(channel, fn) };
    restrictIpcToApp(ipcMain, APP_DIR);
    restrictIpcToApp(ipcMain, APP_DIR); // idempotent
    ipcMain.handle('wan2gp:set-config', (_event, cfg) => ({ ok: true, cfg }));

    const handler = handlers.get('wan2gp:set-config');
    assert.deepEqual(
        await handler({ senderFrame: { url: INDEX_URL } }, { dir: '/x' }),
        { ok: true, cfg: { dir: '/x' } }
    );
    assert.throws(() => handler({ senderFrame: { url: 'https://evil.example/' } }, {}), /untrusted/);
    assert.throws(() => handler({ senderFrame: null }, {}), /untrusted/);
});
