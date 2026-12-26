import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { fetchGenerationResult, generateImage } from '../packages/studio/src/muapi.js';
import { pollForGenerationResult } from '../packages/studio/src/utils/generationLifecycle.js';
import {
    getPendingGenerations,
    isGenerationFinished,
    removePendingGenerations,
    resumePendingGenerations,
    savePendingGeneration,
} from '../packages/studio/src/utils/pendingGenerations.js';

const KEY = 'pending:test';

function useStorage(t) {
    const store = new Map();
    globalThis.localStorage = {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: (key) => store.delete(key),
    };
    t.after(() => { mock.timers.reset(); mock.restoreAll(); delete globalThis.localStorage; });
    return store;
}

async function resume(fetchResult) {
    const results = [];
    const errors = [];
    await resumePendingGenerations({
        storageKey: KEY,
        fetchResult,
        onResult: (job, result) => results.push({ job, result }),
        onError: (error) => errors.push(error),
    });
    return { results, errors };
}

test('a reload before the first status check recovers the image with a single submission', async (t) => {
    useStorage(t);
    const calls = [];
    mock.method(globalThis, 'fetch', async (url, init = {}) => {
        const method = init.method ?? 'GET';
        calls.push(`${method} ${new URL(url).pathname}`);
        const body = method === 'POST'
            ? { request_id: 'req-1' }
            : { status: 'completed', outputs: ['https://example.invalid/a.png'] };
        return { ok: true, status: 200, json: async () => body, text: async () => '' };
    });

    // First page: accepted by the API, then torn down before its poll timer fires.
    mock.timers.enable({ apis: ['setTimeout'] });
    await new Promise((resolve, reject) => {
        generateImage('test-key', {
            model: 'unit-test-model',
            prompt: 'a red kite',
            onRequestId: (requestId) => {
                savePendingGeneration(KEY, { requestId, entry: { prompt: 'a red kite' } });
                resolve();
            },
        }).catch(reject);
    });
    mock.timers.reset();

    // Second page.
    const { results, errors } = await resume((requestId) => fetchGenerationResult('test-key', requestId));

    assert.deepEqual(errors, []);
    assert.equal(results[0].result.url, 'https://example.invalid/a.png');
    assert.equal(results[0].job.entry.prompt, 'a red kite');
    assert.deepEqual(calls, ['POST /api/v1/unit-test-model', 'GET /api/v1/predictions/req-1/result']);
    // Still tracked until the gallery is saved, so another reload is safe.
    assert.equal(getPendingGenerations(KEY).length, 1);
    removePendingGenerations(KEY, ['req-1']);
    assert.deepEqual(getPendingGenerations(KEY), []);
});

test('a job that is still running after the polling limit stays recoverable', async (t) => {
    useStorage(t);
    savePendingGeneration(KEY, { requestId: 'slow' });
    const { errors } = await resume((requestId) => pollForGenerationResult({
        baseUrl: '', requestId, apiKey: 'key', maxAttempts: 1, interval: 0,
        fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ status: 'processing' }) }),
    }));
    assert.match(errors[0].message, /timed out/);
    assert.equal(getPendingGenerations(KEY).length, 1);
});

test('a failed job is forgotten without affecting the others', async (t) => {
    useStorage(t);
    savePendingGeneration(KEY, { requestId: 'bad' });
    savePendingGeneration(KEY, { requestId: 'good' });
    const { results, errors } = await resume((requestId) => pollForGenerationResult({
        baseUrl: '', requestId, apiKey: 'key', maxAttempts: 1, interval: 0,
        fetchImpl: async () => ({
            ok: true,
            status: 200,
            json: async () => (requestId === 'bad'
                ? { status: 'failed', error: 'model exploded' }
                : { status: 'completed', url: 'https://example.invalid/b.png' }),
        }),
    }));
    assert.match(errors[0].message, /model exploded/);
    assert.equal(results.length, 1);
    assert.deepEqual(getPendingGenerations(KEY).map((job) => job.requestId), ['good']);
});

test('only responses about the job itself end tracking', async () => {
    for (const [status, finished] of [[404, true], [401, false], [402, false], [429, false], [503, false]]) {
        const error = await pollForGenerationResult({
            baseUrl: '', requestId: 'req', apiKey: 'key', maxAttempts: 1, interval: 0,
            fetchImpl: async () => ({ ok: false, status, text: async () => '' }),
        }).catch((e) => e);
        assert.equal(isGenerationFinished(error), finished, `status ${status}`);
    }
    assert.equal(isGenerationFinished(new TypeError('fetch failed')), false);
});

test('corrupt storage and jobs older than a day are ignored', (t) => {
    const store = useStorage(t);
    store.set(KEY, '{not json');
    assert.deepEqual(getPendingGenerations(KEY), []);
    store.set(KEY, JSON.stringify([{ requestId: 'old', submittedAt: Date.now() - 25 * 60 * 60 * 1000 }]));
    assert.deepEqual(getPendingGenerations(KEY), []);
});
