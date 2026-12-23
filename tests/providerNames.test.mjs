import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// provider_name is shown in the model picker, so it must name the model's
// vendor, never the service that hosts it.
const HOSTS = /^(kie|kie_ai|seegen|kinovi|fal|fal_ai|runware|poyo|pi_api|wavespeed_ai|vadoo_ai|modal|remotion_modal|internal)$/i;

test('model catalog never exposes hosting suppliers as provider names', () => {
  const source = readFileSync(new URL('../packages/studio/src/models.js', import.meta.url), 'utf8');
  const names = [...source.matchAll(/"?provider_name"?:\s*["']([^"']*)["']/g)].map((m) => m[1]);
  assert.ok(names.length > 0);
  assert.deepEqual([...new Set(names.filter((name) => HOSTS.test(name)))], []);
});
