const { app, BrowserWindow, shell, dialog, ipcMain, protocol, net } = require('electron');
const path = require('path');
const { hardenWindow, restrictIpcToApp } = require('./lib/windowSecurity');
const { APP_ORIGIN, APP_SCHEME } = require('./lib/appUrls');
const { createAppHandler, registerAppScheme } = require('./lib/appProtocol');
const { migrateFileStorage } = require('./lib/storageMigration');
const { resolveLocalAiPaths } = require('./lib/localInferencePaths');
const { register: registerLocalInference } = require('./lib/localInference');
const { register: registerWan2gp } = require('./lib/wan2gpProvider');

process.on('uncaughtException', (err) => {
    console.error('Uncaught exception:', err);
    try {
        dialog.showErrorBox('Open Generative AI — Unexpected Error', err && err.stack ? err.stack : String(err));
    } catch (_) {
        // dialog unavailable this early; the console log above is the fallback
    }
});

// Ubuntu 24.04+ sets kernel.apparmor_restrict_unprivileged_userns=1 which
// blocks Chromium's user namespace sandbox. The .deb package ships an AppArmor
// profile that grants the permission cleanly. When running the AppImage on an
// affected system, run once: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
// or pass --no-sandbox on the command line.
if (process.platform === 'linux') {
    app.commandLine.appendSwitch('disable-dev-shm-usage');
}

let mainWindow;

// The built interface, served to the window as app://studio.
const APP_DIR = path.join(__dirname, '../dist');

registerAppScheme(protocol);

function createWindow() {
    const isMac = process.platform === 'darwin';

    mainWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1024,
        minHeight: 640,
        webPreferences: {
            webSecurity: true,
            contextIsolation: true,
            nodeIntegration: false,
            preload: path.join(__dirname, 'preload.js'),
        },
        ...(isMac ? { titleBarStyle: 'hiddenInset' } : {}),
        backgroundColor: '#0d0d0d',
        show: false,
        title: 'Open Generative AI',
    });

    mainWindow.loadURL(`${APP_ORIGIN}/`).catch((err) => {
        console.error('Failed to load index.html:', err);
        mainWindow.show();
    });

    mainWindow.webContents.on('did-fail-load', (event, code, desc) => {
        console.error('did-fail-load:', code, desc);
    });

    // Keep the window on the app bundle and only hand http(s)/mailto links to
    // the OS (see lib/windowSecurity.js).
    hardenWindow(mainWindow, { shell });

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

app.whenReady().then(async () => {
    // Must run before the handlers below are registered.
    restrictIpcToApp(ipcMain);

    const userDataDir = app.getPath('userData');
    const dataDir = resolveLocalAiPaths({ userDataPath: userDataDir }).dataDir;
    protocol.handle(APP_SCHEME, createAppHandler({
        distDir: APP_DIR,
        mediaDirs: [path.join(dataDir, 'wan2gp')],
        fetchImpl: (url, init) => net.fetch(url, init),
    }));

    try {
        registerLocalInference();
        registerWan2gp();
    } catch (err) {
        console.error('Failed to register local-ai/wan2gp handlers:', err);
        dialog.showErrorBox(
            'Local AI features unavailable',
            `Open Generative AI started, but local model support failed to initialize:\n\n${err.message}`
        );
    }

    try {
        await migrateFileStorage({ BrowserWindow, userDataDir, blankPage: path.join(APP_DIR, 'blank.html') });
    } catch (err) {
        console.error('Could not copy saved settings from the previous version:', err);
    }
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
