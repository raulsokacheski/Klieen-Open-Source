'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import {
  Search, X, Home, CalendarDays, Clock, Users, BarChart2, Wallet,
  LayoutDashboard, Inbox, Building2, UserCircle2, Globe, MessageCircle,
  HelpCircle, Loader2, ChevronRight, Store,
  CalendarRange,
} from 'lucide-react'
import { getPublishedArticles, type HelpArticle } from '@/lib/actions/help-articles'
import { findDiscoverBusinesses, type DiscoverBusiness } from '@/lib/actions/business'
import { useBProfessionalPanelGateOptional } from '@/components/dashboard/b-setup-wizard/BProfessionalPanelGateContext'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import { useBDashboardPermissions } from '@/app/(b-dashboard)/BDashboardPermissionsContext'
import { filterNavItemsForSecretariado } from '@/lib/secretariado/nav-filter'

// ── Nav data ──────────────────────────────────────────────────────────────────

type DashContext = 'p-dashboard' | 'b-dashboard' | 'outside'

function getDashContext(pathname: string): DashContext {
  if (pathname.startsWith('/p/dashboard')) return 'p-dashboard'
  if (pathname.startsWith('/b/dashboard')) return 'b-dashboard'
  return 'outside'
}

interface NavItem {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  context: DashContext[]   // which contexts this item should appear in
  quickAccess?: boolean    // show in default (no query) state
}

const NAV_ITEMS: NavItem[] = [
  // Professional dashboard
  { href: '/p/dashboard/home',         label: 'Início',            icon: Home,            context: ['p-dashboard'], quickAccess: true },
  { href: '/p/dashboard/agenda',       label: 'Agenda',            icon: CalendarDays,    context: ['p-dashboard'], quickAccess: true },
  { href: '/p/dashboard/requests',     label: 'Solicitações',      icon: Inbox,           context: ['p-dashboard'], quickAccess: true },
  { href: '/p/dashboard/consultas',    label: 'Consultas',         icon: CalendarRange,   context: ['p-dashboard'], quickAccess: true },
  { href: '/p/dashboard/patients',     label: 'Meus Pacientes',    icon: Users,           context: ['p-dashboard'], quickAccess: true },
  { href: '/p/dashboard/reports',      label: 'Meus Relatórios',   icon: BarChart2,       context: ['p-dashboard'] },
  { href: '/p/dashboard/financeiro/lancamentos', label: 'Financeiro', icon: Wallet, context: ['p-dashboard'] },
  { href: '/p/dashboard/config/geral', label: 'Configuração — Geral', icon: LayoutDashboard, context: ['p-dashboard'] },
  { href: '/p/dashboard/config/my-schedule', label: 'Meus Horários', icon: Clock, context: ['p-dashboard'] },
  { href: '/p/dashboard/config/my-services', label: 'Meus Serviços', icon: LayoutDashboard, context: ['p-dashboard'] },
  { href: '/p/dashboard/help',         label: 'Ajuda',             icon: HelpCircle,      context: ['p-dashboard'] },
  // Business dashboard
  { href: '/b/dashboard/home',          label: 'Início',            icon: Home,            context: ['b-dashboard'], quickAccess: true },
  { href: '/b/dashboard/reports',       label: 'Relatórios',        icon: BarChart2,       context: ['b-dashboard'] },
  { href: '/b/dashboard/financeiro',     label: 'Financeiro',        icon: Wallet,           context: ['b-dashboard'] },
  { href: '/b/dashboard/locations',     label: 'Unidades',          icon: Building2,       context: ['b-dashboard'], quickAccess: true },
  { href: '/b/dashboard/professionals', label: 'Profissionais',     icon: UserCircle2,     context: ['b-dashboard'], quickAccess: true },
  { href: '/b/dashboard/services',      label: 'Serviços',          icon: LayoutDashboard, context: ['b-dashboard'], quickAccess: true },
  { href: '/b/dashboard/profile',       label: 'Página de Agendamento', icon: CalendarDays, context: ['b-dashboard'], quickAccess: true },
  { href: '/b/dashboard/integration',   label: 'WhatsApp',          icon: MessageCircle,   context: ['b-dashboard'] },
  { href: '/b/dashboard/config',        label: 'Configurações',     icon: LayoutDashboard, context: ['b-dashboard'] },
]

// ── Component ─────────────────────────────────────────────────────────────────

