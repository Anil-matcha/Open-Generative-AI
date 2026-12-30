import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { translations } from '../src/lib/i18n.js';

// t() returns the key itself when it has no translation, so a missing one is
// shown to the user as "some.key".
test('every key used in the desktop UI has an English string', () => {
  const src = new URL('../src/', import.meta.url);
  const missing = new Set();
  for (const file of fs.readdirSync(src, { recursive: true })) {
    if (!/\.m?js$/.test(file)) continue;
    const code = fs.readFileSync(new URL(String(file).replaceAll('\\', '/'), src), 'utf8');
    for (const [, key] of code.matchAll(/\btf?\('([\w-]+\.[\w.-]+)'/g)) {
      if (!(key in translations.en)) missing.add(key);
    }
  }
  assert.deepEqual([...missing], []);
});
