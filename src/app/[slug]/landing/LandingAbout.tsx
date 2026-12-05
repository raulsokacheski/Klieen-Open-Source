import Image from 'next/image'
import { landingDisplayImageUrl } from '@/lib/safeMediaUrl'

interface Props {
  about: {
    kicker: string | null
    title: string | null
    text: string | null
    text2: string | null
    image_url: string | null
  }
  fallbackDescription: string | null
  fallbackImageUrl: string | null
}

export function LandingAbout({ about, fallbackDescription, fallbackImageUrl }: Props) {
  const kicker = about.kicker?.trim() ?? ''
  const title = about.title?.trim() ?? ''
  const text = about.text?.trim() || fallbackDescription?.trim() || ''
  const text2 = about.text2?.trim() || ''
  const primaryRaw = about.image_url?.trim()
  const fallbackRaw = fallbackImageUrl?.trim()
  const imageUrl =
    (primaryRaw ? landingDisplayImageUrl(primaryRaw) : null) ??
    (fallbackRaw ? landingDisplayImageUrl(fallbackRaw) : null)

  return (
    <section className="lp-section" id="sobre" data-section-key="sobre">
      <div className="lp-container">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-16 items-center">
          {imageUrl && (
            <div className="relative aspect-[4/5] w-full max-w-md mx-auto md:mx-0 rounded-[2rem] overflow-hidden bg-[color-mix(in_srgb,var(--lp-on-surface)_8%,transparent)]">
              <Image src={imageUrl} alt={title} fill className="object-cover" unoptimized />
            </div>
          )}

          <div className={imageUrl ? '' : 'md:col-span-2 max-w-3xl'}>
            {kicker ? <span className="lp-kicker">{kicker}</span> : null}
            {title ? <h2 className="lp-title">{title}</h2> : null}
            {text && <p className="lp-text mt-5">{text}</p>}
            {text2 && <p className="lp-text mt-4">{text2}</p>}
          </div>
        </div>
      </div>
    </section>
  )
}
