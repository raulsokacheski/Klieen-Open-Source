import { getAdminOfficialWhatsAppStatus } from '@/lib/actions/admin'
import { OfficialWhatsAppPanel } from '@/app/(admin)/admin/official-whatsapp/OfficialWhatsAppPanel'

export const metadata = { title: 'WhatsApp — Conexão — Admin' }

export default async function AdminWhatsAppConexaoPage() {
  const status = await getAdminOfficialWhatsAppStatus()

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-low/50 px-4 py-3 text-sm text-on-surface-variant">
        Instância oficial usada quando o estabelecimento não conecta um WhatsApp próprio no painel dele.
      </div>
      <OfficialWhatsAppPanel initialStatus={status} />
    </div>
  )
}
