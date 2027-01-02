const { ipcMain, app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { spawn, execFile } = require('child_process');
const { downloadFile } = require('./localInferenceDownload');
const {
    getBundledBinaryResourceDir,
    pickBinaryAssetForPlatform,
    rankWindowsAssets,
    describeExitCode,
    resolveRedirectUrl,
} = require('./localInferenceAssets');
const {
    formatStartupProgressMessage,
    parseGenerationProgressChunk,
    resolveGenerationSteps,
    resolveGuidanceScale,
    resolveSeed,
} = require('./localInferenceRuntime');
const {
    LOCAL_AI_DIR_ENV,
    resolveLocalAiPaths,
} = require('./localInferencePaths');

// ─── Paths ────────────────────────────────────────────────────────────────────
// Resolved lazily (from register(), after app.whenReady()) so a failure here
// never crashes the process before a window exists — see #232.
let DATA_DIR, BIN_DIR, MODELS_DIR, TMP_DIR;

function ensureLocalAiPaths() {
    if (BIN_DIR) return;
    const resolved = resolveLocalAiPaths({ userDataPath: app.getPath('userData') });
    DATA_DIR = resolved.dataDir;
    BIN_DIR = resolved.binDir;
    MODELS_DIR = resolved.modelsDir;
    TMP_DIR = resolved.tmpDir;
    // Power users can point at an existing sd-cli build (#396). Models already
    // can via OPEN_GENERATIVE_AI_LOCAL_AI_DIR.
    const customBinary = (process.env[SD_CLI_ENV] || '').trim();
    BINARY_PATH = customBinary && fs.existsSync(customBinary)
        ? path.resolve(customBinary)
        : path.join(BIN_DIR, BINARY_NAME);

    for (const dir of [BIN_DIR, MODELS_DIR, TMP_DIR]) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

const SD_CLI_ENV = 'OPEN_GENERATIVE_AI_SD_CLI';
const BINARY_NAME = process.platform === 'win32' ? 'sd-cli.exe' : 'sd-cli';
let BINARY_PATH;

// ─── State ────────────────────────────────────────────────────────────────────
let activeProcess = null;
const cancelledProcesses = new WeakSet(); // killed by the user, not by a crash
const activeDownloads = new Map(); // destination path → promise of the running download

// ─── GitHub release asset matcher per platform ───────────────────────────────
// Asset names look like: sd-master-44cca3d-bin-Darwin-macOS-15.7.4-arm64.zip
// We pick the best match in priority order so a single release that only
// ships e.g. avx512 still resolves cleanly.
function fetchJson(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { 'User-Agent': 'open-generative-ai' } }, (res) => {
            if (res.statusCode !== 200) {
                res.resume();
                reject(new Error(`HTTP ${res.statusCode} from ${url}`));
                return;
            }
            let body = '';
            res.on('data', (d) => { body += d; });
            res.on('end', () => {
                try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
            });
            res.on('error', reject);
        }).on('error', reject);
    });
}

