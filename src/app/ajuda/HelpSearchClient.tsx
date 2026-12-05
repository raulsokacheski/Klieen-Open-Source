'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { ChevronRight, Search, X, BookOpen, HelpCircle, CalendarDays, MessageCircle, Settings, Shield, LifeBuoy } from 'lucide-react'
import type { HelpArticle } from '@/lib/actions/help-articles'

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'Agendamentos':               CalendarDays,
  'Configurações da Clínica':   Settings,
  'Primeiros Passos':           HelpCircle,
  'Notificações e Lembretes':   MessageCircle,
  'Serviços e Profissionais':   BookOpen,
  'Conta e Segurança':          Shield,
}

function getCategoryIcon(category: string) {
  return CATEGORY_ICONS[category] ?? BookOpen
}

interface Props {
  articles: HelpArticle[]
}

export function HelpSearchClient({ articles }: Props) {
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

  // Group articles by category for the default (no-query) view
  const byCategory = useMemo(() => {
    return articles.reduce<Record<string, HelpArticle[]>>((acc, a) => {
      const cat = a.category ?? 'Geral'
      ;(acc[cat] ??= []).push(a)
      return acc
    }, {})
  }, [articles])

  const categories = Object.entries(byCategory)

  return (
    <div className="space-y-10">
      {/* Search input */}
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-4 h-5 w-5 text-on-surface-variant/60" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Pesquisar artigos de ajuda…"
          className="h-13 w-full rounded-2xl border border-outline-variant bg-surface py-3 pl-12 pr-12 text-sm text-on-surface placeholder:text-on-surface-variant/60 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="cursor-pointer absolute right-4 rounded-lg p-1 text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Search results */}
      {filtered !== null && (
        <div>
          <p className="mb-4 text-sm text-on-surface-variant">
            {filtered.length === 0
              ? `Nenhum resultado para "${query}"`
              : `${filtered.length} resultado${filtered.length !== 1 ? 's' : ''} para "${query}"`}
          </p>
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16">
              <LifeBuoy className="h-12 w-12 text-outline/40" />
              <p className="text-on-surface-variant">Nenhum artigo encontrado. Tente outros termos.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((article) => (
                <Link
                  key={article.id}
                  href={`/ajuda/${article.slug}`}
                  className="cursor-pointer group flex flex-col gap-2 rounded-2xl border border-outline-variant bg-surface p-5 transition-all hover:border-primary/40 hover:shadow-md"
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                    {article.category}
                  </span>
                  <h3 className="font-semibold text-on-surface group-hover:text-primary transition-colors leading-snug">
                    {article.title}
                  </h3>
                  {article.excerpt && (
                    <p className="text-sm text-on-surface-variant line-clamp-2">{article.excerpt}</p>
                  )}
                  <span className="mt-auto text-xs text-primary flex items-center gap-1 font-medium">
                    Ler artigo <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Default grouped listing (shown when not searching) */}
      {filtered === null && (
        <>
          {categories.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16">
              <LifeBuoy className="mx-auto h-12 w-12 text-outline/40" />
              <p className="text-on-surface-variant">Nenhum artigo publicado ainda. Fique de olho!</p>
            </div>
          ) : (
            <div className="space-y-12">
              {categories.map(([category, categoryArticles]) => {
                const Icon = getCategoryIcon(category)
                return (
                  <div key={category}>
                    <div className="flex items-center gap-3 mb-5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <h2 className="text-xl font-bold tracking-tight">{category}</h2>
                      <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-xs text-on-surface-variant">
                        {categoryArticles.length}
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {categoryArticles.map((article) => (
                        <Link
                          key={article.id}
                          href={`/ajuda/${article.slug}`}
                          className="cursor-pointer group flex flex-col gap-2 rounded-2xl border border-outline-variant bg-surface p-5 transition-all hover:border-primary/40 hover:shadow-md"
                        >
                          <h3 className="font-semibold text-on-surface group-hover:text-primary transition-colors leading-snug">
                            {article.title}
                          </h3>
                          {article.excerpt && (
                            <p className="text-sm text-on-surface-variant line-clamp-2">{article.excerpt}</p>
                          )}
                          <span className="mt-auto text-xs text-primary flex items-center gap-1 font-medium">
                            Ler artigo <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
