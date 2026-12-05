'use client'

import type { ReactNode } from 'react'
import {
  ArrowUpRight,
  ClipboardList,
  FilePenLine,
  FileText,
  History,
  Paperclip,
  Receipt,
  ScrollText,
  ShieldCheck,
  Wallet,
} from 'lucide-react'

export type TileStatus = 'empty' | 'draft' | 'ready' | 'locked'

export type LauncherAccent =
  | 'ficha'
  | 'receita'
  | 'receita_avulsa'
  | 'declaracao'
  | 'termo'
  | 'recibo'
  | 'receber'
  | 'arquivos'
  | 'historico'
  | 'prontuario'

const STATUS_LABEL: Record<TileStatus, string> = {
  empty: 'Não iniciada',
  draft: 'Rascunho',
  ready: 'Pronta',
  locked: 'Finalizada',
}

const ACCENT: Record<
  LauncherAccent,
  {
    iconWrap: string
    wash: string
    ring: string
    glow: string
  }
> = {
  ficha: {
    iconWrap: 'bg-primary text-on-primary shadow-sm shadow-primary/25',
    wash: 'from-primary/[0.08] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-primary/25 hover:border-primary/55',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(0,80,97,0.35)]',
  },
  // Receita óptica — azul (prescrição vinculada à ficha)
  receita: {
    iconWrap: 'bg-sky-600 text-white shadow-sm shadow-sky-600/25',
    wash: 'from-sky-500/[0.12] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-sky-500/30 hover:border-sky-500/60',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(2,132,199,0.32)]',
  },
  // Receita avulsa — índigo (emissão manual, sem ficha)
  receita_avulsa: {
    iconWrap: 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/25',
    wash: 'from-indigo-500/[0.12] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-indigo-500/30 hover:border-indigo-500/60',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(79,70,229,0.32)]',
  },
  // Declaração de comparecimento — slate (documento formal)
  declaracao: {
    iconWrap: 'bg-slate-600 text-white shadow-sm shadow-slate-600/20',
    wash: 'from-slate-500/[0.10] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-slate-400/40 hover:border-slate-500/55',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(71,85,105,0.28)]',
  },
  // Termo de responsabilidade — âmbar (atenção legal)
  termo: {
    iconWrap: 'bg-amber-600 text-white shadow-sm shadow-amber-600/25',
    wash: 'from-amber-500/[0.12] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-amber-500/35 hover:border-amber-500/60',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(217,119,6,0.28)]',
  },
  // Recibo — laranja (comprovante)
  recibo: {
    iconWrap: 'bg-orange-600 text-white shadow-sm shadow-orange-600/25',
    wash: 'from-orange-500/[0.12] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-orange-500/30 hover:border-orange-500/55',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(234,88,12,0.28)]',
  },
  // Receber pagamento — verde (financeiro / entrada)
  receber: {
    iconWrap: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25',
    wash: 'from-emerald-500/[0.12] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-emerald-500/30 hover:border-emerald-500/55',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(5,150,105,0.30)]',
  },
  // Arquivos — neutro (anexos)
  arquivos: {
    iconWrap: 'bg-stone-600 text-white shadow-sm shadow-stone-600/20',
    wash: 'from-stone-500/[0.08] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-stone-400/35 hover:border-stone-500/50',
    glow: 'hover:shadow-[0_12px_32px_-12px_rgba(87,83,78,0.25)]',
  },
  historico: {
    iconWrap: 'bg-surface-container-highest text-on-surface',
    wash: 'from-surface-container via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-outline-variant/50 hover:border-on-surface/30',
    glow: 'hover:shadow-[0_10px_28px_-12px_rgba(25,28,31,0.2)]',
  },
  prontuario: {
    iconWrap: 'bg-primary/10 text-primary',
    wash: 'from-primary/[0.06] via-surface-container-lowest to-surface-container-lowest',
    ring: 'border-outline-variant/40 hover:border-primary/40',
    glow: 'hover:shadow-[0_10px_28px_-14px_rgba(0,80,97,0.25)]',
  },
}

function StatusBadge({
  status,
  label,
}: {
  status?: TileStatus
  label: string
}) {
  const tone =
    status === 'draft'
      ? 'bg-amber-100 text-amber-950 ring-1 ring-amber-200/80 dark:bg-amber-950/50 dark:text-amber-100 dark:ring-amber-700/45'
      : status === 'ready' || status === 'locked'
        ? 'bg-secondary-container/70 text-secondary ring-1 ring-secondary/20'
        : 'bg-surface-container-high text-on-surface-variant ring-1 ring-outline-variant/40'

  return (
    <span
      className={`inline-flex max-w-[5.5rem] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider sm:max-w-none sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[10px] ${tone}`}
    >
      {status === 'draft' ? (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-600" aria-hidden />
      ) : status === 'ready' || status === 'locked' ? (
        <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden />
      ) : null}
      {label}
    </span>
  )
}

type LauncherTileProps = {
  title: string
  subtitle?: string
  status?: TileStatus
  statusLabel?: string
  icon: ReactNode
  colorDot?: string
  onClick: () => void
  disabled?: boolean
  emphasized?: boolean
  layout?: 'card' | 'row' | 'hero' | 'compact'
  accent?: LauncherAccent
}

