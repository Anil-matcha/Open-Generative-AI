import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// UTF-8 punctuation that was decoded with a legacy code page and saved again
// shows up as garbage in the UI, e.g. "—" becomes "ΓÇö" (CP437) or "â€”"
// (Windows-1252). Model descriptions are synced from an external catalog, so
// guard every file whose text ends up on screen.
const MOJIBAKE = /ΓÇ|â€/;

const ROOTS = ['packages/studio/src', 'messages', 'src', 'components', 'app', 'lib'];
const EXTENSIONS = /\.(js|jsx|mjs|json)$/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (EXTENSIONS.test(name)) yield path;
  }
}

test('user-facing text has no mis-decoded UTF-8 (mojibake)', () => {
  const root = new URL('..', import.meta.url).pathname;
  const offenders = [];
  for (const dir of ROOTS) {
    for (const file of walk(join(root, dir))) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (MOJIBAKE.test(line)) offenders.push(`${file.slice(root.length)}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(offenders, [], 'replace the garbled sequence with the intended character (–, —, ’, …)');
});
