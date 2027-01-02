const test = require('node:test');
const assert = require('node:assert/strict');

const {
    pickBinaryAssetForPlatform,
    rankLinuxAssets,
    parseGlibcVersion,
    getBundledBinaryResourceDir,
    resolveRedirectUrl,
} = require('../electron/lib/localInferenceAssets');

const CURRENT_LINUX_ZIPS = [
    'cudart-sd-bin-win-cu12-x64.zip',
    'sd-master-400a530-bin-Darwin-macOS-26.7.3-arm64.zip',
    'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64-cuda12.zip',
    'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64-rocm-10.1.0.zip',
    'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64-vulkan.zip',
    'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64.zip',
    'sd-master-400a530-bin-win-cpu-x64.zip',
    'sd-master-400a530-bin-win-cuda12-x64.zip',
    'sd-master-400a530-bin-win-rocm-10.1.0-x64.zip',
    'sd-master-400a530-bin-win-vulkan-x64.zip',
];

const UBUNTU_26_LINUX_ZIPS = [
    'sd-master-da1c031-bin-Darwin-macOS-26.7.2-arm64.zip',
    'sd-master-da1c031-bin-Linux-Ubuntu-24.04-x86_64-rocm-10.1.0.zip',
    'sd-master-da1c031-bin-Linux-Ubuntu-26.04-x86_64-vulkan.zip',
    'sd-master-da1c031-bin-Linux-Ubuntu-26.04-x86_64.zip',
];

test('linux x64 picker prefers the plain Ubuntu-24.04 build over the cuda12 build (#437)', () => {
    assert.equal(
        pickBinaryAssetForPlatform({
            platform: 'linux',
            arch: 'x64',
            zipNames: CURRENT_LINUX_ZIPS,
            glibcVersion: '2.39',
        }),
        'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64.zip'
    );
});

test('linux x64 picker skips Ubuntu-26.04 builds on a glibc 2.39 host (#437)', () => {
    assert.equal(
        pickBinaryAssetForPlatform({
            platform: 'linux',
            arch: 'x64',
            zipNames: UBUNTU_26_LINUX_ZIPS,
            glibcVersion: '2.39',
        }),
        null
    );
    assert.equal(
        pickBinaryAssetForPlatform({
            platform: 'linux',
            arch: 'x64',
            zipNames: UBUNTU_26_LINUX_ZIPS,
            glibcVersion: '2.43',
        }),
        'sd-master-da1c031-bin-Linux-Ubuntu-26.04-x86_64.zip'
    );
});

test('linux x64 picker only offers a ROCm build for an AMD GPU (#437)', () => {
    assert.equal(
        pickBinaryAssetForPlatform({
            platform: 'linux',
            arch: 'x64',
            zipNames: UBUNTU_26_LINUX_ZIPS,
            gpu: 'nvidia',
            glibcVersion: '2.39',
        }),
        null
    );
    assert.equal(
        pickBinaryAssetForPlatform({
            platform: 'linux',
            arch: 'x64',
            zipNames: UBUNTU_26_LINUX_ZIPS,
            gpu: 'amd',
            glibcVersion: '2.39',
        }),
        'sd-master-da1c031-bin-Linux-Ubuntu-24.04-x86_64-rocm-10.1.0.zip'
    );
});

test('linux x64 picker fails open when the host glibc is unknown (#437)', () => {
    assert.equal(
        pickBinaryAssetForPlatform({
            platform: 'linux',
            arch: 'x64',
            zipNames: UBUNTU_26_LINUX_ZIPS,
        }),
        'sd-master-da1c031-bin-Linux-Ubuntu-26.04-x86_64.zip'
    );
});

test('rankLinuxAssets ranks the plain build before GPU builds for a detected GPU', () => {
    assert.deepEqual(
        rankLinuxAssets({
            zipNames: CURRENT_LINUX_ZIPS,
            arch: 'x64',
            gpu: 'nvidia',
            glibcVersion: '2.39',
        }),
        [
            'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64.zip',
            'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64-cuda12.zip',
            'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64-vulkan.zip',
        ]
    );
});

test('parseGlibcVersion reads major.minor versions', () => {
    assert.deepEqual(parseGlibcVersion('2.39'), [2, 39]);
    assert.equal(parseGlibcVersion(''), null);
    assert.equal(parseGlibcVersion(undefined), null);
});

test('pickBinaryAssetForPlatform prefers native linux arm64 assets', () => {
    const zipNames = [
        'sd-master-abc-bin-Linux-Ubuntu-24.04-x86_64.zip',
        'sd-master-abc-bin-Linux-Ubuntu-24.04-aarch64.zip',
        'sd-master-abc-bin-Linux-Ubuntu-24.04-aarch64-vulkan.zip',
    ];

    const picked = pickBinaryAssetForPlatform({
        platform: 'linux',
        arch: 'arm64',
        zipNames,
    });

    assert.equal(picked, 'sd-master-abc-bin-Linux-Ubuntu-24.04-aarch64.zip');
});

test('resolveRedirectUrl resolves a relative Location against the request URL', () => {
    assert.equal(
        resolveRedirectUrl(
            '/Comfy-Org/Z-Image-Turbo/resolve/main/split_files/vae/ae.safetensors',
            'https://huggingface.co/Comfy-Org/z_image_turbo/resolve/main/split_files/vae/ae.safetensors'
        ),
        'https://huggingface.co/Comfy-Org/Z-Image-Turbo/resolve/main/split_files/vae/ae.safetensors'
    );
});

test('resolveRedirectUrl keeps an absolute Location unchanged', () => {
    assert.equal(
        resolveRedirectUrl('https://cdn.example.com/file?sig=1', 'https://huggingface.co/a/b'),
        'https://cdn.example.com/file?sig=1'
    );
});

test('resolveRedirectUrl rejects a redirect with no Location', () => {
    assert.throws(
        () => resolveRedirectUrl(undefined, 'https://huggingface.co/a/b'),
        /no Location header/
    );
});

test('getBundledBinaryResourceDir resolves linux arm64 bundled path', () => {
    const bundledDir = getBundledBinaryResourceDir({
        resourcesPath: '/opt/Open Generative AI/resources',
        platform: 'linux',
        arch: 'arm64',
    });

    assert.equal(
        bundledDir,
        '/opt/Open Generative AI/resources/local-ai/linux-arm64/bin'
    );
});
