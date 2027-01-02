import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { downloadFile } from '../packages/studio/src/utils/downloadFile.js';

async function run(response, filename) {
    const saved = [globalThis.fetch, globalThis.window, globalThis.document, URL.createObjectURL, URL.revokeObjectURL];
    const calls = { opened: [], saved: [] };
    globalThis.fetch = async () => response;
    globalThis.window = { open: (url) => calls.opened.push(url) };
    globalThis.document = {
        createElement: () => ({ click() { calls.saved.push(this.download); } }),
        body: { appendChild() {}, removeChild() {} },
    };
    URL.createObjectURL = () => 'blob:stub';
    URL.revokeObjectURL = () => {};
    try {
        await downloadFile('https://example.test/a.mp4', filename);
    } finally {
        [globalThis.fetch, globalThis.window, globalThis.document, URL.createObjectURL, URL.revokeObjectURL] = saved;
    }
    return calls;
}

test('a successful reply is saved under the given name', async () => {
    const calls = await run({ ok: true, blob: async () => new Blob(['x']) }, 'clip.mp4');
    assert.deepEqual(calls, { opened: [], saved: ['clip.mp4'] });
});

test('an expired link opens the URL instead of saving the error body', async () => {
    const calls = await run({ ok: false, status: 403, blob: async () => new Blob(['denied']) }, 'clip.mp4');
    assert.deepEqual(calls, { opened: ['https://example.test/a.mp4'], saved: [] });
});

// Each studio used to carry its own copy, most without the status check.
test('studios that moved to the shared helper do not grow their own copy back', () => {
    const moved = /^(AiInfluencer|Audio|Cinema|Clipping|Layers|LipSync|Marketing|MotionControl|Recast|VibeMotion|Video)Studio\.jsx?$/;
    for (const dir of ['packages/studio/src/components', 'src/components']) {
        const root = new URL(`../${dir}/`, import.meta.url);
        for (const file of readdirSync(root).filter((name) => moved.test(name))) {
            const source = readFileSync(new URL(file, root), 'utf8');
            assert.doesNotMatch(source, /createObjectURL\(blob\)/, `${dir}/${file}`);
        }
    }
});
