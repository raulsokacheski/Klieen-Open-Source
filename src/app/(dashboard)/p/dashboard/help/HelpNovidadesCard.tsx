import Link from 'next/link'
import type { ProductChangelogRelease } from '@/lib/changelog/types'
import { formatChangelogDate } from '@/components/changelog/changelog-styles'
import { ChevronRight, Sparkles } from 'lucide-react'

interface Props {
  latest: ProductChangelogRelease | null
  unread: boolean
}

export function HelpNovidadesCard({ latest, unread }: Props) {
  return (
    <Link
      href="/p/dashboard/novidades"
      className="group relative flex cursor-pointer flex-col gap-3 overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/8 via-surface-container-lowest to-surface-container-low p-5 shadow-sm transition hover:border-primary/40 hover:shadow-md sm:flex-row sm:items-center"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-primary/10 blur-2xl"
        aria-hidden
      />
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/15">
        <Sparkles className="h-5 w-5 text-primary" />
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-bold text-on-surface">Novidades do KLIEEN</p>
          {unread ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-secondary">
              Novo
            </span>
          ) : null}
        </div>
        {latest ? (
          <>
            <p className="mt-1 truncate text-sm font-semibold text-on-surface">{latest.title}</p>
            {latest.tagline ? (
              <p className="mt-0.5 line-clamp-2 text-xs text-on-surface-variant">{latest.tagline}</p>
            ) : null}
            {latest.published_at ? (
              <p className="mt-1 text-[11px] text-outline">{formatChangelogDate(latest.published_at)}</p>
            ) : null}
          </>
        ) : (
          <p className="mt-1 text-xs text-on-surface-variant">Patch notes e atualizações do sistema</p>
        )}
      </div>
      <ChevronRight className="relative h-5 w-5 shrink-0 text-on-surface-variant/40 transition group-hover:text-primary" />
    </Link>
  )
}
