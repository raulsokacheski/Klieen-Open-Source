import Link from 'next/link'
import {
  CalendarDays,
  Film,
  Home,
  Images,
  Info,
  Layers,
  MapPin,
} from 'lucide-react'
import type { LandingPublicNavItem } from './landingPublicNav'

type Props = {
  slug: string
  sectionItems: LandingPublicNavItem[]
  uiTexts: {
    bottom_nav_home_label: string
    bottom_nav_cta_label: string
  }
}

function iconForSectionKey(key: string) {
  switch (key) {
    case 'sobre':
      return Info
    case 'unidades':
      return MapPin
    case 'galeria':
      return Images
    case 'video':
      return Film
    case 'colecoes':
      return Layers
    default:
      return Info
  }
}

/**
 * Barra fixa inferior no mobile — ícone + rótulo, `md:hidden`.
 * Conteúdo em faixa `w-max` dentro de `overflow-x-auto` para rolagem horizontal estável (evita corte no iOS).
 */
const navItemClass =
  'flex min-w-[3rem] max-w-[4.5rem] shrink-0 cursor-pointer flex-col items-center justify-end gap-0.5 px-1.5 py-2 text-center transition-colors hover:opacity-90 touch-manipulation'

export function LandingBottomQuickNav({ slug, sectionItems, uiTexts }: Props) {
  const homeLabel = uiTexts.bottom_nav_home_label.trim()
  const ctaLabel = uiTexts.bottom_nav_cta_label.trim()

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t shadow-ambient md:hidden"
      style={{
        background: 'var(--lp-header-bg)',
        borderColor: 'color-mix(in srgb, var(--lp-header-text) 12%, transparent)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      aria-label="Acesso rápido"
    >
      {/* Wrapper só com overflow: filho interno `w-max` garante rolagem horizontal real (justify-around no mesmo nó quebrava no iOS). */}
      <div
        className={[
          'overflow-x-auto overscroll-x-contain',
          'touch-pan-x [-webkit-overflow-scrolling:touch]',
          '[scrollbar-width:thin]',
        ].join(' ')}
      >
        <div className="mx-auto flex w-max items-center gap-0.5 px-2 py-1.5 sm:gap-1 sm:px-3 sm:py-2">
          {homeLabel ? (
            <a
              href="#hero"
              className={`${navItemClass} text-[10px] font-medium leading-tight sm:text-[11px]`}
              style={{ color: 'var(--lp-header-text)' }}
            >
              <Home className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
              <span>{homeLabel}</span>
            </a>
          ) : null}

          {sectionItems.map((item) => {
            const Icon = iconForSectionKey(item.key)
            return (
              <a
                key={item.key}
                href={item.href}
                className={`${navItemClass} text-[10px] font-medium leading-tight sm:text-[11px]`}
                style={{ color: 'var(--lp-header-text)' }}
              >
                <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
                <span className="line-clamp-2 max-w-full break-words">{item.label}</span>
              </a>
            )
          })}

          {ctaLabel ? (
            <Link
              href={`/${slug}/schedule`}
              className={`${navItemClass} text-[10px] font-semibold leading-tight sm:text-[11px]`}
              style={{ color: 'var(--lp-primary)' }}
            >
              <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
              <span>{ctaLabel}</span>
            </Link>
          ) : null}
        </div>
      </div>
    </nav>
  )
}
