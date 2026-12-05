'use client'

import Link from 'next/link'
import { ArrowRight, Calendar, LayoutTemplate } from 'lucide-react'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { profileTabHref } from './profileTabUtils'

interface Props {
  template: PublicPageTemplate
}

export function ActiveTemplateConfigLink({ template }: Props) {
  const isAgenda = template === 'agenda'
  const href = isAgenda ? profileTabHref('agenda') : profileTabHref('site', 'aparencia')
  const Icon = isAgenda ? Calendar : LayoutTemplate
  const label = isAgenda ? 'Abrir configurações da Agenda (Simplificado)' : 'Abrir configurações do Site (Landing Page)'
  const hint = isAgenda
    ? 'Banner, profissão, áreas de atuação e avaliações'
    : 'Aparência, textos, seções, galeria e vídeos'

  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/8 px-4 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/12 active:scale-[0.99] cursor-pointer"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block leading-tight">{label}</span>
        <span className="mt-0.5 block text-[11px] font-normal text-primary/75">{hint}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
    </Link>
  )
}
