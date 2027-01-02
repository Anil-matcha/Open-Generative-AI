import test from 'node:test';
import assert from 'node:assert/strict';
import { pollAgentChatResult } from '../packages/studio/src/muapi.js';

const REPLY = { is_complete: true, messages: [{ role: 'assistant', content: 'hi' }] };

// Answers each poll with the next reply, then repeats the last one.
function answerWith(t, ...replies) {
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    const reply = replies[Math.min(mock.mock.callCount(), replies.length - 1)];
    if (reply instanceof Error) throw reply;
    return reply.clone();
  });
  return mock.mock;
}

const poll = (maxAttempts = 10) => pollAgentChatResult('key', 'r1', { maxAttempts, interval: 0 });

test('a dropped connection, a server error or a broken body does not lose the reply', async (t) => {
  const fetched = answerWith(t, new TypeError('fetch failed'), new Response('busy', { status: 503 }), new Response('<html>'), Response.json({}), Response.json(REPLY));
  assert.deepEqual(await poll(), REPLY);
  assert.equal(fetched.callCount(), 5);
});

test('a rejected key stops at once and asks for a new one', async (t) => {
  const events = [];
  globalThis.window = { dispatchEvent: (event) => events.push(event.type) };
  t.after(() => { delete globalThis.window; });
  const fetched = answerWith(t, new Response('bad key', { status: 401 }));
  await assert.rejects(poll(), /Poll failed: 401/);
  assert.equal(fetched.callCount(), 1);
  assert.deepEqual(events, ['muapi:auth-required']);
});

test('a lasting network failure is still reported', async (t) => {
  const fetched = answerWith(t, new TypeError('fetch failed'));
  await assert.rejects(poll(3), /fetch failed/);
  assert.equal(fetched.callCount(), 3);
});
