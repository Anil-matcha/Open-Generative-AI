import test from 'node:test';
import assert from 'node:assert/strict';
import { pollForWorkflowResult } from '../packages/studio/src/utils/generationLifecycle.js';

function respond(status, body) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body),
    };
}

function poll(fetchImpl, maxAttempts = 900) {
    return pollForWorkflowResult({
        baseUrl: '/api', runId: 'run-1', apiKey: 'key', maxAttempts, interval: 0, fetchImpl,
    });
}

test('a failed workflow run is reported on the first poll, not after the timeout', async () => {
    let calls = 0;
    await assert.rejects(
        poll(async () => { calls++; return respond(200, { status: 'failed', error: 'node 3 crashed' }); }),
        /Workflow failed: node 3 crashed/
    );
    assert.equal(calls, 1);
});

test('a cancelled workflow run stops polling', async () => {
    let calls = 0;
    await assert.rejects(
        poll(async () => { calls++; return respond(200, { status: 'cancelled' }); }),
        /Workflow failed/
    );
    assert.equal(calls, 1);
});

test('a 4xx poll response stops polling immediately', async () => {
    let calls = 0;
    await assert.rejects(poll(async () => { calls++; return respond(404, {}); }), /Poll Failed: 404/);
    assert.equal(calls, 1);
});

test('5xx responses and network errors are retried until the run completes', async () => {
    const script = [
        () => { throw new Error('socket hang up'); },
        () => respond(502, {}),
        () => respond(200, { status: 'running' }),
        () => respond(200, { status: 'completed', outputs: ['x'] }),
    ];
    let calls = 0;
    const result = await poll(async () => script[calls++]());
    assert.equal(calls, 4);
    assert.deepEqual(result.outputs, ['x']);
});

test('a rate-limited poll keeps waiting for the run', async () => {
    const script = [respond(429, {}), respond(200, { status: 'completed' })];
    let calls = 0;
    await poll(async () => script[calls++]);
    assert.equal(calls, 2);
});

test('an auth failure notifies the host and carries the status', async () => {
    const seen = [];
    await assert.rejects(
        pollForWorkflowResult({
            baseUrl: '/api', runId: 'run-1', apiKey: 'key', interval: 0,
            fetchImpl: async () => respond(401, { detail: 'bad key' }),
            onAuthRequired: (status) => seen.push(status),
        }),
        (error) => error.status === 401 && /bad key/.test(error.message)
    );
    assert.deepEqual(seen, [401]);
});

test('polls the workflow outputs endpoint with the api key', async () => {
    let seen;
    await poll(async (url, init) => { seen = { url, init }; return respond(200, { status: 'succeeded' }); });
    assert.equal(seen.url, '/api/workflow/run/run-1/api-outputs');
    assert.equal(seen.init.headers['x-api-key'], 'key');
});

test('gives up with a timeout error after maxAttempts', async () => {
    await assert.rejects(poll(async () => respond(200, { status: 'running' }), 3), /timed out/);
});
