import Image from 'next/image';
import Link from 'next/link';
import {
  LuArrowRight,
  LuAudioLines,
  LuClapperboard,
  LuGrid2X2,
  LuImage,
  LuScissors,
  LuSparkles,
  LuVideo,
  LuWorkflow,
} from 'react-icons/lu';
import { getCommonCopy, localizeStudioPath } from '@/lib/locales';
import { HOME_THUMBNAILS } from '@/lib/home-thumbnails';
import { imageEffectDisplayGroups } from '../packages/studio/src/imageEffectCatalog.js';
import { videoEffectGroups } from '../packages/studio/src/videoEffectCatalog.js';
import HomeFeaturedCarousel from './HomeHeroRow';
import HomeEffectsGrid from './HomeEffectsGrid';
import HomeMixedMediaGallery from './HomeMixedMediaGallery';

const QUICK_LINKS = [
  { id: 'image', icon: 'image', description: 'images' },
  { id: 'video', icon: 'video', description: 'video' },
  { id: 'audio', icon: 'audio', description: 'audio' },
  { id: 'cinema', icon: 'cinema', description: 'cinema' },
  { id: 'clipping', icon: 'clipping', description: 'clipping' },
  { id: 'workflows', icon: 'workflow', description: 'agents' },
];

const GALLERY_ITEMS = [
  { id: 'image', art: 'image', shape: 'tall' },
  { id: 'video', art: 'video', shape: 'wide' },
  { id: 'layers', art: 'layers', shape: 'square' },
  { id: 'cinema', art: 'cinema', shape: 'tall' },
  { id: 'audio', art: 'audio', shape: 'square' },
  { id: 'clipping', art: 'clipping', shape: 'wide' },
  { id: 'motion-control', art: 'motion', shape: 'tall' },
  { id: 'vibe-motion', art: 'vibe', shape: 'square' },
  { id: 'lipsync', art: 'lipsync', shape: 'wide' },
  { id: 'body-swap', art: 'body', shape: 'square' },
  { id: 'marketing', art: 'marketing', shape: 'tall' },
  { id: 'workflows', art: 'workflow', shape: 'wide' },
  { id: 'agents', art: 'agent', shape: 'square' },
  { id: 'design-agent', art: 'design', shape: 'tall' },
  { id: 'ai-influencer', art: 'influencer', shape: 'square' },
  { id: 'apps', art: 'apps', shape: 'wide' },
];

const INFLUENCER_EXAMPLES = ['human', 'elf', 'amphibian', 'reptile', 'crocodile', 'mantis', 'bee', 'octopus'];

const ICONS = {
  image: LuImage,
  video: LuVideo,
  audio: LuAudioLines,
  workflow: LuWorkflow,
  cinema: LuClapperboard,
  clipping: LuScissors,
  spark: LuSparkles,
  arrow: LuArrowRight,
  app: LuGrid2X2,
};

function Glyph({ name, size = 18 }) {
  const Icon = ICONS[name] || LuSparkles;
  return <Icon className="ff-home-icon" size={size} strokeWidth={1.8} aria-hidden="true" focusable="false" />;
}

function GalleryArtwork({ art, label }) {
  return <Image className={`ff-home-art-img ff-home-art-img-${art}`} src={HOME_THUMBNAILS[art]} alt={label} fill sizes="(max-width: 760px) 50vw, 22vw" />;
}

function InfluencerArtwork({ character, label }) {
  return <Image className="ff-home-influencer-image" src={`/assets/home/influencer-characters/${character}.webp`} alt={label} fill sizes="(max-width: 520px) 50vw, (max-width: 900px) 25vw, 13vw" />;
}

