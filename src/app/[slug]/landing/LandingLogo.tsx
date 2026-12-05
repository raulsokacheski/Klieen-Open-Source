import Image from 'next/image'

import type { LandingLogoLayout } from '@/lib/landing-types'
import { isSvgUrl } from '@/lib/logo-layout'

type Variant = 'header' | 'hero' | 'card'

/**
 * Marca da LP: PNG (next/image) ou SVG (`img` — evita exigir `dangerouslyAllowSVG` no Next).
 */
export function LandingLogoImage({
  src,
  alt,
  layout,
  variant,
}: {
  src: string
  alt: string
  layout: LandingLogoLayout
  variant: Variant
}) {
  const squareHeader = 'h-11 w-11 rounded-2xl object-contain'
  const horizHeader =
    'h-9 max-h-10 w-auto max-w-[min(9rem,38vw)] object-contain object-left sm:h-10 sm:max-h-11 sm:max-w-[min(220px,55vw)]'
  const squareHero =
    'w-24 h-24 rounded-3xl object-contain shadow-2xl border border-white/15'
  const horizHero = 'max-h-28 w-auto max-w-[min(28rem,90vw)] object-contain mx-auto drop-shadow-2xl'
  const squareCard = 'h-full w-full max-h-full max-w-full object-contain object-center'
  const horizCard = 'h-full w-full max-h-full max-w-full object-contain object-center'

  if (variant === 'card') {
    const cardClass = layout === 'horizontal' ? horizCard : squareCard
    // eslint-disable-next-line @next/next/no-img-element -- preenche o slot do card sem dimensões fixas
    return <img src={src} alt={alt} className={cardClass} />
  }

  const className =
    variant === 'header'
      ? layout === 'horizontal'
        ? horizHeader
        : squareHeader
      : layout === 'horizontal'
        ? horizHero
        : squareHero

  if (isSvgUrl(src)) {
    // eslint-disable-next-line @next/next/no-img-element -- SVG remoto: evita restrições do otimizador
    return <img src={src} alt={alt} className={className} />
  }

  const headerDims =
    layout === 'horizontal' ? { width: 220, height: 44 } : { width: 44, height: 44 }
  const heroDims = layout === 'horizontal' ? { width: 448, height: 112 } : { width: 96, height: 96 }
  const dims = variant === 'header' ? headerDims : heroDims

  return (
    <Image
      src={src}
      alt={alt}
      width={dims.width}
      height={dims.height}
      className={className}
      unoptimized
    />
  )
}
