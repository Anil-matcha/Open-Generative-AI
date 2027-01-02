import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveCopy } from '../packages/studio/src/i18nUtils.js';

const en = { title: 'Start creating with', actions: { generate: 'Generate', draw: 'Draw' } };
const zh = { title: '开始使用', actions: { generate: '生成' } };

test('resolveCopy returns English for en or no locale', () => {
    assert.deepEqual(resolveCopy(en, zh, 'en'), en);
    assert.deepEqual(resolveCopy(en, zh, undefined), en);
});

test('resolveCopy merges a partial translation over English', () => {
    assert.deepEqual(resolveCopy(en, { zh }.zh, 'zh'), {
        title: '开始使用',
        actions: { generate: '生成', draw: 'Draw' },
    });
});

test('a locale with no studio bundle (ar) falls back to English, not Chinese', () => {
    assert.deepEqual(resolveCopy(en, { zh }.ar, 'ar'), en);
});

test('studio components pick the bundle for the active locale', () => {
    const dir = new URL('../packages/studio/src/components/', import.meta.url).pathname;
    const offenders = readdirSync(dir)
        .filter((f) => f.endsWith('.jsx'))
        .filter((f) => /resolveCopy\(\s*en\s*,\s*zh\s*,/.test(readFileSync(join(dir, f), 'utf8')));
    assert.deepEqual(offenders, [], 'pass the bundle for `locale`, e.g. resolveCopy(en, { zh }[locale], locale)');
});
