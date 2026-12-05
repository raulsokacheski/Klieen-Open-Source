'use client'

import Link from 'next/link'
import { FileText, Calendar, LayoutTemplate } from 'lucide-react'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { ProfileSectionSelect } from './ProfileSectionSelect'
import {
  type ProfileTab,
  profileTabHref,
} from './profileTabUtils'

interface Props {
  active: ProfileTab
  template: PublicPageTemplate
}

export function ProfileTabsNav({ active, template }: Props) {
  const tabs: {
    id: ProfileTab
    label: string
    shortLabel: string
    description: string
    Icon: typeof FileText
  }[] = [
    {
      id: 'geral',
      label: 'Geral',
      shortLabel: 'Geral',
      description: 'Nome, contato, template ativo',
      Icon: FileText,
    },
    ...(template === 'agenda'
      ? [
          {
            id: 'agenda' as const,
            label: 'Agenda (Simplificado)',
            shortLabel: 'Agenda',
            description: 'Banner, perfil e avaliações',
            Icon: Calendar,
          },
        ]
      : [
          {
            id: 'site' as const,
            label: 'Site (Landing Page)',
            shortLabel: 'Site',
            description: 'Aparência, textos, galeria e vídeos',
            Icon: LayoutTemplate,
          },
        ]),
  ]

  const selectOptions = tabs.map(t => ({ value: t.id, label: t.label }))

  return (
    <div className="space-y-3">
      <ProfileSectionSelect
        label="Seção da página pública"
        options={selectOptions}
        value={active}
        buildHref={tab => profileTabHref(tab as ProfileTab)}
      />

      <nav
        className="hidden w-full max-w-full rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-[0_4px_12px_rgba(0,80,97,0.04)] sm:block lg:overflow-x-auto"
        aria-label="Seções da página pública"
      >
        <div className="flex w-full min-w-0 items-stretch gap-1 p-1.5 sm:w-auto sm:min-w-max">
          {tabs.map(({ id, label, shortLabel, description, Icon }) => {
            const isActive = id === active
            const href = profileTabHref(id)
            return (
              <Link
                key={id}
                href={href}
                prefetch={false}
                className={[
                  'flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-center text-sm font-semibold transition-colors cursor-pointer sm:flex-initial sm:justify-start sm:px-4 sm:text-left',
                  isActive
                    ? 'bg-primary text-on-primary shadow-[0_4px_12px_rgba(0,80,97,0.15)]'
                    : 'text-on-surface-variant hover:text-primary hover:bg-primary/5',
                ].join(' ')}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="flex min-w-0 flex-col items-center leading-tight sm:items-start">
                  <span className="truncate sm:max-w-none">
                    <span className="sm:hidden">{shortLabel}</span>
                    <span className="hidden sm:inline">{label}</span>
                  </span>
                  <span
                    className={[
                      'hidden text-[10px] font-medium sm:block',
                      isActive ? 'text-on-primary/80' : 'text-outline',
                    ].join(' ')}
                  >
                    {description}
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
