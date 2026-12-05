import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { Bug, ShieldAlert } from 'lucide-react'
import { CronDebugRunner } from './cron-debug-runner'

export const metadata = { title: 'Depuração de cron' }

export default async function AdminCronDebugPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-8">
      <div className="flex items-center gap-3">
        <Bug className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-xl font-bold text-on-surface">Depuração de cron</h1>
          <p className="text-xs text-outline">
            Testar crons internos: atrasados e lembretes WhatsApp antecipados.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-outline-variant/30 bg-warning-container/15 px-4 py-3 text-xs text-on-surface-variant flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-warning mt-0.5 shrink-0" />
        <p>
          Use apenas para diagnóstico. Em produção o lembrete &quot;perto&quot; roda via Vercel Cron a cada
          15 min (<span className="font-mono">send-advance-reminders</span> em vercel.json). O monitor
          Evolution roda a cada 5 min (<span className="font-mono">check-evolution-health</span>).
          Outros jobs externos, se necessário:
          <span className="font-mono"> /api/internal/cron/mark-late-schedules</span>
          {', '}
          <span className="font-mono">/api/internal/cron/send-advance-reminders</span>
          {' '}(recomendado a cada 15 min) e{' '}
          <span className="font-mono">/api/internal/cron/send-professional-agenda-preview</span>
          {' '}(recomendado ~18h BRT) e{' '}
          <span className="font-mono">/api/internal/cron/purge-verification-documents</span>
          {' '}(recomendado 1× ao dia) e{' '}
          <span className="font-mono">/api/internal/cron/expire-asaas-pending-checkouts</span>
          {' '}(recomendado a cada 1 hora).
        </p>
      </div>

      <CronDebugRunner />
    </div>
  )
}
