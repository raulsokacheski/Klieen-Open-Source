import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import {
  getAdminTickets,
  getAdminTicketCounts,
  type TicketStatus,
  type TicketPriority,
  type TicketSenderType,
  type TicketCategory,
} from '@/lib/actions/tickets'
import { TAX_ID_OWNERSHIP_REVIEW_CATEGORY } from '@/lib/business/tax-id-ownership-review'
import { TicketsTable } from './TicketsClient'
import { Building2, LifeBuoy, Search, ShieldQuestion, Sparkles, User, type LucideIcon } from 'lucide-react'

interface Props {
  searchParams: Promise<{
    page?: string
    status?: string
    priority?: string
    type?: string
    category?: string
    q?: string
  }>
}

export const metadata = { title: 'Chamados de suporte' }

function ticketsListPath(opts: {
  status: string
  priority: string
  type: string
  category: string
  q: string
  page?: number
}) {
  const sp = new URLSearchParams()
  sp.set('status', opts.status)
  sp.set('priority', opts.priority)
  sp.set('type', opts.type)
  sp.set('category', opts.category)
  if (opts.q.trim()) sp.set('q', opts.q.trim())
  if (opts.page && opts.page > 1) sp.set('page', String(opts.page))
  const qs = sp.toString()
  return qs ? `/admin/tickets?${qs}` : '/admin/tickets'
}

