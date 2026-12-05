import { redirect } from 'next/navigation'
import { Bell, ShieldAlert } from 'lucide-react'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import {
  listAdminPushBroadcastHistory,
  listAdminPushRecipients,
} from '@/lib/actions/admin-push'
import { AdminPushForm } from './AdminPushForm'

export const metadata = { title: 'Push FCM — Admin' }

export default async function AdminPushNotificationsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  const [listed, history] = await Promise.all([
    listAdminPushRecipients({ appVariant: 'prod' }),
    listAdminPushBroadcastHistory(),
  ])
  const initialRecipients = 'recipients' in listed ? listed.recipients : []
  const listError = 'error' in listed ? listed.error : null
  const initialHistory = 'items' in history ? history.items : []
  const historyError = 'error' in history ? history.error : null

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6 px-4 py-4 sm:p-6">
      <div className="flex min-w-0 items-center gap-3">
        <Bell className="h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold text-on-surface sm:text-xl">
            Push FCM manual
          </h1>
          <p className="text-xs text-outline">
            Envie avisos para apps com token registrado. Só usuários com dispositivo ativo.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-outline-variant/30 bg-warning-container/15 px-4 py-3 text-xs text-on-surface-variant">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p>
          Cada envio entra no histórico abaixo e no log de auditoria. Prefira o filtro{' '}
          <strong>prod</strong> em avisos reais. Broadcast exige confirmação explícita.
        </p>
      </div>

      {listError ? (
        <p className="rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error">
          {listError}
        </p>
      ) : (
        <AdminPushForm
          initialRecipients={initialRecipients}
          initialHistory={initialHistory}
        />
      )}

      {historyError && (
        <p className="rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error">
          Histórico: {historyError}
        </p>
      )}
    </div>
  )
}
