import test from 'node:test';
import assert from 'node:assert/strict';
import { keepLocale } from '../src/desktop/localePath.js';
import { getLocaleFromPathname } from '../lib/localeRouting.js';

test('desktop-only pages keep the interface language', () => {
  assert.equal(keepLocale('/local/image', '/zh/studio/video'), '/zh/local/image');
  assert.equal(keepLocale('/local/models', '/ar/local/image'), '/ar/local/models');
  assert.equal(keepLocale('/studio/image', '/zh'), '/zh/studio/image');
  assert.equal(getLocaleFromPathname(keepLocale('/local/image', '/zh/studio/video')), 'zh');
});

test('English pages have no prefix', () => {
  assert.equal(keepLocale('/local/image', '/studio/video'), '/local/image');
  assert.equal(keepLocale('/local/image', '/'), '/local/image');
});
