'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

const INITIAL_ROWS = 2;

function getEffectsGridColumns() {
  if (typeof window === 'undefined') return 8;
  if (window.innerWidth <= 760) return 2;
  if (window.innerWidth <= 900) return 4;
  if (window.innerWidth <= 1180) return 6;
  return 8;
}

function EffectArtwork({ effect }) {
  const videoRef = useRef(null);
  const [videoIsNear, setVideoIsNear] = useState(false);

  useEffect(() => {
    if (effect.previewType !== 'video') return undefined;

    const video = videoRef.current;
    if (!video || !('IntersectionObserver' in window)) {
      setVideoIsNear(true);
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVideoIsNear(true);
        observer.disconnect();
      }
    }, { rootMargin: '120px' });

    observer.observe(video);
    return () => observer.disconnect();
  }, [effect.previewType]);

  if (effect.previewType === 'video') {
    return (
      <video
        ref={videoRef}
        className="ff-home-effects-image"
        src={videoIsNear ? effect.previewUrl : undefined}
        muted
        loop
        autoPlay={videoIsNear}
        playsInline
        preload="none"
        aria-hidden="true"
      />
    );
  }

  // Effect previews are external catalog thumbnails; native lazy loading keeps the full catalog light.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="ff-home-effects-image" src={effect.previewUrl} alt="" loading="lazy" decoding="async" />;
}

function EffectGroup({ group, columns, href, groupCountLabel, showMoreLabel, showLessLabel, idPrefix }) {
  const [expanded, setExpanded] = useState(false);
  const collapsedLimit = columns * INITIAL_ROWS;
  const hasOverflow = group.effects.length > collapsedLimit;
  const visibleEffects = !expanded && hasOverflow
    ? group.effects.slice(0, Math.max(1, collapsedLimit - 1))
    : group.effects;
  const remainingCount = group.effects.length - visibleEffects.length;

  return (
    <section className="ff-home-effects-group" aria-labelledby={`${idPrefix}-group-${group.id}`}>
      <div className="ff-home-effects-group-head">
        <div className="ff-home-effects-group-title">
          <h3 className="ff-home-display" id={`${idPrefix}-group-${group.id}`}>{group.title}</h3>
          <span className="ff-home-effects-group-count">{groupCountLabel.replace('{count}', String(group.effects.length))}</span>
        </div>
      </div>
      <div className="ff-home-effects-grid" role="list" aria-label={group.title}>
        {visibleEffects.map((effect) => {
          const targetGroupId = effect.groupId || group.id;
          return (
            <Link
              className="ff-home-effects-card"
              href={`${href}?effectGroup=${encodeURIComponent(targetGroupId)}&effect=${encodeURIComponent(effect.apiName)}`}
              key={`${targetGroupId}:${effect.apiName}`}
              aria-label={`${effect.name} — ${group.title}`}
              role="listitem"
            >
              <div className="ff-home-effects-art"><EffectArtwork effect={effect} /></div>
              <span>{effect.name}</span>
            </Link>
          );
        })}
        {hasOverflow && (
          <button
            type="button"
            className="ff-home-effects-card ff-home-effects-toggle-card"
            aria-expanded={expanded}
            aria-label={`${expanded ? showLessLabel : showMoreLabel} — ${group.title}`}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <div className="ff-home-effects-art ff-home-effects-toggle-art">
              <span className="ff-home-effects-toggle-count">{expanded ? '−' : `+${remainingCount}`}</span>
              <span className="ff-home-effects-toggle-sub">{expanded ? showLessLabel : showMoreLabel}</span>
            </div>
            <span>{expanded ? showLessLabel : showMoreLabel}</span>
          </button>
        )}
      </div>
    </section>
  );
}

export default function HomeEffectsGrid({
  groups,
  title,
  subtitle,
  countLabel,
  tryIt,
  groupCountLabel,
  showMoreLabel = 'Show more',
  showLessLabel = 'Show less',
  href,
  idPrefix = 'ff-home-effects',
}) {
  const [columns, setColumns] = useState(8);

  useEffect(() => {
    const syncColumns = () => setColumns(getEffectsGridColumns());
    syncColumns();
    window.addEventListener('resize', syncColumns);
    return () => window.removeEventListener('resize', syncColumns);
  }, []);

  return (
    <section className="ff-home-effects-section" aria-labelledby={`${idPrefix}-title`}>
      <div className="ff-home-sec-head ff-home-effects-head">
        <div>
          <div className="ff-home-effects-title-line">
            <h2 className="ff-home-display" id={`${idPrefix}-title`}>{title}</h2>
            <span className="ff-home-effects-count">{countLabel}</span>
          </div>
          <p>{subtitle}</p>
        </div>
        <Link className="ff-home-pill-link" href={href}>{tryIt}</Link>
      </div>
      <div className="ff-home-effects-groups">
        {groups.map((group) => (
          <EffectGroup
            key={group.id}
            group={group}
            columns={columns}
            href={href}
            groupCountLabel={groupCountLabel}
            showMoreLabel={showMoreLabel}
            showLessLabel={showLessLabel}
            idPrefix={idPrefix}
          />
        ))}
      </div>
    </section>
  );
}
