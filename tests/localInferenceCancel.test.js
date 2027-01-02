const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');

const { LOCAL_MODEL_CATALOG } = require('../electron/lib/modelCatalog');

// Registers the real IPC handlers against a stubbed electron module and a fake
// sd-cli that announces its start through a file and then keeps running.
function setup(t, script) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oga-cancel-'));
    const cli = path.join(dir, 'fake-sd-cli');
    fs.writeFileSync(cli, `#!/bin/sh\necho started >> "${dir}/starts"\n${script}\n`, { mode: 0o755 });

    const env = { OPEN_GENERATIVE_AI_SD_CLI: cli, OPEN_GENERATIVE_AI_LOCAL_AI_DIR: dir };
    const previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
    Object.assign(process.env, env);

    const handlers = {};
    const appEvents = {};
    const electron = {
        ipcMain: { handle: (name, handler) => { handlers[name] = handler; } },
        app: { getPath: () => dir, isPackaged: false, on: (name, listener) => { appEvents[name] = listener; } },
        BrowserWindow: { getAllWindows: () => [] },
    };
    const originalLoad = Module._load;
    const modulePath = require.resolve('../electron/lib/localInference');
    delete require.cache[modulePath];
    Module._load = function load(request, ...rest) {
        return request === 'electron' ? electron : originalLoad.call(this, request, ...rest);
    };
    try {
        require(modulePath).register();
    } finally {
        Module._load = originalLoad;
    }

    t.mock.method(console, 'log', () => {});
    t.mock.method(console, 'error', () => {});
    t.after(() => {
        handlers['local-ai:cancel-generation']();
        for (const [key, value] of Object.entries(previousEnv)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
        fs.rmSync(dir, { recursive: true, force: true });
    });

    const model = LOCAL_MODEL_CATALOG.find((entry) => !entry.requiresAuxiliary);
    fs.writeFileSync(path.join(dir, 'models', model.filename), 'weights');

    return {
        generate: () => handlers['local-ai:generate'](null, { model: model.id, prompt: 'a tree' })
            .then(() => 'resolved', (err) => err.message),
        cancel: () => handlers['local-ai:cancel-generation'](),
        quit: () => appEvents['before-quit']?.(),
        waitForStarts: async (count) => {
            const deadline = Date.now() + 15000;
            for (;;) {
                const file = path.join(dir, 'starts');
                const starts = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').length : 0;
                if (starts >= count) return;
                if (Date.now() > deadline) throw new Error(`fake sd-cli started ${starts} times, expected ${count}`);
                await new Promise((resolve) => setTimeout(resolve, 20));
            }
        },
    };
}

const posixOnly = { skip: process.platform === 'win32' && 'uses a shell script as sd-cli' };

test('cancelling a local generation is not reported as an out-of-memory crash', posixOnly, async (t) => {
    const { generate, cancel, waitForStarts } = setup(t, 'exec sleep 10');
    const run = generate();
    await waitForStarts(1);
    cancel();
    assert.equal(await run, 'Generation cancelled');
});

test('quitting the app stops a running generation', posixOnly, async (t) => {
    const { generate, quit, waitForStarts } = setup(t, 'exec sleep 2');
    const run = generate();
    await waitForStarts(1);
    quit();
    assert.equal(await run, 'Generation cancelled');
});

test('a run started right after a cancel can itself be cancelled', posixOnly, async (t) => {
    const { generate, cancel, waitForStarts } = setup(t, 'exec sleep 10');
    const first = generate();
    await waitForStarts(1);
    cancel();
    const second = generate(); // the first process has not closed yet
    await first;
    await waitForStarts(2);
    cancel();
    assert.equal(await second, 'Generation cancelled');
});

test('a process killed by the system still gets the out-of-memory hint', posixOnly, async (t) => {
    const { generate } = setup(t, 'kill -9 $$');
    assert.match(await generate(), /often OOM/);
});
