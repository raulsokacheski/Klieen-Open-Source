import { getAdminBusinessVerificationDocuments } from '@/lib/actions/business-verification'
import { parseBusinessAccountStatus } from '@/lib/business/account-status'
import { AdminVerificationDocumentsList } from './AdminVerificationDocumentsList'

type Props = {
  businessId: string
  accountStatus: string | null | undefined
}

export async function AdminBusinessVerificationSection({ businessId, accountStatus }: Props) {
  const status = parseBusinessAccountStatus(accountStatus)
  const documents = await getAdminBusinessVerificationDocuments(businessId)

  // Contas ativas ainda mantêm documentos por até 7 dias (retenção LGPD); ocultar só se não houver nada.
  if (status === 'active' && documents.length === 0) {
    return null
  }

  return (
    <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.03] p-1">
      <p className="px-3 pt-2 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
        Verificação de titularidade
      </p>
      <div className="p-2">
        <AdminVerificationDocumentsList businessId={businessId} documents={documents} />
      </div>
    </div>
  )
}
