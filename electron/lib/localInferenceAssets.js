const path = require('path');

// Ordered Windows candidates, best first. `gpu` is 'nvidia' | 'other' | null.
// The CPU build (win-cpu-x64, formerly win-avx2-x64) is the safest default: it
// runs everywhere. GPU builds are preferred only when a matching GPU was
// detected; callers should validate the binary and fall back down the list.
function rankWindowsAssets({ zipNames, gpu = null }) {
    const isSdCliZip = (name) => /^sd-/.test(name) && !/^cudart-/.test(name) && name.includes('-bin-');
    const candidates = zipNames.filter(isSdCliZip);
    const cpuTags = ['win-cpu-x64', 'win-avx2-x64', 'win-avx-x64', 'win-avx512-x64', 'win-noavx-x64'];
    const order = gpu === 'nvidia'
        ? ['win-cuda12-x64', 'win-cu12-x64', 'win-vulkan-x64', ...cpuTags]
        : gpu === 'other'
            ? ['win-vulkan-x64', ...cpuTags]
            : cpuTags;
    const ranked = [];
    for (const tag of order) {
        for (const name of candidates) {
            if (name.includes(tag) && !ranked.includes(name)) ranked.push(name);
        }
    }
    return ranked;
}

// Windows NTSTATUS exit codes commonly seen from sd-cli.exe, as user-facing hints.
function describeExitCode(code, platform = process.platform) {
    if (typeof code !== 'number') return '';
    const hex = (code >>> 0).toString(16).toUpperCase();
    if (platform !== 'win32' && code >= 0) return '';
    switch (code >>> 0) {
        case 0xC0000135:
            return 'A required DLL is missing (0xC0000135). The installed engine is incomplete or needs the Microsoft Visual C++ 2015-2022 x64 Redistributable. Re-install the engine in Settings > Local Models (the CPU build is the most compatible), or install the redistributable from aka.ms/vs/17/release/vc_redist.x64.exe. ';
        case 0xC000007B:
            return 'The engine and its DLLs are for different architectures (0xC000007B). Re-install the engine in Settings > Local Models. ';
        case 0xC0000005:
            return 'The engine crashed with an access violation (0xC0000005), usually a GPU driver or out-of-memory problem. Try a smaller model or the CPU engine build. ';
        case 0xC0000409:
            return 'The engine aborted (0xC0000409), usually out of memory. Try a smaller model or lower resolution. ';
        default:
            if ((code >>> 0) >= 0xC0000000) {
                return `The engine crashed with Windows error 0x${hex}. This is usually a GPU backend (CUDA/Vulkan) or memory problem; try the CPU engine build, update your GPU driver, or use a smaller model. `;
            }
            return '';
    }
}

// glibc version shipped by each Ubuntu release upstream builds the Linux engine
// assets on. Asset names carry the Ubuntu tag (e.g. Ubuntu-24.04); a build
// tagged with a newer Ubuntu than the host's glibc cannot start on the host
// ("GLIBC_2.43 not found", #437).
const UBUNTU_GLIBC_VERSIONS = {
    '18.04': [2, 27],
    '20.04': [2, 31],
    '22.04': [2, 35],
    '24.04': [2, 39],
    '26.04': [2, 43],
};

function parseGlibcVersion(value) {
    const match = /^(\d+)\.(\d+)/.exec(String(value || '').trim());
    return match ? [Number(match[1]), Number(match[2])] : null;
}

function compareGlibcVersions(a, b) {
    return a[0] - b[0] || a[1] - b[1];
}

// Minimum glibc an asset needs, derived from its Ubuntu tag; null when unknown.
function assetGlibcRequirement(name) {
    const match = /Ubuntu-(\d+\.\d+)/i.exec(name);
    if (!match) return null;
    return UBUNTU_GLIBC_VERSIONS[match[1]] || null;
}

function isAssetCompatibleWithGlibc(name, hostGlibc) {
    // Fail open: when the host glibc is unknown or the asset has no mapped
    // Ubuntu tag, keep the asset rather than hiding builds we cannot judge.
    if (!hostGlibc) return true;
    const required = assetGlibcRequirement(name);
    if (!required) return true;
    return compareGlibcVersions(hostGlibc, required) >= 0;
}

// Ordered Linux candidates, best first. The plain CPU build is the default:
// unlike Windows, the installer does not validate GPU builds and fall back on
// this platform, so a GPU-specific build is only used when the plain build is
// missing and the matching GPU is present (a cuda build is never mistaken for
// the plain one).
function rankLinuxAssets({ zipNames, arch = 'x64', gpu = null, glibcVersion = null }) {
    const hostGlibc = parseGlibcVersion(glibcVersion);
    const isSdCliZip = (name) => name.startsWith('sd-master-') || name.includes('-bin-');
    const matchesArch = (name) => arch === 'arm64'
        ? (name.includes('aarch64') || name.includes('arm64'))
        : name.includes('x86_64');
    const candidates = zipNames.filter((name) =>
        isSdCliZip(name) &&
        name.includes('Linux') &&
        matchesArch(name) &&
        isAssetCompatibleWithGlibc(name, hostGlibc)
    );

    const hasTag = (name, tag) => name.toLowerCase().includes(tag);
    const variants = [
        (name) => !hasTag(name, 'cuda') && !hasTag(name, 'rocm') && !hasTag(name, 'vulkan'),
        ...(gpu === 'nvidia' ? [(name) => hasTag(name, 'cuda')] : []),
        ...(gpu === 'amd' ? [(name) => hasTag(name, 'rocm')] : []),
        ...(gpu ? [(name) => hasTag(name, 'vulkan')] : []),
    ];
    const ranked = [];
    for (const matches of variants) {
        for (const name of candidates) {
            if (matches(name) && !ranked.includes(name)) ranked.push(name);
        }
    }
    return ranked;
}

function pickBinaryAssetForPlatform({ platform, arch, zipNames, gpu = null, glibcVersion = null }) {
    const isSdCliZip = (name) => name.startsWith('sd-master-') || name.includes('-bin-');
    const candidates = zipNames.filter(isSdCliZip);

    if (platform === 'darwin') {
        if (arch !== 'arm64') return null;
        return candidates.find((name) => name.includes('Darwin') && name.includes('arm64')) || null;
    }

    if (platform === 'win32') {
        return rankWindowsAssets({ zipNames, gpu })[0] || null;
    }

    if (platform === 'linux') {
        return rankLinuxAssets({ zipNames, arch, gpu, glibcVersion })[0] || null;
    }

    return null;
}

function getBundledBinaryResourceDir({ resourcesPath, platform, arch }) {
    const pathLib = platform === 'win32' ? path.win32 : path.posix;
    return pathLib.join(resourcesPath, 'local-ai', `${platform}-${arch}`, 'bin');
}

// A Location header may be relative (Hugging Face sends one after a repo rename).
function resolveRedirectUrl(location, requestUrl) {
    if (!location) throw new Error(`Redirect from ${requestUrl} has no Location header`);
    return new URL(location, requestUrl).toString();
}

module.exports = {
    getBundledBinaryResourceDir,
    pickBinaryAssetForPlatform,
    rankLinuxAssets,
    rankWindowsAssets,
    parseGlibcVersion,
    describeExitCode,
    resolveRedirectUrl,
};
