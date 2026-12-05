import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminGrowthCounts, getAdminRecentSignups } from '@/lib/actions/admin'
import { relativeTimeLabel } from '@/lib/admin-growth'
import { AdminFilterChips, AdminNewBadge } from '@/app/(admin)/components/AdminFilterChips'
import { Building2, ExternalLink, Mail, UserPlus, Users } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string; tab?: string }>
}

export const metadata = { title: 'Cadastros recentes' }

function cadastrosPath(opts: { tab: string; page?: number }) {
  const sp = new URLSearchParams()
  sp.set('tab', opts.tab)
  if (opts.page && opts.page > 1) sp.set('page', String(opts.page))
  return `/admin/cadastros?${sp.toString()}`
}

export default async function AdminCadastrosPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const tab = (params.tab as 'all' | 'users' | 'businesses') || 'all'

  const [counts, { items, total }] = await Promise.all([
    getAdminGrowthCounts(),
    getAdminRecentSignups(page, tab),
  ])

  const totalPages = Math.ceil(total / 20)
  const totalRecent = counts.newUsers7d + counts.newBusinesses7d

  const tabChips = [
    { value: 'all', label: 'Todos', count: totalRecent, href: cadastrosPath({ tab: 'all' }) },
    { value: 'users', label: 'Usuários', count: counts.newUsers7d, href: cadastrosPath({ tab: 'users' }) },
    {
      value: 'businesses',
      label: 'Negócios',
      count: counts.newBusinesses7d,
      href: cadastrosPath({ tab: 'businesses' }),
    },
  ]

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-6 px-4 py-5 sm:space-y-8 sm:p-6">
      <header className="relative overflow-hidden rounded-3xl border border-secondary/20 bg-surface-container-low p-5 shadow-sm ring-1 ring-secondary/10 dark:bg-surface-container dark:ring-secondary/15 sm:p-6">
        <div
          className="pointer-events-none absolute -right-6 -top-20 h-48 w-48 rounded-full bg-secondary/15 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-secondary/25 to-secondary/5 text-secondary shadow-inner ring-1 ring-secondary/20">
              <UserPlus className="h-7 w-7" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-secondary">
                Últimos 7 dias
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">
                Cadastros recentes
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-on-surface-variant">
                <span className="font-semibold tabular-nums text-on-surface">{counts.newUsers7d}</span> usuários e{' '}
                <span className="font-semibold tabular-nums text-on-surface">{counts.newBusinesses7d}</span> negócios
                novos na plataforma.
              </p>
            </div>
          </div>
        </div>
      </header>

      <AdminFilterChips title="Exibir" chips={tabChips} activeValue={tab} totalLabel={`${total} resultado${total !== 1 ? 's' : ''}`} />

      {items.length === 0 ? (
        <div className="rounded-2xl bg-surface-container-low py-12 text-center text-sm text-outline dark:bg-surface-container">
          Nenhum cadastro nos últimos 7 dias com os filtros atuais.
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={`${item.type}-${item.id}`}
              className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 dark:bg-surface-container"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 gap-3">
                  <div
                    className={[
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      item.type === 'user' ? 'bg-secondary/10 text-secondary' : 'bg-primary/10 text-primary',
                    ].join(' ')}
                  >
                    {item.type === 'user' ? (
                      <Users className="h-5 w-5" />
                    ) : (
                      <Building2 className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-on-surface">{item.title}</p>
                      <AdminNewBadge />
                      <span className="rounded-full bg-outline/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-outline">
                        {item.type === 'user' ? 'Usuário' : 'Negócio'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-on-surface-variant">{item.subtitle}</p>
                    <p className="mt-1 text-[11px] text-outline">{relativeTimeLabel(item.created_at)}</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {item.type === 'user' && item.email ? (
                    <a
                      href={`mailto:${item.email}`}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/30 bg-surface-container-high/80 px-3 py-2 text-xs font-medium text-on-surface-variant transition-colors hover:text-primary"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      E-mail
                    </a>
                  ) : null}
                  <a
                    href={item.href}
                    target={item.type === 'business' ? '_blank' : undefined}
                    rel={item.type === 'business' ? 'noopener noreferrer' : undefined}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
                  >
                    {item.type === 'user' ? 'Ver na lista' : 'Página pública'}
                    {item.type === 'business' ? <ExternalLink className="h-3.5 w-3.5" /> : null}
                  </a>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-low px-4 py-3 dark:bg-surface-container sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-xs text-outline sm:text-left">
            Página {page} de {totalPages}
          </p>
          <div className="flex gap-2 sm:justify-end">
            {page > 1 && (
              <a
                href={cadastrosPath({ tab, page: page - 1 })}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-lg bg-surface-container px-3 py-2 text-center text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 sm:flex-initial"
              >
                Anterior
              </a>
            )}
            {page < totalPages && (
              <a
                href={cadastrosPath({ tab, page: page + 1 })}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-lg bg-primary/10 px-3 py-2 text-center text-xs font-medium text-primary transition-colors hover:bg-primary/20 sm:flex-initial"
              >
                Próxima
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
