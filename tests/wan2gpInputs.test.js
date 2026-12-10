const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const { resolveInputPath } = require('../electron/lib/wan2gpInputs');

const tmpDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

function setup() {
    const root = tmpDir('wan2gp-inputs-');
    const inputsDir = path.join(root, 'inputs');
    fs.mkdirSync(inputsDir);
    return { root, inputsDir };
}

test('resolveInputPath returns null for empty input', () => {
    const { inputsDir } = setup();
    assert.equal(resolveInputPath('', inputsDir), null);
    assert.equal(resolveInputPath(null, inputsDir), null);
    assert.equal(resolveInputPath(undefined, inputsDir), null);
});

test('resolveInputPath accepts a file inside inputsDir as path and file URL', () => {
    const { inputsDir } = setup();
    const file = path.join(inputsDir, 'frame.png');
    fs.writeFileSync(file, 'png');
    const real = fs.realpathSync(file);
    assert.equal(resolveInputPath(file, inputsDir), real);
    assert.equal(resolveInputPath(pathToFileURL(file).href, inputsDir), real);
});

test('resolveInputPath rejects a real file outside inputsDir', () => {
    const { inputsDir } = setup();
    const outside = path.join(tmpDir('wan2gp-outside-'), 'secret.txt');
    fs.writeFileSync(outside, 'secret');
    assert.throws(() => resolveInputPath(outside, inputsDir), /uploaded through the app/);
});

test('resolveInputPath rejects a .. path that escapes inputsDir', () => {
    const { root, inputsDir } = setup();
    fs.writeFileSync(path.join(root, 'secret.txt'), 'secret');
    const escaping = path.join(inputsDir, '..', 'secret.txt');
    assert.throws(() => resolveInputPath(escaping, inputsDir), /uploaded through the app/);
});

test('resolveInputPath rejects a symlink inside inputsDir pointing outside', { skip: process.platform === 'win32' }, () => {
    const { inputsDir } = setup();
    const outside = path.join(tmpDir('wan2gp-outside-'), 'secret.txt');
    fs.writeFileSync(outside, 'secret');
    const link = path.join(inputsDir, 'link.png');
    fs.symlinkSync(outside, link);
    assert.throws(() => resolveInputPath(link, inputsDir), /uploaded through the app/);
});

test('resolveInputPath rejects inputsDir itself', () => {
    const { inputsDir } = setup();
    assert.throws(() => resolveInputPath(inputsDir, inputsDir), /uploaded through the app/);
});

test('resolveInputPath rejects a non-existent path', () => {
    const { inputsDir } = setup();
    assert.throws(() => resolveInputPath(path.join(inputsDir, 'missing.png'), inputsDir), /not available/);
});

test('wan2gp:generate does not read a start frame outside the inputs folder', async () => {
    const Module = require('module');
    const origLoad = Module._load;
    const origReadFileSync = fs.readFileSync;
    const providerPath = require.resolve('../electron/lib/wan2gpProvider');

    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'wan2gp-userdata-'));
    fs.mkdirSync(path.join(userData, 'local-ai'), { recursive: true });
    fs.writeFileSync(path.join(userData, 'local-ai', 'wan2gp.json'), JSON.stringify({ url: 'http://127.0.0.1:9' }));

    const handlers = {};
    const stub = {
        ipcMain: { handle: (name, fn) => { handlers[name] = fn; } },
        app: { getPath: () => userData, on() {} },
        BrowserWindow: { getAllWindows: () => [] },
        dialog: {},
    };
    Module._load = function (request, ...rest) {
        return request === 'electron' ? stub : origLoad.call(this, request, ...rest);
    };

    try {
        delete require.cache[providerPath];
        const provider = require('../electron/lib/wan2gpProvider');
        provider.register();

        const secretPath = path.join(userData, 'secret.txt');
        fs.writeFileSync(secretPath, 'secret');

        const readsOfSecret = [];
        fs.readFileSync = function (file, ...rest) {
            if (typeof file === 'string' && path.resolve(file) === secretPath) readsOfSecret.push(file);
            return origReadFileSync.call(this, file, ...rest);
        };

        await assert.rejects(
            handlers['wan2gp:generate']({}, { model: provider.WAN2GP_CATALOG[0].id, image: secretPath, prompt: 'x' }),
            /Start-frame image/,
        );
        assert.deepEqual(readsOfSecret, []);
    } finally {
        fs.readFileSync = origReadFileSync;
        Module._load = origLoad;
        delete require.cache[providerPath];
    }
});
