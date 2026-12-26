import test from 'node:test';
import assert from 'node:assert/strict';
import { pollForGenerationResult } from '../packages/studio/src/utils/generationLifecycle.js';
import {
    getPendingJobs,
    removePendingJobIfFinished,
    resumePendingJob,
    savePendingJob,
} from '../src/lib/pendingJobs.js';

const HOUR = 60 * 60 * 1000;

function setup(t, submittedAgo) {
    const store = new Map();
    globalThis.localStorage = {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => store.set(key, String(value)),
    };
    t.after(() => { delete globalThis.localStorage; });
    savePendingJob({
        requestId: 'req-1', studioType: 'image', maxAttempts: 60, interval: 1, submittedAt: Date.now() - submittedAgo,
    });
    return getPendingJobs('image')[0];
}

// Replies with each status in turn, repeating the last one.
function poller(replies, methods = []) {
    return (requestId, maxAttempts, interval) => pollForGenerationResult({
        baseUrl: '', requestId, apiKey: 'key', maxAttempts, interval,
        fetchImpl: async (url, init) => {
            methods.push(init.method ?? 'GET');
            const { http = 200, ...body } = replies[Math.min(methods.length, replies.length) - 1];
            return { ok: http < 400, status: http, json: async () => body, text: async () => '' };
        },
    });
}

test('a late reload keeps checking a running job until its image arrives', async (t) => {
    const job = setup(t, HOUR);
    const methods = [];
    const urls = [];
    await resumePendingJob(job, {
        pollForResult: poller([
            { status: 'processing' },
            { status: 'processing' },
            { status: 'completed', outputs: ['https://example.invalid/a.png'] },
        ], methods),
        onResult: (url) => {
            assert.equal(getPendingJobs('image').length, 1, 'still saved until the result is stored');
            urls.push(url);
        },
    });
    assert.deepEqual(urls, ['https://example.invalid/a.png']);
    assert.deepEqual(methods, ['GET', 'GET', 'GET']);
    assert.deepEqual(getPendingJobs('image'), []);
});

test('a job still running after a late reload is kept for the next one', async (t) => {
    const job = setup(t, HOUR);
    await assert.rejects(
        resumePendingJob(job, { pollForResult: poller([{ status: 'processing' }]), onResult: assert.fail }),
        /timed out/,
    );
    assert.equal(getPendingJobs('image').length, 1);
});

test('a login error keeps the job, a failed job is forgotten', async (t) => {
    const job = setup(t, 0);
    await assert.rejects(resumePendingJob(job, { pollForResult: poller([{ http: 401 }]), onResult: assert.fail }), /401/);
    assert.equal(getPendingJobs('image').length, 1);
    await assert.rejects(
        resumePendingJob(job, { pollForResult: poller([{ status: 'failed', error: 'model exploded' }]), onResult: assert.fail }),
        /model exploded/,
    );
    assert.deepEqual(getPendingJobs('image'), []);
});

test('a result that cannot be stored stays recoverable', async (t) => {
    const job = setup(t, 0);
    await assert.rejects(resumePendingJob(job, {
        pollForResult: poller([{ status: 'completed', url: 'https://example.invalid/a.png' }]),
        onResult: () => { throw new Error('quota exceeded'); },
    }), /quota/);
    assert.equal(getPendingJobs('image').length, 1);
});

test('a timeout before any reload keeps the job', (t) => {
    setup(t, 0);
    removePendingJobIfFinished('req-1', new Error('Generation timed out after polling.'));
    assert.equal(getPendingJobs('image').length, 1);
});

test('jobs older than a day are ignored', (t) => {
    assert.equal(setup(t, 25 * HOUR), undefined);
});
