// Earlier versions loaded the interface from file://. localStorage belongs to
// the origin, so copy it (API key, histories, settings) to app://studio once.
const fs = require('fs');
const path = require('path');
const { pathToFileURL, fileURLToPath } = require('url');
const { APP_ORIGIN, localMediaUrl } = require('./appUrls');

// Saved local results pointed at file:// URLs, which the new origin cannot load.
function rewriteLocalUrls(value) {
    return value.replace(/file:\/\/[^"\\\s]+\.(?:mp4|webm|mov|mkv|png|jpe?g|webp|gif)/gi, (match) => {
        try { return localMediaUrl(fileURLToPath(match)); } catch { return match; }
    });
}

async function migrateFileStorage({ BrowserWindow, userDataDir, blankPage }) {
    const marker = path.join(userDataDir, 'storage-migrated');
    if (fs.existsSync(marker)) return;
    const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false } });
    try {
        await win.loadURL(pathToFileURL(blankPage).href);
        const entries = await win.webContents.executeJavaScript('Object.entries({ ...localStorage })');
        const rewritten = entries.map(([key, value]) => [key, rewriteLocalUrls(value)]);
        await win.loadURL(`${APP_ORIGIN}/blank.html`);
        await win.webContents.executeJavaScript(
            `for (const [k, v] of ${JSON.stringify(rewritten)}) { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch {} }`
        );
        fs.writeFileSync(marker, new Date().toISOString());
    } finally {
        win.destroy();
    }
}

module.exports = { migrateFileStorage, rewriteLocalUrls };