export function LauncherTile({
  title,
  subtitle,
  status,
  statusLabel,
  icon,
  colorDot,
  onClick,
  disabled,
  emphasized,
  layout = 'card',
  accent = 'prontuario',
}: LauncherTileProps) {
  const label = statusLabel ?? (status ? STATUS_LABEL[status] : undefined)
  const a = ACCENT[accent]

  if (layout === 'row') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`group relative flex w-full min-h-[76px] cursor-pointer items-center gap-4 overflow-hidden rounded-2xl border bg-gradient-to-r ${a.wash} px-4 py-3.5 text-left transition-all duration-200 ${a.ring} ${a.glow} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none`}
      >
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 ${a.iconWrap}`}
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            {colorDot ? (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/80"
                style={{ backgroundColor: colorDot }}
                aria-hidden
              />
            ) : null}
            <span className="truncate text-sm font-bold tracking-tight text-on-surface sm:text-base">
              {title}
            </span>
          </span>
          {subtitle ? (
            <span className="mt-0.5 block truncate text-xs text-on-surface-variant">
              {subtitle}
            </span>
          ) : null}
        </span>
        {label ? <StatusBadge status={status} label={label} /> : null}
        <ArrowUpRight
          className="h-4 w-4 shrink-0 text-on-surface-variant/50 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
          aria-hidden
        />
      </button>
    )
  }

  if (layout === 'hero') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`group relative flex min-h-[140px] cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border bg-gradient-to-br ${a.wash} p-5 text-left transition-all duration-200 sm:min-h-[160px] sm:p-6 ${a.ring} ${a.glow} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none col-span-2`}
      >
        <span
          className="pointer-events-none absolute -right-6 -top-8 h-36 w-36 rounded-full bg-primary/[0.07]"
          aria-hidden
        />
        <span
          className="pointer-events-none absolute -bottom-10 right-10 h-28 w-28 rounded-full bg-secondary-container/30"
          aria-hidden
        />

        <span className="relative flex items-start justify-between gap-3">
          <span
            className={`flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 ${a.iconWrap}`}
          >
            {icon}
          </span>
          {label ? <StatusBadge status={status} label={label} /> : null}
        </span>

        <span className="relative mt-6">
          <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-primary/70">
            Principal
          </span>
          <span className="mt-1 flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
              {title}
            </span>
            <ArrowUpRight
              className="h-5 w-5 text-primary/50 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
              aria-hidden
            />
          </span>
          {subtitle ? (
            <span className="mt-1 block text-sm text-on-surface-variant">{subtitle}</span>
          ) : null}
        </span>
      </button>
    )
  }

  if (layout === 'compact') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`group relative flex min-h-[104px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-gradient-to-br ${a.wash} p-3.5 text-left transition-all duration-200 active:scale-[0.98] ${a.ring} ${a.glow} ${
          emphasized ? 'ring-1 ring-primary/15' : ''
        } disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none disabled:active:scale-100`}
      >
        <span className="flex items-start justify-between gap-1.5">
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${a.iconWrap}`}
          >
            {icon}
          </span>
          {label ? <StatusBadge status={status} label={label} /> : null}
        </span>

        <span className="mt-3">
          <span className="flex items-center gap-1.5">
            {colorDot ? (
              <span
                className="h-2 w-2 shrink-0 rounded-full ring-2 ring-white/70"
                style={{ backgroundColor: colorDot }}
                aria-hidden
              />
            ) : null}
            <span className="text-sm font-bold leading-snug tracking-tight text-on-surface">
              {title}
            </span>
          </span>
          {subtitle ? (
            <span className="mt-0.5 block text-[11px] leading-snug text-on-surface-variant line-clamp-2">
              {subtitle}
            </span>
          ) : null}
        </span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group relative flex min-h-[118px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-gradient-to-br ${a.wash} p-4 text-left transition-all duration-200 sm:min-h-[128px] sm:p-5 ${a.ring} ${a.glow} ${
        emphasized ? 'ring-1 ring-primary/15' : ''
      } disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none`}
    >
      <span className="flex items-start justify-between gap-2">
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 ${a.iconWrap}`}
        >
          {icon}
        </span>
        {label ? <StatusBadge status={status} label={label} /> : null}
      </span>

      <span className="mt-4">
        <span className="flex items-center gap-2">
          {colorDot ? (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/70"
              style={{ backgroundColor: colorDot }}
              aria-hidden
            />
          ) : null}
          <span className="text-base font-bold tracking-tight text-on-surface">{title}</span>
        </span>
        {subtitle ? (
          <span className="mt-0.5 block text-xs text-on-surface-variant">{subtitle}</span>
        ) : null}
      </span>
    </button>
  )
}

function SectionHeading({
  eyebrow,
  title,
  hint,
}: {
  eyebrow: string
  title: string
  hint?: string
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary/65">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-lg font-bold tracking-tight text-on-surface sm:text-2xl">
          {title}
        </h2>
      </div>
      {hint ? (
        <p className="hidden text-xs text-on-surface-variant sm:block">{hint}</p>
      ) : null}
    </div>
  )
}

export { SectionHeading }

/** Símbolo clássico de receita óptica / farmacêutica (℞). */
function RxIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
    >
      <text
        x="2.5"
        y="18"
        fill="currentColor"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="17"
        fontWeight="700"
        fontStyle="italic"
        letterSpacing="-0.5"
      >
        Rx
      </text>
    </svg>
  )
}

export const launcherIcons = {
  ficha: <ClipboardList className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  receita: <RxIcon className="h-5 w-5 sm:h-6 sm:w-6" />,
  receitaAvulsa: <FilePenLine className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  declaracao: <ScrollText className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  termo: <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  recibo: <Receipt className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  receber: <Wallet className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  arquivos: <Paperclip className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  historico: <History className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} />,
  prontuario: <FileText className="h-5 w-5" strokeWidth={1.75} />,
}