export default async function AdminTicketsPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const status = (params.status as TicketStatus | 'all') || 'all'
  const priority = (params.priority as TicketPriority | 'all') || 'all'
  const type = (params.type as TicketSenderType | 'all') || 'all'
  const category = (params.category as TicketCategory | 'all') || 'all'
  const search = params.q ?? ''

  const [{ items, total }, counts] = await Promise.all([
    getAdminTickets(page, {
      status: status !== 'all' ? status : undefined,
      priority: priority !== 'all' ? priority : undefined,
      senderType: type !== 'all' ? type : undefined,
      category: category !== 'all' ? category : undefined,
      search: search || undefined,
    }),
    getAdminTicketCounts(),
  ])

  const totalPages = Math.ceil(total / 20)
  const totalAll = Object.values(counts).reduce((a, b) => a + b, 0)

  const statusChips: [string, string, string][] = [
    ['all', 'Todos', `${totalAll}`],
    ['open', 'Abertos', String(counts.open)],
    ['in_progress', 'Em andamento', String(counts.in_progress)],
    ['resolved', 'Resolvidos', String(counts.resolved)],
    ['closed', 'Fechados', String(counts.closed)],
  ]

  const typeChips: [string, string, LucideIcon][] = [
    ['all', 'Todos', Sparkles],
    ['business', 'Empresa', Building2],
    ['client', 'Cliente', User],
  ]

  const categoryChips: [string, string, LucideIcon][] = [
    ['all', 'Todas categorias', Sparkles],
    [TAX_ID_OWNERSHIP_REVIEW_CATEGORY, 'Titularidade CPF/CNPJ', ShieldQuestion],
  ]

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-6 px-4 py-5 sm:space-y-8 sm:p-6">
      {/* Hero */}
      <header className="relative overflow-hidden rounded-3xl border border-primary/20 bg-surface-container-low p-5 shadow-sm ring-1 ring-primary/10 dark:bg-surface-container dark:ring-primary/15 sm:p-6">
        <div
          className="pointer-events-none absolute -right-6 -top-20 h-48 w-48 rounded-full bg-primary/15 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-16 left-1/4 h-36 w-56 rounded-full bg-secondary/10 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 gap-4">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/25 to-primary/5 text-primary shadow-inner ring-1 ring-primary/20">
              <LifeBuoy className="h-7 w-7" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-primary">
                Central de suporte
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">
                Chamados
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-on-surface-variant">
                <span className="tabular-nums font-semibold text-on-surface">{total.toLocaleString()}</span>
                {' · '}
                resultado{total !== 1 ? 's' : ''} com os filtros atuais
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-start rounded-2xl border border-outline-variant/30 bg-surface/80 px-3 py-2 text-xs text-on-surface-variant backdrop-blur-sm dark:bg-surface-container-high/40">
            <Sparkles className="h-3.5 w-3.5 text-tertiary" aria-hidden />
            <span className="hidden sm:inline">Priorize urgências na fila</span>
            <span className="sm:hidden">Fila ativa</span>
          </div>
        </div>
      </header>

      {/* Filtros em painéis */}
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <section
          className="rounded-3xl border border-outline-variant/25 bg-surface-container-low/90 p-4 shadow-sm dark:bg-surface-container/90 sm:p-5"
          aria-label="Filtrar por status"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-outline">Pipeline</h2>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
              {totalAll} total
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {statusChips.map(([val, label, count]) => {
              const active = (status === 'all' && val === 'all') || status === val
              return (
                <a
                  key={val}
                  href={ticketsListPath({
                    status: val,
                    priority,
                    type,
                    category,
                    q: search,
                  })}
                  className={[
                    'group flex min-w-0 cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all active:scale-[0.98]',
                    active
                      ? 'border-primary/40 bg-primary text-on-primary shadow-md shadow-primary/20 ring-2 ring-primary/25'
                      : 'border-outline-variant/30 bg-surface-container-high/80 text-on-surface-variant hover:border-primary/25 hover:bg-surface-container-highest hover:text-on-surface dark:bg-surface-container-high/50',
                  ].join(' ')}
                >
                  <span className="truncate">{label}</span>
                  <span
                    className={[
                      'tabular-nums rounded-lg px-1.5 py-0.5 text-[10px] font-bold',
                      active ? 'bg-white/20 text-on-primary' : 'bg-outline/10 text-outline group-hover:text-on-surface-variant',
                    ].join(' ')}
                  >
                    {count}
                  </span>
                </a>
              )
            })}
          </div>
        </section>

        <section
          className="rounded-3xl border border-outline-variant/25 bg-surface-container-low/90 p-4 shadow-sm dark:bg-surface-container/90 sm:p-5"
          aria-label="Filtrar por origem"
        >
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-outline">Origem</h2>
          <div className="flex flex-wrap gap-2">
            {typeChips.map(([val, label, Icon]) => {
              const active = type === val || (type === 'all' && val === 'all')
              return (
                <a
                  key={val}
                  href={ticketsListPath({
                    status,
                    priority,
                    type: val,
                    category,
                    q: search,
                  })}
                  className={[
                    'flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all active:scale-[0.98]',
                    active
                      ? 'border-secondary/50 bg-secondary text-on-secondary shadow-md shadow-secondary/15 ring-2 ring-secondary/20'
                      : 'border-outline-variant/30 bg-surface-container-high/80 text-on-surface-variant hover:border-secondary/30 hover:bg-surface-container-highest hover:text-on-surface dark:bg-surface-container-high/50',
                  ].join(' ')}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 opacity-90" aria-hidden />
                  {label}
                </a>
              )
            })}
          </div>
        </section>
      </div>

      <section
        className="rounded-3xl border border-outline-variant/25 bg-surface-container-low/90 p-4 shadow-sm dark:bg-surface-container/90 sm:p-5"
        aria-label="Filtrar por categoria"
      >
        <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-outline">Categoria</h2>
        <div className="flex flex-wrap gap-2">
          {categoryChips.map(([val, label, Icon]) => {
            const active = category === val || (category === 'all' && val === 'all')
            return (
              <a
                key={val}
                href={ticketsListPath({
                  status,
                  priority,
                  type,
                  category: val,
                  q: search,
                })}
                className={[
                  'flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all active:scale-[0.98]',
                  active
                    ? 'border-warning/50 bg-warning/15 text-warning shadow-md shadow-warning/10 ring-2 ring-warning/20'
                    : 'border-outline-variant/30 bg-surface-container-high/80 text-on-surface-variant hover:border-warning/30 hover:bg-surface-container-highest hover:text-on-surface dark:bg-surface-container-high/50',
                ].join(' ')}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 opacity-90" aria-hidden />
                {label}
              </a>
            )
          })}
        </div>
      </section>

      {/* Busca estilo “command bar” */}
      <form
        method="GET"
        action="/admin/tickets"
        className="flex flex-col gap-3 rounded-3xl border border-outline-variant/30 bg-gradient-to-br from-surface-container-high/60 to-surface-container-low/40 p-3 shadow-inner dark:from-surface-container-high/30 dark:to-surface-container/40 sm:flex-row sm:items-center sm:gap-3 sm:p-2 sm:pl-3"
      >
        <input type="hidden" name="status" value={status} />
        <input type="hidden" name="priority" value={priority} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="category" value={category} />
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
            aria-hidden
          />
          <input
            name="q"
            defaultValue={search}
            placeholder="Buscar por assunto…"
            className="min-h-11 w-full rounded-2xl border border-outline-variant/30 bg-surface py-2.5 pl-10 pr-3 text-sm text-on-surface shadow-sm transition placeholder:text-on-surface-variant/50 focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/25 dark:bg-surface-container-high sm:max-w-xl"
          />
        </div>
        <button
          type="submit"
          className="gradient-primary flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-bold text-on-primary shadow-md shadow-primary/25 transition hover:brightness-110 active:scale-[0.99] sm:h-10 sm:px-5"
        >
          <Search className="h-4 w-4 opacity-90 sm:hidden" aria-hidden />
          Buscar
        </button>
      </form>

      <TicketsTable tickets={items} adminUserId={user.id} />

      {totalPages > 1 && (
        <nav
          className="flex flex-col gap-3 rounded-3xl border border-outline-variant/25 bg-surface-container-low/80 px-4 py-4 dark:bg-surface-container/80 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          aria-label="Paginação"
        >
          <p className="text-center text-xs font-medium text-outline sm:text-left">
            Página <span className="tabular-nums text-on-surface">{page}</span> de{' '}
            <span className="tabular-nums text-on-surface">{totalPages}</span>
          </p>
          <div className="flex gap-2 sm:justify-end">
            {page > 1 && (
              <a
                href={ticketsListPath({ status, priority, type, category, q: search, page: page - 1 })}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-2xl border border-outline-variant/35 bg-surface px-4 py-2.5 text-center text-xs font-semibold text-on-surface-variant transition hover:border-primary/35 hover:bg-surface-container-high hover:text-primary sm:flex-initial"
              >
                ← Anterior
              </a>
            )}
            {page < totalPages && (
              <a
                href={ticketsListPath({ status, priority, type, category, q: search, page: page + 1 })}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-center text-xs font-semibold text-primary transition hover:bg-primary/20 sm:flex-initial"
              >
                Próxima →
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  )
}
