'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { Search, X, ChevronRight, BookOpen, LifeBuoy } from 'lucide-react'
import type { HelpArticle } from '@/lib/actions/help-articles'

interface Props {
  articles: HelpArticle[]
}

export function DashboardHelpSearch({ articles }: Props) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.excerpt ?? '').toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q),
    )
  }, [query, articles])

  return (
    <div className="space-y-4">
      {/* Input */}
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-4 h-4 w-4 text-on-surface-variant/60" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Pesquisar artigos de ajuda…"
          className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-high pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-surface-container-lowest transition"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="cursor-pointer absolute right-3 rounded-lg p-1 text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Results */}
      {filtered !== null && (
        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest overflow-hidden">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8">
              <LifeBuoy className="h-8 w-8 text-outline/40" />
              <p className="text-sm text-on-surface-variant">Nenhum resultado para &quot;{query}&quot;</p>
            </div>
          ) : (
            <>
              <div className="px-4 py-2.5 border-b border-outline-variant/30">
                <p className="text-xs text-on-surface-variant">
                  {filtered.length} resultado{filtered.length !== 1 ? 's' : ''} para &quot;{query}&quot;
                </p>
              </div>
              <ul className="divide-y divide-outline-variant/20">
                {filtered.map((article) => (
                  <li key={article.id}>
                    <Link
                      href={`/ajuda/${article.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cursor-pointer group flex items-start gap-3 px-4 py-3 hover:bg-surface-container-high transition-colors"
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-on-surface group-hover:text-primary transition-colors leading-snug truncate">
                          {article.title}
                        </p>
                        {article.excerpt && (
                          <p className="mt-0.5 text-xs text-on-surface-variant line-clamp-1">
                            {article.excerpt}
                          </p>
                        )}
                        <span className="mt-1 inline-block text-[10px] font-semibold uppercase tracking-wide text-primary/70">
                          {article.category}
                        </span>
                      </div>
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-on-surface-variant/40 group-hover:text-primary transition-colors" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
