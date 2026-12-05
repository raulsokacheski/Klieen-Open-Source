import type { ChangelogItem } from '@/lib/changelog/types'
import { CHANGELOG_TYPE_META } from './changelog-styles'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

interface Props {
  items: ChangelogItem[]
  compact?: boolean
}

export function ChangelogCategorySection({ items, compact = false }: Props) {
  const grouped = (['new', 'improved', 'fixed', 'removed'] as const).map((type) => ({
    type,
    entries: items.filter((i) => i.type === type),
  })).filter((g) => g.entries.length > 0)

  if (grouped.length === 0) return null

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {grouped.map(({ type, entries }) => {
        const meta = CHANGELOG_TYPE_META[type]
        const Icon = meta.icon
        return (
          <section key={type}>
            <div className={`mb-3 inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 ${meta.border} ${meta.bg}`}>
              <Icon className={`h-3.5 w-3.5 ${meta.accent}`} />
              <span className={`text-[10px] font-extrabold uppercase tracking-[0.14em] ${meta.accent}`}>
                {meta.label}
              </span>
            </div>
            <ul className="space-y-2">
              {entries.map((item, idx) => (
                <li
                  key={`${type}-${idx}`}
                  className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest/80 px-4 py-3 dark:bg-surface-container-low/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`font-semibold text-on-surface ${compact ? 'text-sm' : 'text-base'}`}>
                        {item.title}
                      </p>
                      {item.description ? (
                        <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">{item.description}</p>
                      ) : null}
                    </div>
                    {item.href ? (
                      <Link
                        href={item.href}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
                      >
                        Ver
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
