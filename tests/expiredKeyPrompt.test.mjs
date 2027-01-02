import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../packages/studio/src/muapi.js';

// Every call in the client that sends the user's key for a list or an action.
const CALLS = {
  getTemplateWorkflows: [], getUserWorkflows: [], getPublishedWorkflows: [],
  getTemplateAgents: [], getUserAgents: [], getPublishedAgents: [], getUserConversations: [],
  getAgentBySlug: ['slug'], getAgentConversation: ['slug', 'c1'], sendAgentChatMessage: ['slug', { message: 'hi' }], createAgent: [{}],
  createWorkflow: [{}], updateWorkflowName: ['w1', 'name'], deleteWorkflow: ['w1'], getWorkflowInputs: ['w1'], executeWorkflow: ['w1', {}],
  getAllNodeSchemas: ['w1'], getWorkflowData: ['w1'], getNodeSchemas: ['w1'], runSingleNode: ['w1', 'n1', {}], deleteNodeRun: ['r1'], getNodeStatus: ['r1'],
  calculateDynamicCost: ['task', {}], registerAppInterest: ['app'], getAppInterests: [], getHistory: [],
};

async function promptsFor(t, name, { key, status }) {
  const events = [];
  globalThis.window = { dispatchEvent: (event) => events.push(event.type) };
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response('denied', { status }));
  try {
    await assert.rejects(api[name](key, ...CALLS[name]), new RegExp(String(status)));
  } finally {
    fetched.mock.restore();
    delete globalThis.window;
  }
  return events;
}

test('a rejected key opens the key prompt everywhere', async (t) => {
  for (const name of Object.keys(CALLS)) {
    assert.deepEqual(await promptsFor(t, name, { key: 'old', status: 401 }), ['muapi:auth-required'], name);
  }
});

test('browsing without a key, or opening something private, does not', async (t) => {
  for (const name of Object.keys(CALLS)) {
    assert.deepEqual(await promptsFor(t, name, { key: null, status: 401 }), [], name);
    assert.deepEqual(await promptsFor(t, name, { key: 'valid', status: 403 }), [], name);
  }
});
