import Image from 'next/image';
import Link from 'next/link';

const MIXED_MEDIA_LOOKS = [
  { id: 'anime', name: 'Anime' },
  { id: 'claymation', name: 'Claymation' },
  { id: 'watercolor', name: 'Watercolor' },
  { id: 'comic-book', name: 'Comic book' },
  { id: 'oil-painting', name: 'Oil painting' },
  { id: 'brick-toy', name: 'Brick toy' },
  { id: 'cyberpunk', name: 'Cyberpunk' },
  { id: 'paper-cutout', name: 'Paper cutout' },
  { id: 'pencil-sketch', name: 'Pencil sketch' },
  { id: 'film-noir', name: 'Film noir' },
  { id: 'ukiyo-e', name: 'Ukiyo-e' },
  { id: 'stained-glass', name: 'Stained glass' },
  { id: 'low-poly-3d', name: 'Low-poly 3D' },
  { id: 'charcoal', name: 'Charcoal' },
  { id: 'pop-art', name: 'Pop art' },
  { id: 'felt-toy', name: 'Felt toy' },
];

export default function HomeMixedMediaGallery({ title, subtitle, countTemplate, href, tryIt }) {
  const countLabel = countTemplate.replace('{count}', String(MIXED_MEDIA_LOOKS.length));

  return (
    <section className="ff-home-effects-section" aria-labelledby="ff-home-mixed-media-title">
      <div className="ff-home-sec-head ff-home-effects-head">
        <div>
          <div className="ff-home-effects-title-line">
            <h2 className="ff-home-display" id="ff-home-mixed-media-title">{title}</h2>
            <span className="ff-home-effects-count">{countLabel}</span>
          </div>
          <p>{subtitle}</p>
        </div>
        {href && tryIt ? (
          <Link className="ff-home-pill-link" href={href}>{tryIt}</Link>
        ) : null}
      </div>

      <div className="ff-home-effects-grid" role="list" aria-label={title}>
        {MIXED_MEDIA_LOOKS.map((look) => {
          const cardContent = (
            <>
              <div className="ff-home-effects-art">
                <Image
                  src={`/assets/home/mixed-media/${look.id}.png`}
                  alt={look.name}
                  fill
                  sizes="(max-width: 760px) 50vw, (max-width: 900px) 25vw, (max-width: 1180px) 16vw, 12.5vw"
                  className="ff-home-effects-image object-[38%_center]"
                />
              </div>
              <span>{look.name}</span>
            </>
          );

          return href ? (
            <Link
              key={look.id}
              href={`${href}?look=${encodeURIComponent(look.id)}`}
              className="ff-home-effects-card"
              aria-label={`${look.name} — ${title}`}
              role="listitem"
            >
              {cardContent}
            </Link>
          ) : (
            <figure key={look.id} className="ff-home-effects-card m-0" role="listitem">
              {cardContent}
            </figure>
          );
        })}
      </div>
    </section>
  );
}
