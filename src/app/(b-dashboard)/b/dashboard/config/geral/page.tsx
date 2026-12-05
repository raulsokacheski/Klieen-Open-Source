import { Settings2, CalendarCog } from 'lucide-react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { AgendamentoToggles } from './AgendamentoToggles'

export const metadata = { title: 'Config. do Painel — Geral' }

export default async function BConfigGeralPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 sm:gap-8">

      {/* ── Page header ── */}
      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-4 py-4 sm:px-6 sm:py-5 flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-primary/10 text-primary shrink-0 self-start sm:self-auto">
            <Settings2 className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold tracking-widest text-outline uppercase mb-0.5">
              Configurações
            </p>
            <h1 className="text-base sm:text-lg font-extrabold text-on-surface leading-tight">Geral</h1>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Configurações gerais da conta do negócio e do painel
            </p>
          </div>
        </div>
      </div>

      {/* ── Agendamento (live toggles) ── */}
      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-4 py-4 sm:px-6 border-b border-outline-variant/30 bg-surface-container-low/50 flex flex-col gap-3 sm:flex-row sm:items-center">
          <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/10 text-primary shrink-0 self-start sm:self-auto">
            <CalendarCog className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-on-surface">Agendamento</h2>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Comportamento do fluxo de pedidos e da página pública
            </p>
          </div>
        </div>
        <AgendamentoToggles
          initialBlockMultipleBookings={business.block_multiple_active_bookings ?? true}
          initialLateTolerance={business.late_tolerance_minutes ?? 0}
        />
      </div>

    </div>
  )
}
