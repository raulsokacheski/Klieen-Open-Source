import { getAdminStats, getAdminGrowthCounts } from '@/lib/actions/admin'
import { getAdminPlansOverview } from '@/lib/actions/admin-plans'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminTicketCounts } from '@/lib/actions/tickets'
import { isSimplifiedPublicPageEnabled, isBetaSignupGateEnabled } from '@/lib/platform/platform-settings'
import { createClient } from '@/lib/db-client/server'
import { redirect } from 'next/navigation'
import { Building2, Users, CalendarDays, Clock, ShieldCheck, LifeBuoy, UserPlus, SlidersHorizontal } from 'lucide-react'
import { PlatformLockToggle } from './PlatformLockToggle'
import { BetaSignupGateToggle } from './BetaSignupGateToggle'

export const metadata = { title: 'Visão geral' }

const PT = 'pt-BR' as const

export default async function AdminDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const [stats, ticketCounts, growthCounts, plansOverview] = await Promise.all([
    getAdminStats(),
    getAdminTicketCounts(),
    getAdminGrowthCounts(),
    getAdminPlansOverview(),
  ])

  const openTickets = ticketCounts.open + ticketCounts.in_progress
  const newSignupsTotal = growthCounts.newUsers7d + growthCounts.newBusinesses7d

  const isFullAccess = admin.role === 'full_access'
  const simplifiedPageEnabled = isFullAccess ? await isSimplifiedPublicPageEnabled() : false
  const betaSignupGateEnabled = isFullAccess ? await isBetaSignupGateEnabled() : false

  const statCards = [
    {
      label: 'Negócios',
      value: stats.businesses,
      icon: Building2,
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'Usuários',
      value: stats.users,
      icon: Users,
      color: 'text-secondary',
      bg: 'bg-secondary/10',
    },
    {
      label: 'Reservas',
      value: stats.bookings,
      icon: CalendarDays,
      color: 'text-tertiary',
      bg: 'bg-tertiary/10',
    },
    {
      label: 'Reservas pendentes',
      value: stats.pendingBookings,
      icon: Clock,
      color: 'text-warning',
      bg: 'bg-warning/10',
    },
    {
      label: 'Chamados em aberto',
      value: openTickets,
      icon: LifeBuoy,
      color: openTickets > 0 ? 'text-error' : 'text-tertiary',
      bg:    openTickets > 0 ? 'bg-error/10'  : 'bg-tertiary/10',
    },
  ]

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-4 sm:space-y-8 sm:p-6 sm:pb-6">
      {/* Header */}
      <div className="flex min-w-0 items-start gap-3 sm:items-center">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl gradient-primary">
          <ShieldCheck className="h-5 w-5 text-on-primary" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-on-surface sm:text-2xl">Visão geral</h1>
          <p className="text-sm text-outline">
            {admin.role === 'full_access' ? 'Super Admin · acesso total à plataforma' : 'Admin de suporte · operações e atendimento'}
          </p>
        </div>
      </div>

      {/* Configurações da plataforma (somente super admin) */}
      {isFullAccess && (
        <div>
          <p className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-outline">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Configurações da plataforma
          </p>
          <PlatformLockToggle initialEnabled={simplifiedPageEnabled} />
          <div className="mt-3">
            <BetaSignupGateToggle initialEnabled={betaSignupGateEnabled} />
          </div>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {statCards.map(({ label, value, icon: Icon, color, bg }) => (
          <div
            key={label}
            className="flex min-h-[5.5rem] flex-col gap-2 rounded-2xl bg-surface-container-low p-4 dark:bg-surface-container sm:min-h-0 sm:gap-3 sm:p-5"
          >
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}>
              <Icon className={`h-5 w-5 ${color}`} />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold tabular-nums text-on-surface sm:text-2xl">
                {value.toLocaleString(PT)}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-outline sm:text-xs">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Recent signups */}
      <div>
        <p className="mb-3 text-xs font-extrabold uppercase tracking-widest text-outline">
          Cadastros recentes (7 dias)
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {([
            [
              'users',
              'Novos usuários',
              growthCounts.newUsers7d,
              'bg-secondary/10 text-secondary',
              '/admin/cadastros?tab=users',
            ],
            [
              'businesses',
              'Novos negócios',
              growthCounts.newBusinesses7d,
              'bg-primary/10 text-primary',
              '/admin/cadastros?tab=businesses',
            ],
            [
              'all',
              'Ver todos',
              newSignupsTotal,
              newSignupsTotal > 0 ? 'bg-warning-container/40 text-warning' : 'bg-outline/10 text-outline',
              '/admin/cadastros',
            ],
          ] as [string, string, number, string, string][]).map(([key, label, count, cls, href]) => (
            <a
              key={key}
              href={href}
              className="flex min-h-[4.5rem] cursor-pointer flex-col gap-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 transition-colors hover:bg-surface-container-highest/50 active:bg-surface-container-high/80 dark:bg-surface-container"
            >
              <span className={`inline-flex self-start items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls}`}>
                {key === 'all' ? <UserPlus className="h-3 w-3" /> : null}
                {label}
              </span>
              <p className="text-2xl font-bold tabular-nums text-on-surface">{count.toLocaleString(PT)}</p>
            </a>
          ))}
        </div>
      </div>

      {/* Ticket breakdown */}
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-outline mb-3">
          Chamados por status
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {([
            ['open',        'Abertos',       'bg-warning-container/40 text-warning',   ticketCounts.open],
            ['in_progress', 'Em andamento',  'bg-primary/10 text-primary',             ticketCounts.in_progress],
            ['resolved',    'Resolvidos',    'bg-tertiary/10 text-tertiary',           ticketCounts.resolved],
            ['closed',      'Fechados',      'bg-outline/10 text-outline',             ticketCounts.closed],
          ] as [string, string, string, number][]).map(([status, label, cls, count]) => (
            <a
              key={status}
              href={`/admin/tickets?status=${status}`}
              className="flex min-h-[4.5rem] cursor-pointer flex-col gap-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 transition-colors hover:bg-surface-container-highest/50 active:bg-surface-container-high/80 dark:bg-surface-container"
            >
              <span className={`inline-flex self-start items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls}`}>
                {label}
              </span>
              <p className="text-2xl font-bold text-on-surface">{count.toLocaleString(PT)}</p>
            </a>
          ))}
        </div>
      </div>

      {/* Quick links */}
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-outline mb-3">
          Ações rápidas
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              href: '/admin/contas',
              label: 'Contas',
              desc:
                growthCounts.newUsers7d === 0
                  ? 'Contas, negócios e planos no mesmo lugar'
                  : `${growthCounts.newUsers7d} conta${growthCounts.newUsers7d !== 1 ? 's' : ''} nova${growthCounts.newUsers7d !== 1 ? 's' : ''} nos últimos 7 dias`,
            },
            { href: '/admin/bookings',   label: 'Todas as reservas',  desc: 'Listar e filtrar todos os pedidos de agendamento' },
            { href: '/admin/bookings?status=pending', label: 'Fila de suporte', desc: 'Reservas pendentes que podem precisar de atenção' },
            {
              href: '/admin/tickets',
              label: 'Chamados de suporte',
              desc:
                openTickets === 0
                  ? 'Nenhum chamado em aberto'
                  : openTickets === 1
                    ? '1 chamado em aberto aguardando resposta'
                    : `${openTickets} chamados em aberto aguardando resposta`,
            },
            {
              href: '/admin/cadastros',
              label: 'Cadastros recentes',
              desc:
                newSignupsTotal === 0
                  ? 'Nenhum cadastro nos últimos 7 dias'
                  : newSignupsTotal === 1
                    ? '1 cadastro novo nos últimos 7 dias'
                    : `${newSignupsTotal} cadastros novos nos últimos 7 dias`,
            },
            {
              href: '/admin/plans',
              label: 'Planos de assinatura',
              desc: `${plansOverview.paidBusinesses} negócio${plansOverview.paidBusinesses !== 1 ? 's' : ''} em planos pagos`,
            },
          ].map(({ href, label, desc }) => (
            <a
              key={href}
              href={href}
              className="flex cursor-pointer flex-col gap-1 rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 transition-colors hover:bg-surface-container-highest/50 dark:bg-surface-container"
            >
              <span className="text-sm font-semibold text-on-surface">{label}</span>
              <span className="text-xs text-outline">{desc}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
