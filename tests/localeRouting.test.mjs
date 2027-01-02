import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getLocaleFromPathname,
  localizePathname,
  stripLocalePrefix,
} from '../lib/localeRouting.js';

test('getLocaleFromPathname identifies active locale prefix accurately', () => {
  assert.equal(getLocaleFromPathname('/'), 'en');
  assert.equal(getLocaleFromPathname('/studio/audio'), 'en');
  assert.equal(getLocaleFromPathname('/zh'), 'zh');
  assert.equal(getLocaleFromPathname('/zh/studio/audio'), 'zh');
  assert.equal(getLocaleFromPathname('/ar/studio/video'), 'ar');
});

test('stripLocalePrefix removes locale prefix cleanly', () => {
  assert.equal(stripLocalePrefix('/'), '/');
  assert.equal(stripLocalePrefix('/zh'), '/');
  assert.equal(stripLocalePrefix('/ar/'), '/');
  assert.equal(stripLocalePrefix('/zh/studio/audio'), '/studio/audio');
  assert.equal(stripLocalePrefix('/ar/assistant'), '/assistant');
});

test('localizePathname preserves localized routes and falls back cleanly on unlocalized routes', () => {
  assert.equal(localizePathname('/', 'zh'), '/zh');
  assert.equal(localizePathname('/zh', 'en'), '/');
  assert.equal(localizePathname('/studio/audio', 'zh'), '/zh/studio/audio');
  assert.equal(localizePathname('/zh/studio/audio', 'ar'), '/ar/studio/audio');
  assert.equal(localizePathname('/ar/studio/video', 'en'), '/studio/video');
  assert.equal(localizePathname('/assistant', 'zh'), '/zh/assistant');
  assert.equal(localizePathname('/agents', 'zh'), '/zh');
  assert.equal(localizePathname('/workflow/123', 'ar'), '/ar');
});
