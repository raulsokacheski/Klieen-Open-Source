import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getMyTickets } from '@/lib/actions/tickets'
import { getPublishedArticles } from '@/lib/actions/help-articles'
import {
  getLatestPublishedRelease,
  hasUnreadChangelog,
} from '@/lib/actions/product-changelog'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { TicketForm } from './TicketForm'
import { TicketList } from './TicketList'
import { DashboardHelpSearch } from './DashboardHelpSearch'
import { HelpNovidadesCard } from './HelpNovidadesCard'
import {
  Calendar,
  Users,
  Settings,
  BookOpen,
  Bell,
  CreditCard,
  ChevronRight,
  Ticket,
} from 'lucide-react'

export const metadata = { title: 'Ajuda — KLIEEN' }

const commonIssues = [
  {
    icon: Calendar,
    title: 'Como configurar minha agenda?',
    description: 'Aprenda a definir horários de atendimento, pausas e dias de folga.',
    category: 'Agenda',
  },
  {
    icon: Users,
    title: 'Como adicionar profissionais?',
    description: 'Veja como cadastrar colaboradores e gerenciar suas especialidades.',
    category: 'Equipe',
  },
  {
    icon: Settings,
    title: 'Configurar serviços e preços',
    description: 'Saiba como criar e editar os serviços oferecidos pela sua clínica.',
    category: 'Serviços',
  },
  {
    icon: BookOpen,
    title: 'Gerenciar solicitações de agendamento',
    description: 'Entenda o fluxo de aprovação e como aceitar ou recusar consultas.',
    category: 'Agendamentos',
  },
  {
    icon: Bell,
    title: 'Notificações e lembretes',
    description: 'Configure como e quando seus pacientes recebem confirmações.',
    category: 'Notificações',
  },
  {
    icon: CreditCard,
    title: 'Planos e cobrança',
    description: 'Entenda os planos disponíveis, upgrades e histórico de pagamentos.',
    category: 'Financeiro',
  },
]

export default async function HelpPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const scope = await getPDashboardScope()
  redirectIfNoPDashboardScope(scope)

  const [tickets, articles, latestRelease, unreadChangelog] = await Promise.all([
    getMyTickets(),
    getPublishedArticles(),
    getLatestPublishedRelease(),
    hasUnreadChangelog(user.id),
  ])

  return (
    <div className="space-y-5">
      <HelpNovidadesCard latest={latestRelease} unread={unreadChangelog} />

      {/* Search bar */}
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-sm">
        <p className="mb-3 text-sm font-semibold text-on-surface-variant uppercase tracking-wide">
          O que você está procurando?
        </p>
        <DashboardHelpSearch articles={articles} />
      </div>

      {/* Common issues */}
      <section>
        <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant px-1">
          Problemas comuns
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {commonIssues.map(({ icon: Icon, title, description, category }) => (
            <a
              key={title}
              href="/ajuda"
              target="_blank"
              rel="noopener noreferrer"
              className="group relative flex flex-col gap-3 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 text-left shadow-sm transition cursor-pointer hover:border-primary/30 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.12), rgba(24,105,125,0.06))' }}
                >
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-on-surface-variant/30 transition group-hover:text-primary/60 mt-2.5" />
              </div>
              <div>
                <span className="mb-1 inline-block rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                  {category}
                </span>
                <h3 className="text-sm font-semibold text-on-surface leading-snug">{title}</h3>
                <p className="mt-1 text-xs text-on-surface-variant leading-relaxed">{description}</p>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* ── Support Tickets ─────────────────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">
            Meus Chamados
          </h2>
          <TicketForm userId={user.id} />
        </div>
        <TicketList tickets={tickets} userId={user.id} />
      </section>

      {/* Contact footer */}
      <div className="flex items-center gap-4 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.12), rgba(24,105,125,0.06))' }}
        >
          <Ticket className="h-5 w-5 text-primary" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-on-surface">Não encontrou o que precisava?</p>
          <p className="text-xs text-on-surface-variant">
            Abra um chamado e nossa equipe de suporte responderá em breve.
          </p>
        </div>
        <TicketForm userId={user.id} />
      </div>
    </div>
  )
}
