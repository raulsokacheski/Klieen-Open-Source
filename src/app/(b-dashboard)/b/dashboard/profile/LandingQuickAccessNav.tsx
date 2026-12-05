'use client'

import Link from 'next/link'
import { Palette, Type, ListOrdered, Images, Film } from 'lucide-react'
import {
  LANDING_SECTION_LABELS,
  LANDING_SECTIONS,
  profileTabHref,
  type LandingSection,
} from './profileTabUtils'

const SECTION_ICONS: Record<LandingSection, typeof Palette> = {
  aparencia: Palette,
  textos: Type,
  secoes: ListOrdered,
  galeria: Images,
  videos: Film,
}

interface Props {
  activeSection: LandingSection
}

export function LandingQuickAccessNav({ activeSection }: Props) {
  return (
    <nav
      aria-label="Seções do site"
      className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-[0_4px_12px_rgba(0,80,97,0.04)]"
    >
      <div className="flex w-full min-w-0 items-stretch gap-1 overflow-x-auto p-1.5 sm:p-2 overscroll-x-contain touch-pan-x">
        {LANDING_SECTIONS.map((id) => {
          const Icon = SECTION_ICONS[id]
          const active = activeSection === id
          return (
            <Link
              key={id}
              href={profileTabHref('site', id)}
              prefetch={false}
              className={[
                'flex min-w-[4.75rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-center transition-colors cursor-pointer sm:min-w-0 sm:flex-1 sm:flex-row sm:gap-2 sm:px-3 sm:py-2.5 sm:text-left',
                active
                  ? 'bg-primary text-on-primary shadow-[0_4px_12px_rgba(0,80,97,0.15)]'
                  : 'text-on-surface-variant hover:bg-primary/5 hover:text-primary',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
              <span className="text-[10px] font-semibold leading-tight sm:text-xs">
                {LANDING_SECTION_LABELS[id]}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
