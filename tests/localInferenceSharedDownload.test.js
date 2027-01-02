const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');

const { LOCAL_MODEL_CATALOG, ZIMAGE_AUXILIARY } = require('../electron/lib/modelCatalog');

// Registers the real IPC handlers against a stubbed electron module.
function loadHandlers(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oga-download-'));
    const previous = process.env.OPEN_GENERATIVE_AI_LOCAL_AI_DIR;
    process.env.OPEN_GENERATIVE_AI_LOCAL_AI_DIR = dir;
    const handlers = {};
    const electron = {
        ipcMain: { handle: (name, handler) => { handlers[name] = handler; } },
        app: { getPath: () => dir, isPackaged: false, on() {} },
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
    t.after(() => {
        if (previous === undefined) delete process.env.OPEN_GENERATIVE_AI_LOCAL_AI_DIR;
        else process.env.OPEN_GENERATIVE_AI_LOCAL_AI_DIR = previous;
        fs.rmSync(dir, { recursive: true, force: true });
    });
    return handlers;
}

// Sends the file slowly and supports resuming, like the real model hosts.
async function slowHost(t, body) {
    let requests = 0;
    const server = http.createServer(async (req, res) => {
        requests += 1;
        const range = /^bytes=(\d+)-$/.exec(req.headers.range || '');
        const start = range ? Number(range[1]) : 0;
        res.writeHead(range ? 206 : 200, {
            etag: '"v1"',
            'content-length': body.length - start,
            ...(range ? { 'content-range': `bytes ${start}-${body.length - 1}/${body.length}` } : {}),
        });
        for (let offset = start; offset < body.length; offset += 50000) {
            res.write(body.subarray(offset, offset + 50000));
            await new Promise((resolve) => setTimeout(resolve, 40));
        }
        res.end();
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    return { url: `http://127.0.0.1:${server.address().port}/weights`, requests: () => requests };
}

for (const [name, channel, key, entry] of [
    ['model', 'local-ai:download-model', LOCAL_MODEL_CATALOG[0].id, LOCAL_MODEL_CATALOG[0]],
    ['auxiliary file', 'local-ai:download-auxiliary', 'vae', ZIMAGE_AUXILIARY.vae],
]) {
    test(`downloading a ${name} twice at once shares one download`, async (t) => {
        const body = Buffer.alloc(500000, 7);
        const host = await slowHost(t, body);
        const handlers = loadHandlers(t);
        t.mock.property(entry, 'downloadUrl', host.url);

        const first = handlers[channel](null, key);
        await new Promise((resolve) => setTimeout(resolve, 150));
        const results = await Promise.all([first, handlers[channel](null, key)]);

        assert.equal(host.requests(), 1);
        assert.equal(results[0].path, results[1].path);
        assert.ok(fs.readFileSync(results[0].path).equals(body));
    });
}
