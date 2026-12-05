'use client'

import Link from 'next/link'
import { Palette, Type, ListOrdered, Images, Film } from 'lucide-react'
import { ProfileSectionSelect } from './ProfileSectionSelect'
import {
  LANDING_SECTION_LABELS,
  LANDING_SECTIONS,
  type LandingSection,
  profileTabHref,
} from './profileTabUtils'

interface Props {
  activeSection: LandingSection
}

const ITEMS = [
  { id: 'aparencia' as const, Icon: Palette },
  { id: 'textos' as const, Icon: Type },
  { id: 'secoes' as const, Icon: ListOrdered },
  { id: 'galeria' as const, Icon: Images },
  { id: 'videos' as const, Icon: Film },
]

export function LandingSectionNav({ activeSection }: Props) {
  const selectOptions = LANDING_SECTIONS.map(s => ({
    value: s,
    label: LANDING_SECTION_LABELS[s],
  }))

  return (
    <div className="space-y-3 lg:hidden">
      <ProfileSectionSelect
        label="Seção do Site"
        options={selectOptions}
        value={activeSection}
        buildHref={section => profileTabHref('site', section as LandingSection)}
      />

      <nav
        className="hidden"
        aria-hidden
      >
        <div className="flex w-full min-w-0 items-stretch gap-1 p-1.5 sm:inline-flex sm:min-w-max sm:w-auto">
          {ITEMS.map(({ id, Icon }) => {
            const active = activeSection === id
            const href = profileTabHref('site', id)
            return (
              <Link
                key={id}
                href={href}
                className={[
                  'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 text-center transition-colors cursor-pointer sm:flex-initial sm:flex-row sm:gap-2 sm:px-3 sm:py-2 sm:text-left',
                  active
                    ? 'bg-primary/12 text-primary shadow-[0_2px_8px_rgba(0,80,97,0.1)]'
                    : 'text-on-surface-variant hover:bg-primary/5 hover:text-primary',
                ].join(' ')}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="w-4 h-4 shrink-0 opacity-90" aria-hidden />
                <span className="text-[10px] font-semibold leading-tight sm:text-xs">
                  {LANDING_SECTION_LABELS[id]}
                </span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
