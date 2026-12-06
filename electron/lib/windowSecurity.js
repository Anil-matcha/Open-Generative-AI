// Window and IPC hardening for the main BrowserWindow.
//
// The preload bridge (window.localAI) can change the Wan2GP python path and
// then start it, download binaries, and delete models. That is only safe while
// the page using it is our own bundle in dist/. Before this module:
//   - the window could be navigated to any remote page (a plain link in agent
//     chat output, a generated description, …) and that page kept the bridge;
//   - window.open/target=_blank passed *any* URL scheme to shell.openExternal,
//     which hands file:, smb:, ms-*: and other handlers to the OS.
// No electron import here so the policy can be unit-tested with plain node.

const path = require('path');
const { fileURLToPath } = require('url');

const EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);

function parseUrl(raw) {
    try { return new URL(String(raw)); } catch { return null; }
}

// True when `rawUrl` is a file inside `appDir` (the packaged dist/ folder).
function isAppUrl(rawUrl, appDir) {
    const url = parseUrl(rawUrl);
    if (!url || url.protocol !== 'file:') return false;
    let filePath;
    try { filePath = fileURLToPath(url); } catch { return false; }
    const root = path.resolve(appDir);
    const resolved = path.resolve(filePath);
    return resolved === root || resolved.startsWith(root + path.sep);
}

// How to handle a URL the page asked to open in a new window.
//   { action: 'external', url }   → open in the default browser / mail client
//   { action: 'reveal', filePath } → local output file: show it in the folder
//   { action: 'ignore' }          → anything else (other schemes, junk)
function classifyExternalUrl(rawUrl) {
    const url = parseUrl(rawUrl);
    if (!url) return { action: 'ignore' };
    if (EXTERNAL_PROTOCOLS.has(url.protocol)) return { action: 'external', url: url.href };
    if (url.protocol === 'file:') {
        // Generated media from local engines are file:// URLs. Opening them
        // with openExternal would also run executables, so only reveal them.
        try { return { action: 'reveal', filePath: fileURLToPath(url) }; } catch { return { action: 'ignore' }; }
    }
    return { action: 'ignore' };
}

function openSafely(shell, rawUrl) {
    const decision = classifyExternalUrl(rawUrl);
    if (decision.action === 'external') shell.openExternal(decision.url);
    else if (decision.action === 'reveal') shell.showItemInFolder(decision.filePath);
    return decision;
}

// Lock a window to the app bundle: block navigation away from it, block
// <webview>, and route new-window requests through openSafely.
function hardenWindow(win, { appDir, shell }) {
    const contents = win.webContents;
    contents.setWindowOpenHandler(({ url }) => {
        openSafely(shell, url);
        return { action: 'deny' };
    });
    contents.on('will-navigate', (event, url) => {
        if (isAppUrl(url, appDir)) return;
        event.preventDefault();
        openSafely(shell, url);
    });
    contents.on('will-redirect', (event, url) => {
        if (!isAppUrl(url, appDir)) event.preventDefault();
    });
    contents.on('will-attach-webview', (event) => event.preventDefault());
}

// Wrap ipcMain.handle so every handler registered afterwards rejects calls
// that do not come from the app bundle's own frame.
function restrictIpcToApp(ipcMain, appDir) {
    if (ipcMain.__openGenerativeAiRestricted) return;
    const handle = ipcMain.handle.bind(ipcMain);
    ipcMain.handle = (channel, handler) => handle(channel, (event, ...args) => {
        const senderUrl = event?.senderFrame?.url;
        if (!isAppUrl(senderUrl, appDir)) {
            throw new Error(`Blocked IPC "${channel}" from untrusted page`);
        }
        return handler(event, ...args);
    });
    ipcMain.__openGenerativeAiRestricted = true;
}

module.exports = { isAppUrl, classifyExternalUrl, openSafely, hardenWindow, restrictIpcToApp };
