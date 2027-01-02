import test from 'node:test';
import assert from 'node:assert/strict';
import { formatErrorMessage } from '../packages/studio/src/utils/formatError.js';

const CREDITS = /Insufficient credits/;
const AUTH = /Authentication failed/;
const RATE_LIMIT = /Too many requests/;

test('HTTP statuses in client error messages get a friendly message', () => {
  assert.match(formatErrorMessage(new Error('API Request Failed: 402 Payment Required - no funds')), CREDITS);
  assert.match(formatErrorMessage(new Error('Poll Failed: 401 - bad key')), AUTH);
  assert.match(formatErrorMessage(new Error('File upload failed: 403 - denied')), AUTH);
  assert.match(formatErrorMessage(new Error('Failed to execute workflow: 429 - slow down')), RATE_LIMIT);
  assert.match(formatErrorMessage('Request failed with status code 429'), RATE_LIMIT);
});

test('a status property on the error is used', () => {
  assert.match(formatErrorMessage(Object.assign(new Error('Nope'), { status: 402 })), CREDITS);
});

test('credit errors without a status are still recognised', () => {
  assert.match(formatErrorMessage(new Error('INSUFFICIENT_CREDITS')), CREDITS);
});

test('request IDs containing a status code are not mistaken for one', () => {
  for (const digits of ['402', '401', '403', '429']) {
    const message = `Generation timed out after polling. Request ID: 7f3a${digits}1-9c1e-4b7d-8a55-0c2d9e6f1b34`;
    assert.equal(formatErrorMessage(new Error(message)), message);
  }
});

test('numbers in provider errors are not mistaken for a status code', () => {
  for (const message of [
    'Generation failed: image must be at most 4290 pixels wide',
    'Generation failed: 429 frames requested, the limit is 121',
    'API Request Failed: 500 Internal Server Error - worker 401 crashed',
  ]) {
    assert.doesNotMatch(formatErrorMessage(new Error(message)), /credits|Authentication|Too many/);
  }
});

test('the technical prefix is removed with or without an HTTP status text', () => {
  for (const statusText of ['Internal Server Error', '', 'Non-Standard Error']) {
    const error = new Error(`API Request Failed: 500 ${statusText} - Model is overloaded - try later`);
    assert.equal(formatErrorMessage(error), 'Model is overloaded - try later');
  }
});
