import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { DangerZoneClient } from '@/components/DangerZoneClient'
import { ShieldAlert } from 'lucide-react'

export const metadata = { title: 'Configurações — Zona Perigosa' }

export default async function ZonaPerigo() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-ambient overflow-hidden">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 flex items-center gap-3 bg-error-container/30">
        <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-error-container/30 text-error shrink-0">
          <ShieldAlert className="w-5 h-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-error">Zona Perigosa</h2>
          <p className="text-xs text-error">Excluir permanentemente sua conta</p>
        </div>
      </div>

      <DangerZoneClient
        userEmail={user.email ?? ''}
        mode="account"
      />
    </div>
  )
}
