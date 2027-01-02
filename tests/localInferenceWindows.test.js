const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire, wrap } = require('node:module');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const {
    pickBinaryAssetForPlatform,
    rankWindowsAssets,
    describeExitCode,
} = require('../electron/lib/localInferenceAssets');

const WIN_ZIPS = [
    'cudart-sd-bin-win-cu12-x64.zip',
    'sd-master-c6dfa9d-bin-win-cuda12-x64.zip',
    'sd-master-c6dfa9d-bin-win-vulkan-x64.zip',
    'sd-master-c6dfa9d-bin-win-cpu-x64.zip',
];

test('windows picker defaults to the CPU build and recognises win-cpu-x64 (#356)', () => {
    assert.equal(
        pickBinaryAssetForPlatform({ platform: 'win32', arch: 'x64', zipNames: WIN_ZIPS }),
        'sd-master-c6dfa9d-bin-win-cpu-x64.zip'
    );
});

test('windows picker prefers CUDA for NVIDIA and Vulkan otherwise, never the cudart zip (#260)', () => {
    assert.deepEqual(rankWindowsAssets({ zipNames: WIN_ZIPS, gpu: 'nvidia' }), [
        'sd-master-c6dfa9d-bin-win-cuda12-x64.zip',
        'sd-master-c6dfa9d-bin-win-vulkan-x64.zip',
        'sd-master-c6dfa9d-bin-win-cpu-x64.zip',
    ]);
    assert.equal(
        rankWindowsAssets({ zipNames: WIN_ZIPS, gpu: 'other' })[0],
        'sd-master-c6dfa9d-bin-win-vulkan-x64.zip'
    );
});

test('describeExitCode maps Windows loader failures to guidance', () => {
    assert.match(describeExitCode(3221225781, 'win32'), /0xC0000135/);
    assert.match(describeExitCode(3236495362, 'win32'), /0xC0E90002/);
    assert.equal(describeExitCode(1, 'win32'), '');
});

function mockEngineStatus(t, { platform = 'win32', present = true, custom = false, exitCode = 0 } = {}) {
    const temp = fs.realpathSync(os.tmpdir());
    const userDataPath = fs.realpathSync(fs.mkdtempSync(path.join(temp, 'sd-engine-status-')));
    assert.equal(path.dirname(userDataPath), temp);
    t.after(() => fs.rmSync(userDataPath, { recursive: true, force: true }));
    const dataDir = path.join(userDataPath, 'local-ai');
    const binaryDir = custom ? userDataPath : path.join(dataDir, 'bin');
    const binaryPath = path.join(binaryDir, platform === 'win32' ? 'sd-cli.exe' : 'sd-cli');
    if (present) {
        fs.mkdirSync(binaryDir, { recursive: true });
        fs.writeFileSync(binaryPath, 'engine fixture');
    }

    const env = { OPEN_GENERATIVE_AI_LOCAL_AI_DIR: dataDir };
    if (custom) env.OPEN_GENERATIVE_AI_SD_CLI = binaryPath;
    const handlers = new Map();
    const electron = {
        app: { getPath: () => userDataPath, isPackaged: false, on() {} },
        ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    };
    const probes = [];
    const execFile = (file, args, options, callback) => {
        assert.equal(file, binaryPath);
        assert.deepEqual([...args], ['--help']);
        probes.push(file);
        callback(exitCode ? { code: exitCode } : null);
    };
    const filename = require.resolve('../electron/lib/localInference');
    const load = createRequire(filename);
    const run = vm.runInNewContext(wrap(fs.readFileSync(filename, 'utf8')), { process: { platform, env } }, { filename });
    const localModule = { exports: {} };
    run(localModule.exports, (name) => {
        if (name === 'electron') return electron;
        if (name === 'child_process') return { execFile };
        if (name === './localInferencePaths') {
            const paths = load(name);
            return { ...paths, resolveLocalAiPaths: (options) => paths.resolveLocalAiPaths({ ...options, env }) };
        }
        return load(name);
    }, localModule, filename, path.dirname(filename));
    localModule.exports.register();

    return { status: handlers.get('local-ai:binary-status'), probes, binaryPath };
}

test('engine status distinguishes a present Windows engine from one that can start (#423)', async (t) => {
    const { status, probes, binaryPath } = mockEngineStatus(t, { exitCode: 0xC0000135 });
    const actual = await status();

    assert.equal(actual.exists, true);
    assert.equal(actual.ready, false);
    assert.equal(actual.path, binaryPath);
    assert.equal(probes.length, 1);
    assert.equal(fs.existsSync(binaryPath), true);
});

test('an ordinary nonzero --help exit still reports a usable Windows engine', async (t) => {
    const { status, probes } = mockEngineStatus(t, { exitCode: 1 });

    assert.equal((await status()).ready, true);
    assert.equal(probes.length, 1);
});

test('engine status skips the launch probe for missing, custom and non-Windows engines', async (t) => {
    for (const [options, ready] of [[{ present: false }, false], [{ custom: true }, true], [{ platform: 'linux' }, true]]) {
        const { status, probes } = mockEngineStatus(t, options);

        assert.equal((await status()).ready, ready);
        assert.equal(probes.length, 0);
    }
});
