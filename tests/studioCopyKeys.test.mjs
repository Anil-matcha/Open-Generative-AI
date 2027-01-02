import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SRC = new URL('../packages/studio/src/', import.meta.url);

// Text that is missing from the English bundle renders as nothing, and reading
// below a missing section (copy.card.noPrompt without "card") crashes the studio.
test('every text a studio reads exists in its English messages', () => {
  const missing = [];
  let checked = 0;
  for (const file of fs.readdirSync(new URL('components/', SRC))) {
    const code = file.endsWith('.jsx') ? fs.readFileSync(new URL(`components/${file}`, SRC), 'utf8') : '';
    const bundle = /import \w+ from ["']\.\.\/messages\/en\/(\w+)\.json/.exec(code)?.[1];
    if (!bundle) continue;
    const messages = JSON.parse(fs.readFileSync(new URL(`messages/en/${bundle}.json`, SRC), 'utf8'));
    // Keys with their own fallback (copy.x || "Text") are fine.
    for (const [, path] of code.matchAll(/\bcopy((?:\.\w+)+)\b(?!\s*(?:\|\||\?\?|\?\.))/g)) {
      checked += 1;
      let value = messages;
      for (const key of path.slice(1).split('.')) {
        if (value === null || typeof value !== 'object' || Array.isArray(value)) break; // .replace(), .map()
        value = value[key];
        if (value === undefined) {
          missing.push(`${file}: copy${path}`);
          break;
        }
      }
    }
  }
  assert.ok(checked > 100);
  assert.deepEqual([...new Set(missing)], []);
});