// ─── Extract zip on each platform ────────────────────────────────────────────
function extractZip(zipPath, destDir) {
    return new Promise((resolve, reject) => {
        let cmd, args;
        if (process.platform === 'win32') {
            cmd = 'powershell';
            args = ['-NoProfile', '-Command', `Expand-Archive -Force -Path "${zipPath}" -DestinationPath "${destDir}"`];
        } else {
            cmd = 'unzip';
            args = ['-o', zipPath, '-d', destDir];
        }
        execFile(cmd, args, (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
}

// ─── Binary management ────────────────────────────────────────────────────────
// Recursively find a file by name under dir; returns full path or null.
function findFile(dir, name) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            const found = findFile(full, name);
            if (found) return found;
        } else if (entry.name === name) {
            return full;
        }
    }
    return null;
}

function ensureBinaryPermissions() {
    if (process.platform === 'win32') return;

    for (const fileName of [
        BINARY_NAME,
        'sd-server',
        'libstable-diffusion.dylib',
        'libstable-diffusion.so',
    ]) {
        const fullPath = findFile(BIN_DIR, fileName);
        if (fullPath) fs.chmodSync(fullPath, 0o755);
    }
}

function ensureBundledBinaryInstalled() {
    if (fs.existsSync(BINARY_PATH)) {
        ensureBinaryPermissions();
        return true;
    }

    if (!app.isPackaged) return false;

    const bundledDir = getBundledBinaryResourceDir({
        resourcesPath: process.resourcesPath,
        platform: process.platform,
        arch: process.arch,
    });
    const bundledBinaryPath = path.join(bundledDir, BINARY_NAME);
    if (!fs.existsSync(bundledBinaryPath)) return false;

    fs.cpSync(bundledDir, BIN_DIR, { recursive: true, force: true });
    ensureBinaryPermissions();
    return fs.existsSync(BINARY_PATH);
}

async function getBinaryStatus() {
    const exists = ensureBundledBinaryInstalled() || fs.existsSync(BINARY_PATH);
    return {
        exists,
        ready: exists && await isInstalledBinaryReady(),
        path: BINARY_PATH,
        dataDir: DATA_DIR,
        modelsDir: MODELS_DIR,
        envVar: LOCAL_AI_DIR_ENV,
    };
}

// Metal-enabled binaries hosted on our own release (macOS arm64 only).
// Other platforms fall back to the stock leejet release.
const CUSTOM_BINARIES = {
    'darwin-arm64': 'https://github.com/Anil-matcha/Open-Generative-AI/releases/download/v1.0.3-binaries/sd-cli-metal-macos-arm64.zip',
};

// The Windows CUDA build ships ggml-cuda.dll but not the CUDA runtime it links
// against. Without these DLLs next to the binary, ggml silently skips the CUDA
// backend and falls back to CPU — orders of magnitude slower, with no error
// surfaced anywhere. leejet publishes them as a separate asset in the same
// release, so pull it whenever we installed a CUDA build that lacks them.
const CUDA_RUNTIME_FILES = ['cudart64_12.dll', 'cublas64_12.dll', 'cublasLt64_12.dll'];

function cudaRuntimeInstalled() {
    return CUDA_RUNTIME_FILES.every((name) => fs.existsSync(path.join(BIN_DIR, name)));
}

async function ensureCudaRuntime(release, send) {
    if (process.platform !== 'win32') return;
    // Only CUDA builds ship ggml-cuda.dll; CPU/Vulkan/ROCm builds need nothing extra.
    if (!fs.existsSync(path.join(BIN_DIR, 'ggml-cuda.dll'))) return;
    if (cudaRuntimeInstalled()) return;

    const asset = (release?.assets || []).find((a) => /^cudart-sd-bin-win-cu\d+-x64\.zip$/.test(a.name));
    if (!asset) {
        console.warn('[local-ai] Installed a CUDA build but found no cudart asset in the release — generation will fall back to CPU.');
        return;
    }

    send({ phase: 'downloading', progress: 0 });
    const zipPath = path.join(BIN_DIR, asset.name);
    await downloadFile(asset.browser_download_url, zipPath, (p) => {
        send({ phase: 'downloading', progress: p });
    });

    send({ phase: 'extracting', progress: 0.98 });
    await extractZip(zipPath, BIN_DIR);
    fs.unlinkSync(zipPath);

    // The archive may extract into a subdirectory — flatten to BIN_DIR so the
    // DLLs sit next to sd-cli.exe, which is where the loader looks for them.
    for (const name of CUDA_RUNTIME_FILES) {
        if (fs.existsSync(path.join(BIN_DIR, name))) continue;
        const found = findFile(BIN_DIR, name);
        if (found) fs.renameSync(found, path.join(BIN_DIR, name));
    }

    if (!cudaRuntimeInstalled()) {
        console.warn('[local-ai] CUDA runtime install incomplete — generation may fall back to CPU.');
    }
}

// Detect an NVIDIA GPU on Windows so we can prefer the CUDA build (#260).
function detectWindowsGpu() {
    return new Promise((resolve) => {
        execFile('nvidia-smi', ['-L'], { timeout: 8000, windowsHide: true }, (err, stdout) => {
            if (!err && /GPU \d+/i.test(stdout || '')) return resolve('nvidia');
            execFile('powershell', ['-NoProfile', '-Command',
                '(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join ";"'],
                { timeout: 8000, windowsHide: true }, (e2, out2) => {
                    if (e2) return resolve(null);
                    resolve(/nvidia/i.test(out2) ? 'nvidia' : (/amd|radeon|intel/i.test(out2) ? 'other' : null));
                });
        });
    });
}

// Detect a usable GPU on Linux so GPU-specific engine builds are only pulled
// when the hardware is present (mirrors detectWindowsGpu).
function detectLinuxGpu() {
    return new Promise((resolve) => {
        execFile('nvidia-smi', ['-L'], { timeout: 8000 }, (err, stdout) => {
            if (!err && /GPU \d+/i.test(stdout || '')) return resolve('nvidia');
            if (fs.existsSync('/dev/kfd')) return resolve('amd');
            try {
                if (fs.readdirSync('/dev/dri').some((name) => name.startsWith('renderD'))) {
                    return resolve('other');
                }
            } catch {
                // no /dev/dri → treat as CPU-only
            }
            resolve(null);
        });
    });
}

// Host glibc version on Linux (e.g. "2.39"); null when it cannot be determined.
function detectHostGlibcVersion() {
    try {
        const report = typeof process.report?.getReport === 'function' ? process.report.getReport() : null;
        const version = report?.header?.glibcVersionRuntime;
        return typeof version === 'string' && /^\d+\.\d+/.test(version) ? version : null;
    } catch {
        return null;
    }
}

// Run the freshly installed sd-cli to make sure it actually loads (missing DLLs
// give 0xC0000135 before main() runs). Resolves { ok, code }.
function validateBinary() {
    return new Promise((resolve) => {
        execFile(BINARY_PATH, ['--help'], { timeout: 20000, windowsHide: true, cwd: path.dirname(BINARY_PATH) }, (err) => {
            const code = err && typeof err.code === 'number' ? err.code : 0;
            // Loader/crash failures are NTSTATUS values (>= 0xC0000000); a normal
            // non-zero exit from --help is still a working binary.
            resolve({ ok: !((code >>> 0) >= 0xC0000000), code });
        });
    });
}

async function isInstalledBinaryReady() {
    const isManagedWindowsBinary = process.platform === 'win32' && path.dirname(BINARY_PATH) === BIN_DIR;
    return !isManagedWindowsBinary || (await validateBinary()).ok;
}

function clearBinDir() {
    for (const entry of fs.readdirSync(BIN_DIR)) {
        fs.rmSync(path.join(BIN_DIR, entry), { recursive: true, force: true });
    }
}

async function downloadBinary(mainWindow) {
    const send = (data) => mainWindow?.webContents.send('local-ai:download-progress', { id: '__binary__', ...data });

    try {
        send({ phase: 'fetching-release', progress: 0 });

        if (ensureBundledBinaryInstalled()) {
            // An existing Windows install that cannot start (missing DLLs, wrong
            // build) must be replaced rather than reported as installed (#356).
            if (await isInstalledBinaryReady()) {
                send({ phase: 'done', progress: 1 });
                return { ok: true, source: 'bundled' };
            }
            console.warn('[local-ai] Existing sd-cli failed to start; re-installing.');
            clearBinDir();
        }

        const platformKey = `${process.platform}-${process.arch}`;
        const customUrl = CUSTOM_BINARIES[platformKey];

        let downloadUrl, zipName;
        let chosenRelease = null;
        let hostGpu = null;
        let linuxGlibc = null;
        let windowsFallbacks = [];

        if (customUrl) {
            downloadUrl = customUrl;
            zipName = path.basename(customUrl);
        } else {
            // Walk recent releases until we find one that actually ships a
            // build for this platform. leejet sometimes publishes a partial
            // release (e.g. master-587 ships only Mac arm64 + Linux ROCm),
            // so the very latest tag isn't always usable.
            const releases = await fetchJson(
                'https://api.github.com/repos/leejet/stable-diffusion.cpp/releases?per_page=15'
            );

            let chosen = null;
            let lastSeen = [];
            if (process.platform === 'win32') {
                hostGpu = await detectWindowsGpu();
            } else if (process.platform === 'linux') {
                hostGpu = await detectLinuxGpu();
                linuxGlibc = detectHostGlibcVersion();
            }
            for (const release of releases) {
                const zips = (release.assets || [])
                    .filter(a => a.name.endsWith('.zip'));
                lastSeen = zips.map(a => a.name);
                const pickedName = pickBinaryAssetForPlatform({
                    platform: process.platform,
                    arch: process.arch,
                    zipNames: lastSeen,
                    gpu: hostGpu,
                    glibcVersion: linuxGlibc,
                });
                if (pickedName) {
                    chosen = zips.find(a => a.name === pickedName);
                    if (process.platform === 'win32') {
                        windowsFallbacks = rankWindowsAssets({ zipNames: lastSeen, gpu: hostGpu })
                            .filter((n) => n !== pickedName)
                            .map((n) => zips.find(a => a.name === n));
                    }
                    chosenRelease = release;
                    break;
                }
            }

            if (!chosen) {
                if (process.platform === 'darwin' && process.arch !== 'arm64') {
                    throw new Error('Local inference on macOS only supports Apple Silicon (M1/M2/M3/M4). Mac Intel is not supported by stable-diffusion.cpp upstream.');
                }
                if (process.platform === 'linux' && process.arch === 'arm64') {
                    throw new Error('No upstream stable-diffusion.cpp binary found for linux-arm64. Install a build that bundles local-ai/linux-arm64/bin or provide the binary manually.');
                }
                if (process.platform === 'linux') {
                    const host = linuxGlibc ? `glibc ${linuxGlibc}` : 'this system';
                    throw new Error(`No stable-diffusion.cpp engine build for linux-${process.arch} is compatible with ${host} in the last 15 releases. Upstream builds are linked against the glibc of the Ubuntu release in the asset name; install a compatible build and point OPEN_GENERATIVE_AI_SD_CLI at it. Latest release assets: ${lastSeen.join(', ') || '(none)'}`);
                }
                const available = lastSeen.join(', ') || '(none)';
                throw new Error(`No binary found for ${process.platform}-${process.arch} in the last 15 releases. Latest release assets: ${available}`);
            }
            downloadUrl = chosen.browser_download_url;
            zipName = chosen.name;
        }

        const installZip = async (url, name) => {
            send({ phase: 'downloading', progress: 0 });
            const zipPath = path.join(BIN_DIR, name);
            await downloadFile(url, zipPath, (p) => {
                send({ phase: 'downloading', progress: p });
            });

            send({ phase: 'extracting', progress: 0.95 });
            await extractZip(zipPath, BIN_DIR);
            fs.unlinkSync(zipPath);

            // The zip may extract into a subdirectory — find the binary wherever it landed
            const foundBinary = findFile(BIN_DIR, BINARY_NAME);
            if (!foundBinary) throw new Error(`Extracted archive but could not find "${BINARY_NAME}" inside ${BIN_DIR}`);

            // Move it (and, if nested, its sibling DLLs) to the expected root location
            if (foundBinary !== BINARY_PATH) {
                const nestedDir = path.dirname(foundBinary);
                for (const entry of fs.readdirSync(nestedDir, { withFileTypes: true })) {
                    if (entry.isFile()) fs.renameSync(path.join(nestedDir, entry.name), path.join(BIN_DIR, entry.name));
                }
            }

            ensureBinaryPermissions();

            // Windows CUDA builds are useless without the CUDA runtime beside them
            await ensureCudaRuntime(chosenRelease, send);
        };

        await installZip(downloadUrl, zipName);

        // Windows: confirm the binary actually loads; otherwise fall back through
        // the ranked list (GPU build -> Vulkan -> CPU) instead of leaving a broken
        // install that fails later with 0xC0000135 (#356, #260).
        if (process.platform === 'win32' && !customUrl && !process.env[SD_CLI_ENV]) {
            let check = await validateBinary();
            for (const asset of windowsFallbacks) {
                if (check.ok) break;
                console.warn(`[local-ai] ${zipName} failed to start (exit ${check.code}); trying ${asset.name}`);
                clearBinDir();
                zipName = asset.name;
                await installZip(asset.browser_download_url, asset.name);
                check = await validateBinary();
            }
            if (!check.ok) {
                throw new Error(`${describeExitCode(check.code, 'win32')}The downloaded engine (${zipName}) could not start (exit code ${check.code}).`);
            }
        }

        // macOS: strip Gatekeeper quarantine so the downloaded binary can run
        if (process.platform === 'darwin') {
            await new Promise((res) => execFile('xattr', ['-cr', BIN_DIR], () => res()));
        }

        send({ phase: 'done', progress: 1 });
        return { ok: true };
    } catch (err) {
        send({ phase: 'error', error: err.message });
        throw err;
    }
}

// ─── Model management ─────────────────────────────────────────────────────────
// Joins a download of the same file that is already running. Two writers on one
// .part file break each other.
function downloadOnce(url, destPath, onProgress) {
    const running = activeDownloads.get(destPath);
    if (running) return running;
    const download = downloadFile(url, destPath, onProgress).finally(() => activeDownloads.delete(destPath));
    activeDownloads.set(destPath, download);
    return download;
}

function getModelState(model) {
    const filePath = path.join(MODELS_DIR, model.filename);
    const partPath = filePath + '.part';
    if (fs.existsSync(filePath)) return 'downloaded';
    if (fs.existsSync(partPath)) return 'partial';
    return 'not-downloaded';
}

function getAuxState(aux) {
    const filePath = path.join(MODELS_DIR, aux.filename);
    return fs.existsSync(filePath) ? 'downloaded' : 'not-downloaded';
}

async function listModels() {
    const { LOCAL_MODEL_CATALOG, ZIMAGE_AUXILIARY } = require('./modelCatalog');
    const auxStatus = {
        llm: getAuxState(ZIMAGE_AUXILIARY.llm),
        vae: getAuxState(ZIMAGE_AUXILIARY.vae),
    };
    return LOCAL_MODEL_CATALOG.map(m => ({
        ...m,
        state: getModelState(m),
        path: path.join(MODELS_DIR, m.filename),
        ...(m.requiresAuxiliary ? { auxiliaryStatus: auxStatus } : {}),
    }));
}

async function downloadModel(modelId, mainWindow) {
    const { LOCAL_MODEL_CATALOG } = require('./modelCatalog');
    const model = LOCAL_MODEL_CATALOG.find(m => m.id === modelId);
    if (!model) throw new Error(`Unknown model: ${modelId}`);

    const destPath = path.join(MODELS_DIR, model.filename);
    if (fs.existsSync(destPath)) return { ok: true, path: destPath };

    const send = (data) => mainWindow?.webContents.send('local-ai:download-progress', { id: modelId, ...data });
    send({ phase: 'downloading', progress: 0 });

    try {
        await downloadOnce(model.downloadUrl, destPath, (p) => {
            send({ phase: 'downloading', progress: p });
        });
    } catch (err) {
        throw new Error(`Failed to download "${model.name}" (id: ${model.id}, url: ${model.downloadUrl}): ${err.message}`);
    }

    send({ phase: 'done', progress: 1 });
    return { ok: true, path: destPath };
}

async function downloadAuxiliary(auxKey, mainWindow) {
    const { ZIMAGE_AUXILIARY } = require('./modelCatalog');
    const aux = ZIMAGE_AUXILIARY[auxKey];
    if (!aux) throw new Error(`Unknown auxiliary file: ${auxKey}`);

    const destPath = path.join(MODELS_DIR, aux.filename);
    if (fs.existsSync(destPath)) return { ok: true, path: destPath };

    const id = aux.id;
    const send = (data) => mainWindow?.webContents.send('local-ai:download-progress', { id, ...data });
    send({ phase: 'downloading', progress: 0 });

    try {
        await downloadOnce(aux.downloadUrl, destPath, (p) => {
            send({ phase: 'downloading', progress: p });
        });
    } catch (err) {
        throw new Error(`Failed to download "${aux.displayName}" (id: ${aux.id}, url: ${aux.downloadUrl}): ${err.message}`);
    }

    send({ phase: 'done', progress: 1 });
    return { ok: true, path: destPath };
}

async function deleteModel(modelId) {
    const { LOCAL_MODEL_CATALOG } = require('./modelCatalog');
    const model = LOCAL_MODEL_CATALOG.find(m => m.id === modelId);
    if (!model) throw new Error(`Unknown model: ${modelId}`);

    const filePath = path.join(MODELS_DIR, model.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    for (const suffix of ['.part', '.part.meta.json', '.part.fresh']) {
        const partialArtifact = filePath + suffix;
        if (fs.existsSync(partialArtifact)) fs.unlinkSync(partialArtifact);
    }
    return { ok: true };
}

// ─── Generation ───────────────────────────────────────────────────────────────
function arToDimensions(ar, modelType) {
    const base = (modelType === 'sdxl' || modelType === 'z-image') ? 1024 : 512;
    const map = {
        '1:1': [base, base],
        '16:9': [Math.round(base * 16 / 9 / 64) * 64, base],
        '9:16': [base, Math.round(base * 16 / 9 / 64) * 64],
        '4:3': [Math.round(base * 4 / 3 / 64) * 64, base],
        '3:4': [base, Math.round(base * 4 / 3 / 64) * 64],
    };
    return map[ar] || [base, base];
}

async function generate(params, mainWindow) {
    const { LOCAL_MODEL_CATALOG, ZIMAGE_AUXILIARY } = require('./modelCatalog');
    const send = (data) => mainWindow?.webContents.send('local-ai:progress', data);

    ensureBundledBinaryInstalled();
    if (!fs.existsSync(BINARY_PATH)) throw new Error('sd.cpp binary not installed. Download it in Settings > Local Models.');

    const model = LOCAL_MODEL_CATALOG.find(m => m.id === params.model);
    if (!model) throw new Error(`Unknown local model: ${params.model}`);

    const modelPath = path.join(MODELS_DIR, model.filename);
    if (!fs.existsSync(modelPath)) throw new Error(`Model file not found. Download "${model.name}" in Settings > Local Models.`);

    if (model.requiresAuxiliary) {
        const llmPath = path.join(MODELS_DIR, ZIMAGE_AUXILIARY.llm.filename);
        const vaePath = path.join(MODELS_DIR, ZIMAGE_AUXILIARY.vae.filename);
        if (!fs.existsSync(llmPath)) throw new Error('Text encoder (Qwen3-4B) not downloaded. Go to Settings > Local Models and download all required files for Z-Image.');
        if (!fs.existsSync(vaePath)) throw new Error('VAE (ae.safetensors) not downloaded. Go to Settings > Local Models and download all required files for Z-Image.');
    }

    const [width, height] = arToDimensions(params.aspect_ratio || '1:1', model.type);
    const seed = resolveSeed(params);
    const outPath = path.join(TMP_DIR, `gen-${Date.now()}.png`);

    const steps = resolveGenerationSteps(params, model);
    const cfgScale = resolveGuidanceScale(params, model);
    const sampler = model.sampler || 'euler_a';

    // z-image GGUFs are standalone diffusion transformers loaded via --diffusion-model.
    // -m triggers full-model SD version detection which fails for these files (0 KV metadata).
    const modelFlag = (model.type === 'z-image' || model.type === 'flux')
        ? '--diffusion-model'
        : '-m';

    const args = [
        modelFlag, modelPath,
        '-p', params.prompt || '',
        '-o', outPath,
        '--steps', String(steps),
        '-H', String(height),
        '-W', String(width),
        '--cfg-scale', String(cfgScale),
        '--seed', String(seed),
        '--sampling-method', sampler,
        '-v',
    ];

    if (params.negative_prompt) {
        args.push('-n', params.negative_prompt);
    }

    if (model.type === 'z-image') {
        const llmPath = path.join(MODELS_DIR, ZIMAGE_AUXILIARY.llm.filename);
        const vaePath = path.join(MODELS_DIR, ZIMAGE_AUXILIARY.vae.filename);
        args.push('--llm', llmPath);
        args.push('--vae', vaePath);
        if (model.scheduler) args.push('--scheduler', model.scheduler);
    }
    // sdxl/sd2/flux used to need an explicit architecture flag (--sd-version,
    // --flux). Those flags were removed upstream — sd.cpp now detects the
    // architecture from the checkpoint itself, and passing them aborts with
    // "unknown argument" before any work starts. Nothing to add here.

    return new Promise((resolve, reject) => {
        const startupStartedAt = Date.now();
        let startupHeartbeat = null;
        let samplingStarted = false;

        const sendStartupProgress = () => {
            send({
                step: 0,
                totalSteps: steps,
                status: 'starting',
                progress: 0,
                message: formatStartupProgressMessage(Date.now() - startupStartedAt),
            });
        };
        const stopStartupHeartbeat = () => {
            if (startupHeartbeat) {
                clearInterval(startupHeartbeat);
                startupHeartbeat = null;
            }
        };

        sendStartupProgress();
        startupHeartbeat = setInterval(() => {
            if (!samplingStarted) sendStartupProgress();
        }, 5000);

        console.log('[sd-cli] command:', BINARY_PATH, args.join(' '));
        // DYLD_LIBRARY_PATH lets macOS find libstable-diffusion.dylib next to sd-cli
        const spawnEnv = { ...process.env, DYLD_LIBRARY_PATH: BIN_DIR, LD_LIBRARY_PATH: BIN_DIR };
        activeProcess = spawn(BINARY_PATH, args, { env: spawnEnv });
        const progressState = { tail: '', lastStep: 0, lastTotalSteps: 0, expectedSteps: steps };
        const outputLines = [];

        const handleOutput = (data) => {
            const line = data.toString();
            outputLines.push(line.trimEnd());
            const progressEvents = parseGenerationProgressChunk(line, progressState);
            for (const event of progressEvents) {
                samplingStarted = true;
                stopStartupHeartbeat();
                send({ ...event, status: 'generating' });
            }
        };

        const child = activeProcess;
        child.stdout.on('data', handleOutput);
        child.stderr.on('data', handleOutput);

        child.on('close', (code) => {
            stopStartupHeartbeat();
            // A cancelled run can close after the next one has started.
            if (activeProcess === child) activeProcess = null;
            if (cancelledProcesses.has(child)) {
                fs.rmSync(outPath, { force: true });
                reject(new Error('Generation cancelled'));
                return;
            }
            const allOutput = outputLines.filter(l => l.trim()).join('\n');
            console.error('[sd-cli] full output:\n' + allOutput);
            if (code !== 0) {
                const tail = outputLines.filter(l => l.trim()).slice(-20).join('\n');
                const killed = code === null;
                const hint = killed
                    ? 'sd-cli was terminated before finishing (often OOM on Z-Image/SDXL — try a smaller SD 1.5 model or close other apps). '
                    : describeExitCode(code);
                reject(new Error(`${hint}sd-cli exited (code ${code ?? 'signal'}):\n${tail}`));
                return;
            }
            if (!fs.existsSync(outPath)) {
                reject(new Error('sd.cpp finished but no output image found'));
                return;
            }
            try {
                const imgBuffer = fs.readFileSync(outPath);
                const dataUrl = `data:image/png;base64,${imgBuffer.toString('base64')}`;
                fs.unlinkSync(outPath);
                send({ step: steps, totalSteps: steps, status: 'done', progress: 1 });
                resolve({ url: dataUrl, seed });
            } catch (err) {
                reject(err);
            }
        });

        child.on('error', (err) => {
            stopStartupHeartbeat();
            if (activeProcess === child) activeProcess = null;
            reject(err);
        });
    });
}

function cancelGeneration() {
    if (activeProcess) {
        cancelledProcesses.add(activeProcess);
        activeProcess.kill('SIGTERM');
        activeProcess = null;
    }
    return { ok: true };
}

// ─── IPC Registration ─────────────────────────────────────────────────────────
function getMainWindow() {
    return BrowserWindow.getAllWindows()[0] || null;
}

function register() {
    ensureLocalAiPaths();
    ipcMain.handle('local-ai:binary-status', () => getBinaryStatus());
    ipcMain.handle('local-ai:download-binary', () => downloadBinary(getMainWindow()));
    ipcMain.handle('local-ai:list-models', () => listModels());
    ipcMain.handle('local-ai:download-model', (_, modelId) => downloadModel(modelId, getMainWindow()));
    ipcMain.handle('local-ai:download-auxiliary', (_, auxKey) => downloadAuxiliary(auxKey, getMainWindow()));
    ipcMain.handle('local-ai:delete-model', (_, modelId) => deleteModel(modelId));
    ipcMain.handle('local-ai:generate', (_, params) => generate(params, getMainWindow()));
    ipcMain.handle('local-ai:cancel-generation', () => cancelGeneration());
}

module.exports = {
    register,
};
