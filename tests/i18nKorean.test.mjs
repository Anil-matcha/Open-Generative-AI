import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeLang, SUPPORTED_LANGS, translations } from '../src/lib/i18n.js';

test('maps Korean browser locales to ko', () => {
  for (const raw of ['ko', 'ko-KR', 'KO_kr']) {
    assert.equal(normalizeLang(raw), 'ko');
  }
});

test('keeps existing English and Chinese normalization', () => {
  assert.equal(normalizeLang(''), 'en');
  assert.equal(normalizeLang('en-US'), 'en');
  assert.equal(normalizeLang('fr'), 'en');
  assert.equal(normalizeLang('zh'), 'zh-CN');
  assert.equal(normalizeLang('zh-TW'), 'zh-CN');
  assert.equal(normalizeLang('zh-CN'), 'zh-CN');
});

test('language selector offers English, Chinese and Korean', () => {
  assert.deepEqual(SUPPORTED_LANGS.map((lang) => lang.code), ['en', 'zh-CN', 'ko']);
});

test('Korean dictionary covers every English key with the same value type', () => {
  for (const [key, value] of Object.entries(translations.en)) {
    assert.ok(key in translations.ko, `missing ko key: ${key}`);
    assert.equal(typeof translations.ko[key], typeof value, `type mismatch for ${key}`);
  }
  for (const key of Object.keys(translations.ko)) {
    assert.ok(key in translations.en, `ko key without an English source: ${key}`);
  }
});

test('Korean template strings use the same arguments as English', () => {
  assert.equal(translations.ko['video.localStep'](3, 20), '디노이징 3/20단계');
  assert.match(translations.ko['video.localDownloading']('1.2 GB'), /1\.2 GB/);
  assert.match(translations.ko['localModels.pythonDefault']('/opt/venv/bin/python'), /\/opt\/venv\/bin\/python/);
  assert.match(translations.ko['localModels.deleteConfirm']('Z-Image Turbo'), /Z-Image Turbo/);
});

test('Chinese dictionary also has the new language label', () => {
  assert.equal(typeof translations.zh['web.language'], 'string');
});
