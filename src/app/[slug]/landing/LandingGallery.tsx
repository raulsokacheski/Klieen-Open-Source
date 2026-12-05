import Image from 'next/image'
import type { LandingGalleryItem } from '@/lib/landing-types'

interface Props {
  gallery: {
    kicker: string | null
    title: string | null
    subtitle: string | null
  }
  items: LandingGalleryItem[]
}

export function LandingGallery({ gallery, items }: Props) {
  if (items.length === 0) return null

  const kicker = gallery.kicker?.trim() ?? ''
  const title = gallery.title?.trim() ?? ''
  const subtitle = gallery.subtitle?.trim() ?? ''

  return (
    <section className="lp-section" id="galeria" data-section-key="galeria">
      <div className="lp-container">
        <div className="text-center mb-10">
          {kicker ? <span className="lp-kicker">{kicker}</span> : null}
          {title ? <h2 className="lp-title">{title}</h2> : null}
          {subtitle && <p className="lp-subtitle mx-auto">{subtitle}</p>}
        </div>
      </div>
      <div
        className={`lp-gallery-track lp-container${items.length <= 3 ? ' lp-gallery-track--center' : ''}`}
        role="list"
      >
        {items.map((item) => (
          <figure key={item.id} className="lp-gallery-item" role="listitem">
            <Image
              src={item.image_url}
              alt={item.label || item.alt_text || 'Foto'}
              fill
              sizes="(max-width: 640px) 80vw, 360px"
              className="object-cover"
              unoptimized
            />
            {item.label && (
              <figcaption className="lp-gallery-overlay">{item.label}</figcaption>
            )}
          </figure>
        ))}
      </div>
    </section>
  )
}
