import test from 'node:test';
import assert from 'node:assert/strict';

import enCommon from '../messages/en/common.json' with { type: 'json' };
import zhCommon from '../messages/zh/common.json' with { type: 'json' };
import arCommon from '../messages/ar/common.json' with { type: 'json' };
import {
  HEADER_MENU_KEYS,
  buildMenuItemHref,
  getHeaderMenuData,
  inTriangle,
  towardPanel,
} from '../lib/header-menus.js';

test('HEADER_MENU_KEYS cover image, video, and audio menus', () => {
  assert.deepEqual(HEADER_MENU_KEYS, ['image', 'video', 'audio']);
});

test('inTriangle and towardPanel preserve diagonal aim tolerance into mega-menu panel', () => {
  const rect = { left: 100, top: 62, right: 900, bottom: 480 };
  const aim = { x: 180, y: 50 };

  assert.equal(inTriangle(250, 56, 180, 50, 100, 62, 900, 62), true);
  assert.equal(towardPanel(aim, 250, 56, rect), true);
  assert.equal(towardPanel(aim, 400, 200, rect), true);
  assert.equal(towardPanel(aim, 10, 20, rect), false);
});

test('buildMenuItemHref serializes effect deep links safely', () => {
  assert.equal(buildMenuItemHref('/studio/image', null), '/studio/image');
  assert.equal(
    buildMenuItemHref('/zh/studio/effects', { effectGroup: 'motion-controls', effect: '360 Orbit' }),
    '/zh/studio/effects?effectGroup=motion-controls&effect=360+Orbit',
  );
});

test('getHeaderMenuData returns localized groups, items, and models for en/zh/ar', () => {
  for (const [locale, copy] of [['en', enCommon], ['zh', zhCommon], ['ar', arCommon]]) {
    const prefix = locale === 'en' ? '' : `/${locale}`;
    for (const key of HEADER_MENU_KEYS) {
      const data = getHeaderMenuData(key, {
        copy,
        buildStudioHref: (tabId) => `${prefix}/studio/${tabId}`,
      });
      assert.ok(data);
      assert.ok(data.groups.length >= 1);
      assert.ok(data.models.length >= 4);
      for (const group of data.groups) {
        for (const item of group.items) {
          assert.ok(item.href.startsWith(`${prefix}/studio/`));
          assert.ok(item.title.length > 0);
          assert.ok(item.thumb.length > 0);
        }
      }
      for (const model of data.models) {
        assert.ok(model.href.startsWith(`${prefix}/studio/`));
        assert.ok(model.name.length > 0);
        assert.ok(model.note.length > 0);
      }
      if (key === 'image') {
        assert.equal(data.models.find((m) => m.id === 'flux2')?.invertDark, true);
        assert.equal(data.models.find((m) => m.id === 'nano-banana')?.invertDark, false);
      }
      if (key === 'video') {
        assert.equal(data.models.find((m) => m.id === 'sora')?.invertDark, true);
        assert.equal(data.models.find((m) => m.id === 'runway')?.invertDark, true);
        assert.equal(data.models.find((m) => m.id === 'seedance')?.invertDark, false);
      }
      if (key === 'audio') {
        assert.equal(data.models.find((m) => m.id === 'elevenlabs')?.invertDark, true);
        assert.equal(data.models.find((m) => m.id === 'suno')?.invertDark, false);
      }
    }
  }
});
