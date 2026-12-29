'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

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

function EffectGroup({ group, href, groupCountLabel }) {
  return (
    <section className="ff-home-effects-group" aria-labelledby={`ff-home-effects-group-${group.id}`}>
      <div className="ff-home-effects-group-head">
        <div className="ff-home-effects-group-title">
          <h3 className="ff-home-display" id={`ff-home-effects-group-${group.id}`}>{group.title}</h3>
          <span className="ff-home-effects-group-count">{groupCountLabel.replace('{count}', String(group.effects.length))}</span>
        </div>
      </div>
      <div className="ff-home-effects-grid" role="list" aria-label={group.title}>
        {group.effects.map((effect) => (
          <Link
            className="ff-home-effects-card"
            href={`${href}?effectGroup=${encodeURIComponent(group.id)}&effect=${encodeURIComponent(effect.apiName)}`}
            key={`${group.id}:${effect.apiName}`}
            aria-label={`${effect.name} — ${group.title}`}
            role="listitem"
          >
            <div className="ff-home-effects-art"><EffectArtwork effect={effect} /></div>
            <span>{effect.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function HomeEffectsGrid({ groups, title, subtitle, countLabel, tryIt, groupCountLabel, href }) {
  return (
    <section className="ff-home-effects-section" aria-labelledby="ff-home-effects-title">
      <div className="ff-home-sec-head ff-home-effects-head">
        <div>
          <div className="ff-home-effects-title-line">
            <h2 className="ff-home-display" id="ff-home-effects-title">{title}</h2>
            <span className="ff-home-effects-count">{countLabel}</span>
          </div>
          <p>{subtitle}</p>
        </div>
        <Link className="ff-home-pill-link" href={href}>{tryIt}</Link>
      </div>
      <div className="ff-home-effects-groups">
        {groups.map((group) => (
          <EffectGroup key={group.id} group={group} href={href} groupCountLabel={groupCountLabel} />
        ))}
      </div>
    </section>
  );
}
