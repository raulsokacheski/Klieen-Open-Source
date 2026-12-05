import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { DangerZoneClient } from '@/components/DangerZoneClient'
import { ShieldAlert, AlertTriangle, CalendarDays, Users, Briefcase, Clock, Building2 } from 'lucide-react'

export const metadata = { title: 'Config. do Painel — Zona Perigosa' }

export default async function BConfigZonaPerigo() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const impactItems = [
    { icon: Building2,    label: 'Dados da empresa',      desc: 'Nome, perfil, configurações' },
    { icon: CalendarDays, label: 'Agendamentos',           desc: 'Todo o histórico de reservas' },
    { icon: Users,        label: 'Profissionais',          desc: 'Cadastros e horários individuais' },
    { icon: Briefcase,    label: 'Serviços',               desc: 'Todos os serviços cadastrados' },
    { icon: Clock,        label: 'Horários e pausas',      desc: 'Configurações de funcionamento' },
  ]

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl">
      <div className="grid items-start gap-5 lg:grid-cols-[280px_1fr]">

      {/* ── Left sticky panel ── */}
      <div className="lg:sticky lg:top-4 space-y-4">

        {/* Header card */}
        <div className="rounded-3xl border border-error/30 bg-gradient-to-br from-error/10 via-surface-container-low to-surface-container-lowest p-5 shadow-[0_8px_20px_rgba(176,0,32,0.08)]">
          <span className="text-[10px] font-extrabold tracking-widest text-error/70 uppercase mb-1.5 block">
            Configurações
          </span>
          <h1 className="text-xl font-extrabold text-on-surface flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-error" />
            Zona Perigosa
          </h1>
          <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
            As ações desta página são <span className="font-bold text-error">permanentes e irreversíveis</span>.
            Prossiga somente se tiver certeza absoluta.
          </p>
        </div>

        {/* Impact card */}
        <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest shadow-[0_8px_20px_rgba(0,80,97,0.07)] p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-error shrink-0" />
            <span className="text-xs font-extrabold text-on-surface uppercase tracking-wide">O que será excluído</span>
          </div>
          <ul className="space-y-2.5">
            {impactItems.map(({ icon: Icon, label, desc }) => (
              <li key={label} className="flex items-start gap-2.5">
                <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-error/10 text-error shrink-0 mt-0.5">
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-on-surface leading-tight">{label}</span>
                  <span className="text-[10px] text-on-surface-variant leading-tight">{desc}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* ── Right column ── */}
      <div className="rounded-3xl border border-error/25 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(176,0,32,0.06)]">
        {/* Card header */}
        <div className="px-6 py-5 flex items-center gap-3 border-b border-error/15 bg-error/5">
          <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-error/15 text-error shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-on-surface">Ações irreversíveis</h2>
            <p className="text-xs text-on-surface-variant">
              Empresa: <span className="font-semibold text-on-surface">{business.name}</span>
            </p>
          </div>
        </div>

        <DangerZoneClient
          businessName={business.name}
          mode="business"
        />
      </div>
      </div>
    </div>
  )
}
