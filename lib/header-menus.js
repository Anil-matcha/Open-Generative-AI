import { HOME_THUMBNAILS } from './home-thumbnails.js';

export const HEADER_MENU_TIMINGS = {
  openMs: 90,
  closeMs: 180,
  aimMs: 450,
};

export const HEADER_MENU_KEYS = ['image', 'video', 'audio'];

/** Whether (px, py) lies inside triangle a-b-c regardless of winding order. */
export function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

/**
 * Whether a pointer at (x, y) leaving a top-bar trigger at `aim` is still heading
 * toward the open mega-menu rect `r`. Gives diagonal mouse movement an aim cone.
 */
export function towardPanel(aim, x, y, r) {
  if (!aim || !r) return false;
  if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
  if (aim.x < r.left) return inTriangle(x, y, aim.x, aim.y, r.right, r.top, r.left, r.bottom);
  if (aim.x > r.right) return inTriangle(x, y, aim.x, aim.y, r.left, r.top, r.right, r.bottom);
  return inTriangle(x, y, aim.x, aim.y, r.left, r.top, r.right, r.top);
}

const HEADER_MENUS = {
  image: {
    groups: [
      {
        id: 'studios',
        items: [
          {
            id: 'image',
            tabId: 'image',
            thumb: HOME_THUMBNAILS.image,
            tag: 'featured',
          },
          {
            id: 'styles',
            tabId: 'styles',
            thumb: '/assets/styles/soft-watercolor.jpg',
            tag: 'new',
          },
          {
            id: 'layers',
            tabId: 'layers',
            thumb: HOME_THUMBNAILS.layers,
          },
          {
            id: 'cinema',
            tabId: 'cinema',
            thumb: HOME_THUMBNAILS.cinema,
          },
          {
            id: 'ai-influencer',
            tabId: 'ai-influencer',
            thumb: HOME_THUMBNAILS.influencer,
            tag: 'new',
          },
          {
            id: 'image-effects',
            tabId: 'image-effects',
            thumb: 'https://cdn.muapi.ai/vadoo/Cyberpunk.avif',
          },
          {
            id: 'design-agent',
            tabId: 'design-agent',
            thumb: HOME_THUMBNAILS.design,
          },
        ],
      },
      {
        id: 'photoTools',
        items: [
          {
            id: 'effect-linkedin',
            tabId: 'image-effects',
            query: { effectGroup: 'photo-pack', effect: 'LinkedIn' },
            thumb: 'https://cdn.muapi.ai/vadoo/6bf418d88e2f44c6a2e7696ad572cf25.avif',
          },
          {
            id: 'effect-lighting',
            tabId: 'image-effects',
            query: { effectGroup: 'portrait-stylist', effect: 'Cinematic Lighting' },
            thumb: 'https://cdn.muapi.ai/vadoo/4e759662996c4025a91915b6a61141ab.avif',
          },
          {
            id: 'effect-background',
            tabId: 'image-effects',
            query: { effectGroup: 'flux-kontext-effects', effect: 'Background Change' },
            thumb: 'https://cdn.muapi.ai/vadoo/background_change.avif',
          },
          {
            id: 'effect-face-enhance',
            tabId: 'image-effects',
            query: { effectGroup: 'flux-kontext-effects', effect: 'Face Enhancement' },
            thumb: 'https://cdn.muapi.ai/vadoo/face_enhancement.avif',
          },
          {
            id: 'effect-color-grade',
            tabId: 'image-effects',
            query: { effectGroup: 'flux-kontext-effects', effect: 'Color Correction' },
            thumb: 'https://cdn.muapi.ai/vadoo/color_correction.avif',
          },
        ],
      },
      {
        id: 'artisticStyles',
        items: [
          {
            id: 'effect-cartoonify',
            tabId: 'image-effects',
            query: { effectGroup: 'flux-kontext-effects', effect: 'Cartoonify' },
            thumb: 'https://cdn.muapi.ai/vadoo/cartoonify.avif',
          },
          {
            id: 'effect-cyberpunk',
            tabId: 'image-effects',
            query: { effectGroup: 'image-effects', effect: 'Cyberpunk' },
            thumb: 'https://cdn.muapi.ai/vadoo/Cyberpunk.avif',
          },
          {
            id: 'effect-comic',
            tabId: 'image-effects',
            query: { effectGroup: 'image-effects', effect: 'American Comic Style' },
            thumb: 'https://cdn.muapi.ai/vadoo/american-comic-style.avif',
          },
          {
            id: 'effect-polaroid',
            tabId: 'image-effects',
            query: { effectGroup: 'image-effects', effect: 'Felt 3D Polaroid' },
            thumb: 'https://cdn.muapi.ai/vadoo/felt-3d-polaroid.avif',
          },
        ],
      },
    ],
    models: [
      {
        id: 'flux2',
        tabId: 'image',
        name: 'FLUX.2 & Kontext',
        logo: 'https://cdn.muapi.ai/models/bfl.png',
        invertDark: true,
        badge: 'Black Forest Labs',
      },
      {
        id: 'nano-banana',
        tabId: 'image',
        name: 'Nano Banana 2.1',
        logo: 'https://cdn.muapi.ai/models/gemini.png',
        badge: 'Google',
      },
      {
        id: 'gpt-image',
        tabId: 'image',
        name: 'GPT Image 1.5',
        logo: 'https://cdn.muapi.ai/models/openai.png',
        invertDark: true,
        badge: 'OpenAI',
      },
      {
        id: 'seedream',
        tabId: 'image',
        name: 'Seedream 4',
        logo: 'https://cdn.muapi.ai/models/bytedance.png',
        badge: 'ByteDance',
      },
      {
        id: 'ideogram',
        tabId: 'image',
        name: 'Ideogram v3',
        logo: 'https://cdn.muapi.ai/models/ideogram.png',
        invertDark: true,
        badge: 'Ideogram',
      },
      {
        id: 'qwen-image',
        tabId: 'image',
        name: 'Qwen Image',
        logo: 'https://cdn.muapi.ai/models/alibaba.png',
        badge: 'Alibaba',
      },
    ],
  },
  video: {
    groups: [
      {
        id: 'studios',
        items: [
          {
            id: 'video',
            tabId: 'video',
            thumb: HOME_THUMBNAILS.video,
            tag: 'featured',
          },
          {
            id: 'effects',
            tabId: 'effects',
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/360+Rotation.webp',
          },
          {
            id: 'mixed-media',
            tabId: 'mixed-media',
            thumb: '/assets/home/mixed-media/anime.png',
            tag: 'new',
          },
          {
            id: 'lipsync',
            tabId: 'lipsync',
            thumb: HOME_THUMBNAILS.lipsync,
          },
          {
            id: 'clipping',
            tabId: 'clipping',
            thumb: HOME_THUMBNAILS.clipping,
          },
          {
            id: 'motion-control',
            tabId: 'motion-control',
            thumb: HOME_THUMBNAILS.motion,
          },
          {
            id: 'vibe-motion',
            tabId: 'vibe-motion',
            thumb: HOME_THUMBNAILS.vibe,
            tag: 'new',
          },
          {
            id: 'marketing',
            tabId: 'marketing',
            thumb: HOME_THUMBNAILS.marketing,
          },
          {
            id: 'body-swap',
            tabId: 'body-swap',
            thumb: HOME_THUMBNAILS.body,
          },
        ],
      },
      {
        id: 'motionCamera',
        items: [
          {
            id: 'vfx-orbit',
            tabId: 'effects',
            query: { effectGroup: 'motion-controls', effect: '360 Orbit' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/360+Orbit.webp',
          },
          {
            id: 'vfx-arc-shot',
            tabId: 'effects',
            query: { effectGroup: 'motion-controls', effect: 'Arc Shot' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/Arc.webp',
          },
          {
            id: 'vfx-crash-zoom',
            tabId: 'effects',
            query: { effectGroup: 'motion-controls', effect: 'Crash Zoom In' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/Crash+Zoom+In.webp',
          },
          {
            id: 'vfx-car-chase',
            tabId: 'effects',
            query: { effectGroup: 'motion-controls', effect: 'Car Chase' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/Car+Chasing.webp',
          },
        ],
      },
      {
        id: 'vfxEffects',
        items: [
          {
            id: 'vfx-360-rotation',
            tabId: 'effects',
            query: { effectGroup: 'ai-video-effects', effect: '360 Rotation' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/360+Rotation.webp',
          },
          {
            id: 'vfx-building-explosion',
            tabId: 'effects',
            query: { effectGroup: 'vfx', effect: 'Building Explosion' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/Building+Explosion.webp',
          },
          {
            id: 'vfx-disintegration',
            tabId: 'effects',
            query: { effectGroup: 'vfx', effect: 'Disintegration' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/Disintegration.webp',
          },
          {
            id: 'vfx-flying',
            tabId: 'effects',
            query: { effectGroup: 'vfx', effect: 'Flying' },
            thumb: 'https://d3adwkbyhxyrtq.cloudfront.net/motioncontrols/Flying.webp',
          },
        ],
      },
    ],
    models: [
      {
        id: 'seedance',
        tabId: 'video',
        name: 'Seedance 2.5',
        logo: 'https://cdn.muapi.ai/models/bytedance.png',
        badge: 'ByteDance',
      },
      {
        id: 'kling',
        tabId: 'video',
        name: 'Kling 3.0 Pro',
        logo: 'https://cdn.muapi.ai/models/kling.png',
        badge: 'Kling AI',
      },
      {
        id: 'veo',
        tabId: 'video',
        name: 'Veo 3.1',
        logo: 'https://cdn.muapi.ai/models/gemini.png',
        badge: 'Google',
      },
      {
        id: 'sora',
        tabId: 'video',
        name: 'Sora 2',
        logo: 'https://cdn.muapi.ai/models/openai.png',
        invertDark: true,
        badge: 'OpenAI',
      },
      {
        id: 'wan',
        tabId: 'body-swap',
        name: 'Wan 2.2 Animate',
        logo: 'https://cdn.muapi.ai/models/alibaba.png',
        badge: 'Alibaba',
      },
      {
        id: 'runway',
        tabId: 'body-swap',
        name: 'Runway Act Two',
        logo: 'https://cdn.muapi.ai/models/runway.png',
        invertDark: true,
        badge: 'Runway',
      },
      {
        id: 'minimax',
        tabId: 'video',
        name: 'MiniMax Hailuo',
        logo: 'https://cdn.muapi.ai/models/minimax.png',
        badge: 'MiniMax',
      },
    ],
  },
  audio: {
    groups: [
      {
        id: null,
        items: [
          {
            id: 'audio',
            tabId: 'audio',
            thumb: HOME_THUMBNAILS.audio,
            tag: 'featured',
          },
          {
            id: 'audio-music',
            tabId: 'audio',
            thumb: HOME_THUMBNAILS.audio,
          },
          {
            id: 'audio-sfx',
            tabId: 'audio',
            thumb: HOME_THUMBNAILS.audio,
          },
          {
            id: 'audio-speech',
            tabId: 'audio',
            thumb: HOME_THUMBNAILS.audio,
          },
          {
            id: 'audio-clone',
            tabId: 'audio',
            thumb: HOME_THUMBNAILS.audio,
          },
        ],
      },
    ],
    models: [
      {
        id: 'suno',
        tabId: 'audio',
        name: 'Suno Music & Vocals',
        logo: 'https://cdn.muapi.ai/models/suno.png',
        badge: 'Suno',
      },
      {
        id: 'minimax-audio',
        tabId: 'audio',
        name: 'MiniMax Music & Speech',
        logo: 'https://cdn.muapi.ai/models/minimax.png',
        badge: 'MiniMax',
      },
      {
        id: 'lyria',
        tabId: 'audio',
        name: 'Lyria 3 Pro',
        logo: 'https://cdn.muapi.ai/models/gemini.png',
        badge: 'Google',
      },
      {
        id: 'elevenlabs',
        tabId: 'audio',
        name: 'ElevenLabs v4',
        logo: 'https://cdn.muapi.ai/models/elevenlabs-v1.png',
        invertDark: true,
        badge: 'ElevenLabs',
      },
    ],
  },
};

export function buildMenuItemHref(baseHref, query) {
  if (!query || Object.keys(query).length === 0) return baseHref;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      search.set(key, String(value));
    }
  }
  const serialized = search.toString();
  return serialized ? `${baseHref}?${serialized}` : baseHref;
}

export function getHeaderMenuData(studioKey, { copy, buildStudioHref }) {
  const config = HEADER_MENUS[studioKey];
  if (!config) return null;

  const menuCopy = copy?.home?.megaMenu || {};
  const itemCopy = menuCopy.items || {};
  const modelCopy = menuCopy.models || {};
  const groupCopy = menuCopy.groups || {};
  const tabs = copy?.tabs || {};

  const groups = config.groups.map((group) => ({
    id: group.id || 'default',
    label: group.id ? groupCopy[group.id] || group.id : null,
    items: group.items.map((item) => {
      const translated = itemCopy[item.id] || {};
      const href = buildStudioHref(item.tabId);
      return {
        id: item.id,
        tabId: item.tabId,
        href: buildMenuItemHref(href, item.query),
        title: translated.title || tabs[item.tabId] || item.id,
        description: translated.description || '',
        thumb: item.thumb,
        tag: item.tag || null,
      };
    }),
  }));

  const models = config.models.map((model) => ({
    id: model.id,
    tabId: model.tabId,
    href: buildStudioHref(model.tabId),
    name: model.name,
    logo: model.logo,
    invertDark: Boolean(model.invertDark),
    badge: model.badge,
    note: modelCopy[model.id] || '',
  }));

  const featureCount = groups.reduce((total, group) => total + group.items.length, 0);

  return {
    studioKey,
    featuresLabel: menuCopy.featuresLabel || 'Features',
    modelsLabel: menuCopy.modelsLabel || 'Models',
    countText: (menuCopy.toolsCount || '{count} tools').replace('{count}', String(featureCount)),
    tagLabels: menuCopy.tags || { featured: 'Featured', new: 'New' },
    groups,
    models,
  };
}
