import { getAdminEvolutionPlatformConfig } from '@/lib/actions/admin-evolution-config'
import { getAdminEvolutionHealthStatus } from '@/lib/actions/admin'
import { EvolutionPlatformConfigPanel } from './EvolutionPlatformConfigPanel'
import { EvolutionHealthMonitorPanel } from './EvolutionHealthMonitorPanel'

export default async function AdminWhatsAppServidorPage() {
  const [config, health] = await Promise.all([
    getAdminEvolutionPlatformConfig(),
    getAdminEvolutionHealthStatus(),
  ])

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-low/50 px-4 py-3 text-sm text-on-surface-variant">
        Configure o servidor Evolution usado por toda a plataforma. Teste a conexão antes de salvar.
      </div>
      {'success' in health ? <EvolutionHealthMonitorPanel initial={health} /> : null}
      <EvolutionPlatformConfigPanel initial={config} />
    </div>
  )
}