export default function HomeLanding({ locale = 'en' }) {
  const copy = getCommonCopy(locale);
  const home = copy.home;

  const tiles = QUICK_LINKS.map((item) => {
    const description = item.description === 'cinema' || item.description === 'clipping'
      ? home.spotlights[item.description].description
      : home.categoryDescriptions[item.description];
    return { ...item, label: copy.tabs[item.id], description, href: localizeStudioPath(locale, item.id) };
  });

  const heroCategories = {
    image: 'images',
    video: 'video',
    layers: 'images',
    cinema: 'images',
    audio: 'audio',
    clipping: 'video',
    'motion-control': 'video',
    'vibe-motion': 'video',
    lipsync: 'video',
    'body-swap': 'video',
    marketing: 'agents',
    workflows: 'agents',
    agents: 'agents',
    'design-agent': 'agents',
    'ai-influencer': 'images',
    apps: 'agents',
  };
  const heroCopy = {
    image: home.slides.image,
    video: home.slides.video,
    cinema: home.spotlights.cinema,
    clipping: home.spotlights.clipping,
    workflows: home.slides.workflow,
  };
  const heroItems = GALLERY_ITEMS.map((item) => {
    const category = heroCategories[item.id];
    const featureCopy = heroCopy[item.id];
    return {
      ...item,
      label: copy.categories[category === 'agents' ? 'agents-automation' : category],
      title: featureCopy?.title || copy.tabs[item.id],
      description: featureCopy?.description || home.categoryDescriptions[category],
      alt: featureCopy?.alt || copy.tabs[item.id],
      href: localizeStudioPath(locale, item.id),
    };
  });

  const galleryItems = GALLERY_ITEMS.map((item) => ({ ...item, label: copy.tabs[item.id], href: localizeStudioPath(locale, item.id) }));
  const influencerItems = INFLUENCER_EXAMPLES.map((character) => ({
    character,
    label: home.influencerCharacters[character],
    href: localizeStudioPath(locale, 'ai-influencer'),
  }));
  const imageEffects = imageEffectDisplayGroups.map((group) => ({
    ...group,
    title: home.imageEffectGroupTitles[group.id] || group.title,
    effects: group.effects.filter((effect) => effect.previewUrl),
  }));
  const imageEffectCount = imageEffects.reduce((count, group) => count + group.effects.length, 0);
  const effectGroups = videoEffectGroups.map((group) => ({
    ...group,
    title: home.effectGroupTitles[group.id] || group.title,
    effects: group.effects.filter((effect) => effect.previewUrl),
  }));
  const effectCount = effectGroups.reduce((count, group) => count + group.effects.length, 0);
  const steps = [home.steps.choose, home.steps.direct, home.steps.create];
  const stepIcons = ['app', 'spark', 'arrow'];

  return (
    <main className={`ff-home${locale === 'ar' ? ' ff-home-rtl' : ''}`} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div className="ff-home-page">
        <HomeFeaturedCarousel slides={heroItems} copy={home} locale={locale} />

        <section className="ff-home-promo" aria-label={home.navExplore}>
          <div className="ff-home-promo-lead">
            <h1 className="ff-home-display">{home.headlineStart} <em>{home.headlineEmphasis}</em></h1>
            <p>{home.intro}</p>
            <div className="ff-home-promo-actions">
              <Link className="ff-home-btn ff-home-btn-lime" href={localizeStudioPath(locale, 'image')}><Glyph name="spark" size={16} />{home.startCreating}</Link>
              <Link className="ff-home-btn ff-home-btn-ghost" href={localizeStudioPath(locale, 'apps')}>{home.browseTools}</Link>
            </div>
          </div>
          <div className="ff-home-tiles6">
            {tiles.map((tile) => (
              <Link className="ff-home-tile6" href={tile.href} key={tile.id}>
                <span className="ff-home-tile-icon"><Glyph name={tile.icon} size={19} /></span>
                <span className="ff-home-tile-title">{tile.label}</span>
                <p>{tile.description}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="ff-home-influencer-section" aria-labelledby="ff-home-influencer-title">
          <div className="ff-home-sec-head ff-home-influencer-head">
            <div>
              <h2 className="ff-home-display" id="ff-home-influencer-title">{home.influencerTitle}</h2>
              <p>{home.influencerSubtitle}</p>
            </div>
            <Link className="ff-home-pill-link" href={localizeStudioPath(locale, 'ai-influencer')}>
              {home.tryIt}<Glyph name="arrow" size={15} />
            </Link>
          </div>
          <div className="ff-home-influencer-grid">
            {influencerItems.map((item) => (
              <Link className="ff-home-influencer-card" href={item.href} key={item.character} aria-label={`${item.label} — ${home.tryIt}`}>
                <div className="ff-home-influencer-art">
                  <InfluencerArtwork character={item.character} label={item.label} />
                </div>
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </section>

        <HomeEffectsGrid
          groups={imageEffects}
          title={home.imageEffectsTitle}
          subtitle={home.imageEffectsSubtitle}
          countLabel={home.imageEffectsCount.replace('{count}', String(imageEffectCount))}
          tryIt={home.tryIt}
          groupCountLabel={home.imageEffectGroupCount}
          showMoreLabel={home.effectsShowMore}
          showLessLabel={home.effectsShowLess}
          href={localizeStudioPath(locale, 'image-effects')}
          idPrefix="ff-home-image-effects"
        />

        <HomeEffectsGrid
          groups={effectGroups}
          title={home.effectsTitle}
          subtitle={home.effectsSubtitle}
          countLabel={home.effectsCount.replace('{count}', String(effectCount))}
          tryIt={home.tryIt}
          groupCountLabel={home.effectGroupCount}
          showMoreLabel={home.effectsShowMore}
          showLessLabel={home.effectsShowLess}
          href={localizeStudioPath(locale, 'effects')}
        />

        <HomeMixedMediaGallery
          title={home.mixedMediaTitle}
          subtitle={home.mixedMediaSubtitle}
          countTemplate={home.mixedMediaCount}
          href={localizeStudioPath(locale, 'mixed-media')}
          tryIt={home.tryIt}
        />

        <section className="ff-home-gallery" aria-labelledby="ff-home-gallery-title">
          <div className="ff-home-sec-head">
            <div>
              <h2 className="ff-home-display" id="ff-home-gallery-title">{home.madeInOpenGen}</h2>
              <p>{home.gallerySubtitle}</p>
            </div>
            <Link className="ff-home-pill-link" href={localizeStudioPath(locale, 'apps')}>
              {home.browseTools}<Glyph name="arrow" size={15} />
            </Link>
          </div>
          <div className="ff-home-masonry">
            {galleryItems.map((item) => (
              <Link className="ff-home-m-item" href={item.href} key={item.id} aria-label={`${item.label} — ${home.openStudio}`}>
                <div className={`ff-home-gallery-art ff-home-gallery-${item.shape} ff-home-gallery-art-${item.art}`}>
                  <GalleryArtwork art={item.art} label={item.label} />
                </div>
                <div className="ff-home-m-cap" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
                  <span>{item.label}</span>
                  <span className="ff-home-tag ff-home-tag-dark">{home.openStudio}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="ff-home-how-section" aria-labelledby="ff-home-how-title">
          <div className="ff-home-sec-head ff-home-how-head">
            <div>
              <h2 className="ff-home-display" id="ff-home-how-title">{home.howTitle}</h2>
              <p>{home.howSubtitle}</p>
            </div>
          </div>
          <div className="ff-home-how">
            {steps.map((step, index) => (
              <article key={step.title}>
                <span className="ff-home-step-number">0{index + 1}</span>
                <span className="ff-home-step-icon"><Glyph name={stepIcons[index]} size={18} /></span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
