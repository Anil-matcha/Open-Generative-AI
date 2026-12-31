'use client';

import Image from 'next/image';
import Link from 'next/link';
import { HOME_THUMBNAILS } from '../lib/home-thumbnails';
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu';
import { useEffect, useRef, useState } from 'react';

function Arrow({ direction }) {
  const Icon = direction === 'previous' ? LuChevronLeft : LuChevronRight;
  return <Icon size={19} strokeWidth={1.8} aria-hidden="true" focusable="false" />;
}

function Artwork({ slide }) {
  return <Image className={`ff-home-hero-image ff-home-hero-image-${slide.art}`} src={HOME_THUMBNAILS[slide.art]} alt={slide.alt || ''} fill sizes="(max-width: 760px) 84vw, 32vw" />;
}

export default function HomeHeroRow({ slides, copy, locale }) {
  const rowRef = useRef(null);
  const [canPrevious, setCanPrevious] = useState(false);
  const [canNext, setCanNext] = useState(true);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return undefined;
    const updateArrows = () => {
      setCanPrevious(row.scrollLeft > 8);
      setCanNext(row.scrollLeft + row.clientWidth < row.scrollWidth - 8);
    };
    updateArrows();
    row.addEventListener('scroll', updateArrows, { passive: true });
    window.addEventListener('resize', updateArrows);
    return () => {
      row.removeEventListener('scroll', updateArrows);
      window.removeEventListener('resize', updateArrows);
    };
  }, [slides.length]);

  const scroll = (direction) => rowRef.current?.scrollBy({ left: direction * rowRef.current.clientWidth * 0.66, behavior: 'smooth' });

  return (
    <div className="ff-home-hero-wrap">
      <div className="ff-home-hero-row" ref={rowRef} dir="ltr" aria-label={copy.carouselLabel}>
        {slides.map((slide) => (
          <Link className={`ff-home-hero-card ff-home-hero-card-${slide.art}`} href={slide.href} key={slide.id} aria-label={`${slide.label}: ${slide.title}`}>
            <div className="ff-home-hero-media"><Artwork slide={slide} /></div>
            <div className="ff-home-hero-copy" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
              <span className="ff-home-tag">{slide.label}</span>
              <h2 className="ff-home-display">{slide.title}</h2>
              <p>{slide.description}</p>
            </div>
          </Link>
        ))}
      </div>
      <button className="ff-home-hero-nav ff-home-hero-prev" type="button" aria-label={copy.previous} onClick={() => scroll(-1)} hidden={!canPrevious}><Arrow direction="previous" /></button>
      <button className="ff-home-hero-nav ff-home-hero-next" type="button" aria-label={copy.next} onClick={() => scroll(1)} hidden={!canNext}><Arrow direction="next" /></button>
    </div>
  );
}