export function DashboardSearchBar() {
  const router = useRouter()
  const pathname = usePathname()
  const dashContext = getDashContext(pathname)
  const panelGate = useBProfessionalPanelGateOptional()
  const { isTempProfessional, secretariadoPermissions } = useLinkedDelegationNav()
  const { isSecretariado: isBSecretariado, permissions: bPermissions } = useBDashboardPermissions()

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [articles, setArticles] = useState<HelpArticle[] | null>(null)
  const [loadingArticles, setLoadingArticles] = useState(false)
  const [businesses, setBusinesses] = useState<DiscoverBusiness[]>([])
  const [loadingBusinesses, setLoadingBusinesses] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const businessDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Lazy-load articles on first open
  useEffect(() => {
    if (!open || articles !== null) return
    setLoadingArticles(true)
    getPublishedArticles()
      .then(setArticles)
      .catch(() => setArticles([]))
      .finally(() => setLoadingArticles(false))
  }, [open, articles])

  // Business search — debounced, only when query has 2+ chars
  useEffect(() => {
    if (businessDebounceRef.current) clearTimeout(businessDebounceRef.current)
    const q = query.trim()
    if (q.length < 2) { setBusinesses([]); return }
    businessDebounceRef.current = setTimeout(() => {
      setLoadingBusinesses(true)
      findDiscoverBusinesses({ query: q, limit: 4 })
        .then(setBusinesses)
        .catch(() => setBusinesses([]))
        .finally(() => setLoadingBusinesses(false))
    }, 300)
    return () => { if (businessDebounceRef.current) clearTimeout(businessDebounceRef.current) }
  }, [query])

  // Click outside to close
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  // Ctrl+K / Cmd+K to focus; Escape to close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
      if (e.key === 'Escape' && open) {
        setOpen(false)
        setActiveIndex(-1)
        inputRef.current?.blur()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open])

  const q = query.trim().toLowerCase()

  // Context-aware nav filtering
  const contextNavItems = useMemo(() => {
    const inContext = NAV_ITEMS.filter((item) => item.context.includes(dashContext))
    if (dashContext === 'p-dashboard') {
      return filterNavItemsForSecretariado(inContext, isTempProfessional, secretariadoPermissions)
    }
    if (dashContext === 'b-dashboard') {
      return filterNavItemsForSecretariado(inContext, isBSecretariado, bPermissions)
    }
    return inContext
  }, [dashContext, isTempProfessional, secretariadoPermissions, isBSecretariado, bPermissions])

  const filteredNav = q
    ? contextNavItems.filter(item => item.label.toLowerCase().includes(q))
    : contextNavItems.filter(item => item.quickAccess)

  // Articles — only in dashboards (help is dashboard-specific)
  const showArticles = dashContext !== 'outside'
  const filteredArticles = showArticles && articles
    ? (q
        ? articles.filter(a =>
            a.title.toLowerCase().includes(q) ||
            a.excerpt?.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q)
          ).slice(0, 5)
        : articles.slice(0, 3))
    : []

  // Business results — shown when there's a query (any context)
  const filteredBusinesses = businesses

  type Result =
    | { type: 'nav'; item: NavItem }
    | { type: 'article'; article: HelpArticle }
    | { type: 'business'; business: DiscoverBusiness }

  const allResults: Result[] = [
    ...filteredNav.map(item => ({ type: 'nav' as const, item })),
    ...filteredArticles.map(article => ({ type: 'article' as const, article })),
    ...filteredBusinesses.map(business => ({ type: 'business' as const, business })),
  ]

  const navigate = useCallback((href: string) => {
    setOpen(false)
    setQuery('')
    setActiveIndex(-1)
    if (panelGate) {
      panelGate.tryNavigate(href, router.push)
    } else {
      router.push(href)
    }
  }, [router, panelGate])

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex(i => Math.min(i + 1, allResults.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      const result = allResults[activeIndex]
      if (result.type === 'nav') navigate(result.item.href)
      else if (result.type === 'article') navigate(`/p/dashboard/help/${result.article.slug}`)
      else navigate(`/${result.business.slug}`)
    }
  }

  const isLoading = loadingArticles || loadingBusinesses
  const isEmpty = q.length > 0 && allResults.length === 0 && !isLoading

  // Section start indices for keyboard nav highlighting
  const navStart = 0
  const articleStart = filteredNav.length
  const businessStart = articleStart + filteredArticles.length

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      {/* Input bar */}
      <div
        className={`flex items-center gap-2 rounded-xl px-3 py-1.5 h-9 transition-all ${
          open
            ? 'bg-surface-container-lowest dark:bg-surface-container-lowest ring-2 ring-primary/30'
            : 'bg-surface-container dark:bg-surface-container hover:bg-surface-container-high dark:hover:bg-surface-container-high'
        }`}
      >
        <Search className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setActiveIndex(-1) }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Buscar…"
          className="flex-1 min-w-0 bg-transparent text-sm text-on-surface dark:text-on-surface placeholder-on-surface-variant/40 dark:placeholder-on-surface-variant/40 focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => { setQuery(''); setActiveIndex(-1); inputRef.current?.focus() }}
            className="shrink-0 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="hidden lg:inline-flex items-center gap-0.5 text-[10px] font-medium text-on-surface-variant/35 shrink-0 select-none">
            ⌘K
          </kbd>
        )}
      </div>

      {/* Dropdown */}
      {open && (
        <div
          className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-[440px] max-w-[calc(100vw-2rem)] rounded-2xl overflow-hidden z-[200]"
          style={{ boxShadow: '0 8px 40px rgba(0,80,97,0.18), 0 2px 8px rgba(0,0,0,0.12)' }}
        >
          <div className="max-h-[400px] overflow-y-auto bg-surface-container-lowest dark:bg-surface-container-lowest">

            {/* ── Nav items ── */}
            {filteredNav.length > 0 && (
              <section>
                <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/50">
                  {q ? 'Navegação' : 'Acesso rápido'}
                </p>
                {filteredNav.map((item, i) => {
                  const Icon = item.icon
                  const active = activeIndex === navStart + i
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => navigate(item.href)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors cursor-pointer text-left ${
                        active
                          ? 'bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary'
                          : 'text-on-surface dark:text-on-surface hover:bg-surface-container dark:hover:bg-surface-container'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-primary' : 'text-on-surface-variant'}`} />
                      <span className="font-medium flex-1">{item.label}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant/30 shrink-0" />
                    </button>
                  )
                })}
              </section>
            )}

            {/* ── Help articles (only in dashboards) ── */}
            {showArticles && (
              <>
                {loadingArticles && (
                  <div className="flex items-center gap-2 px-4 py-3 text-xs text-on-surface-variant/50">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando artigos…
                  </div>
                )}
                {!loadingArticles && filteredArticles.length > 0 && (
                  <section>
                    <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/50">
                      Artigos de ajuda
                    </p>
                    {filteredArticles.map((article, i) => {
                      const active = activeIndex === articleStart + i
                      return (
                        <button
                          key={article.id}
                          type="button"
                          onClick={() => navigate(`/p/dashboard/help/${article.slug}`)}
                          className={`w-full flex items-start gap-3 px-4 py-2.5 text-sm transition-colors cursor-pointer text-left ${
                            active
                              ? 'bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary'
                              : 'text-on-surface dark:text-on-surface hover:bg-surface-container dark:hover:bg-surface-container'
                          }`}
                        >
                          <HelpCircle className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-primary' : 'text-on-surface-variant'}`} />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium truncate">{article.title}</p>
                            {article.excerpt && (
                              <p className="text-xs text-on-surface-variant truncate mt-0.5 leading-relaxed">{article.excerpt}</p>
                            )}
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant/30 shrink-0 mt-0.5" />
                        </button>
                      )
                    })}
                  </section>
                )}
              </>
            )}

            {/* ── Business public pages (any context, requires query) ── */}
            {q.length >= 2 && (
              <>
                {loadingBusinesses && (
                  <div className="flex items-center gap-2 px-4 py-3 text-xs text-on-surface-variant/50">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Buscando clínicas…
                  </div>
                )}
                {!loadingBusinesses && filteredBusinesses.length > 0 && (
                  <section>
                    <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/50">
                      Páginas públicas
                    </p>
                    {filteredBusinesses.map((biz, i) => {
                      const active = activeIndex === businessStart + i
                      return (
                        <button
                          key={biz.id}
                          type="button"
                          onClick={() => navigate(`/${biz.slug}`)}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors cursor-pointer text-left ${
                            active
                              ? 'bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary'
                              : 'text-on-surface dark:text-on-surface hover:bg-surface-container dark:hover:bg-surface-container'
                          }`}
                        >
                          <Store className={`w-4 h-4 shrink-0 ${active ? 'text-primary' : 'text-on-surface-variant'}`} />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium truncate">{biz.display_name}</p>
                            <p className="text-xs text-on-surface-variant truncate mt-0.5">
                              {biz.specialty ?? ''}
                              {biz.specialty && (biz.display_city || biz.city) ? ' · ' : ''}
                              {biz.display_city || biz.city}
                            </p>
                          </div>
                          <span className="text-[10px] text-on-surface-variant/40 shrink-0">/{biz.slug}</span>
                        </button>
                      )
                    })}
                  </section>
                )}
              </>
            )}

            {/* ── Empty state ── */}
            {isEmpty && (
              <div className="px-4 py-8 text-center">
                <Search className="w-6 h-6 mx-auto mb-2 text-on-surface-variant/30" />
                <p className="text-sm text-on-surface-variant/60">Nenhum resultado para &ldquo;{query}&rdquo;</p>
              </div>
            )}
          </div>

          {/* Footer hints */}
          <div className="flex items-center gap-4 px-4 py-2 bg-surface-container-low dark:bg-surface-container-low border-t border-outline-variant/20 text-[11px] text-on-surface-variant/40">
            <span>↑↓ navegar</span>
            <span>↵ abrir</span>
            <span>Esc fechar</span>
          </div>
        </div>
      )}
    </div>
  )
}
