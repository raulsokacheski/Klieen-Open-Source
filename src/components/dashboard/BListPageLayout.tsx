'use client'

import { Plus, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

const sectionShell =
  'rounded-2xl border border-outline-variant/35 dark:border-outline-variant/25 bg-surface-container-lowest/90 dark:bg-surface-container-low/40 shadow-[0_2px_12px_rgba(0,80,97,0.05)]'

interface Props {
  id: string
  title: string
  description?: string
  ctaLabel: string
  onAdd: () => void
  pending?: boolean
  stats: ReactNode
  listTitle: string
  listCount: number
  children: ReactNode
  footerNote?: ReactNode
  /** Ícone decorativo do hero (ex.: BriefcaseBusiness, Building2). */
  heroIcon?: LucideIcon
  /** Texto curto acima do título (ex.: "Catálogo da clínica"). */
  heroKicker?: string
  /** Controles extras ao lado do CTA (ex.: alternar lista/cards). */
  listToolbar?: ReactNode
  /** Oculta o botão de adicionar (ex.: plano somente leitura). */
  hideCta?: boolean
  /** Substitui o CTA único por ações customizadas (ex.: dois botões de criação). */
  ctaActions?: ReactNode
  /** Badge ou hint ao lado do título do hero (ex.: tier do plano). */
  heroTitleAddon?: ReactNode
}

export function BListPageHero({
  title,
  description,
  icon: Icon,
  kicker,
  titleAddon,
}: {
  title: string
  description?: string
  icon: LucideIcon
  kicker: string
  titleAddon?: ReactNode
}) {
  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.11] via-surface-container-lowest to-surface-container-low/60 p-5 sm:p-6 shadow-[0_4px_28px_rgba(0,80,97,0.09)] dark:from-primary/[0.14] dark:via-surface-container-lowest/95 dark:to-surface-container-low/50"
      aria-labelledby="b-list-page-hero-title"
    >
      <div
        className="pointer-events-none absolute -right-6 -top-8 h-36 w-36 rounded-full bg-primary/15 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-10 -left-4 h-28 w-28 rounded-full bg-tertiary/20 blur-2xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.2]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(0,80,97,0.12) 1px, transparent 0)',
          backgroundSize: '20px 20px',
        }}
        aria-hidden
      />

      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-on-primary shadow-[0_6px_16px_rgba(0,80,97,0.22)] sm:h-14 sm:w-14"
          aria-hidden
        >
          <Icon className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2} />
        </span>

        <div className="min-w-0 flex-1 space-y-2">
          <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
            {kicker}
          </span>
          <h1
            id="b-list-page-hero-title"
            className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight leading-tight flex flex-wrap items-center gap-2"
          >
            {title}
            {titleAddon}
          </h1>
          {description ? (
            <p className="text-sm text-on-surface-variant/90 leading-relaxed max-w-2xl">
              {description}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/**
 * Layout padrão das páginas de lista do painel B (serviços, unidades):
 * hero, resumo, barra da lista com CTA e grade de cadastros.
 */
export function BListPageLayout({
  id,
  title,
  description,
  ctaLabel,
  onAdd,
  pending = false,
  stats,
  listTitle,
  listCount,
  children,
  footerNote,
  heroIcon: HeroIcon,
  heroKicker,
  listToolbar,
  hideCta = false,
  ctaActions,
  heroTitleAddon,
}: Props) {
  const showHero = (title || description) && HeroIcon && heroKicker

  return (
    <div id={id} className="scroll-mt-20 space-y-5 sm:space-y-6">
      {showHero ? (
        <BListPageHero
          title={title}
          description={description}
          icon={HeroIcon}
          kicker={heroKicker}
          titleAddon={heroTitleAddon}
        />
      ) : (title || description) ? (
        <section className={`${sectionShell} p-5 sm:p-6`}>
          <div className="min-w-0 space-y-1.5 max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight">{title}</h1>
            {description ? (
              <p className="text-sm text-on-surface-variant leading-relaxed">{description}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={`${sectionShell} p-4 sm:p-5`} aria-label="Resumo">
        <h2 className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/75 mb-3">
          Resumo
        </h2>
        {stats}
      </section>

      <section aria-labelledby={`${id}-list-heading`}>
        <div className="mb-4 flex flex-col gap-3 border-b border-outline-variant/25 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <h2
            id={`${id}-list-heading`}
            className="min-w-0 text-sm font-bold tracking-tight text-on-surface"
          >
            {listTitle}
            <span className="ml-1.5 font-semibold tabular-nums text-on-surface-variant">
              ({listCount})
            </span>
          </h2>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-3">
            {listToolbar ? <div className="flex justify-start sm:justify-end">{listToolbar}</div> : null}
            {!hideCta && ctaActions ? (
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
                {ctaActions}
              </div>
            ) : !hideCta ? (
            <button
              type="button"
              onClick={onAdd}
              disabled={pending}
              className="inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-md transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto sm:py-3"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              {ctaLabel}
            </button>
            ) : null}
          </div>
        </div>
        {children}
        {footerNote}
      </section>
    </div>
  )
}
