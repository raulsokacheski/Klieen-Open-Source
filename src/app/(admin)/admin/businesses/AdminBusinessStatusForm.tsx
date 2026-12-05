'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { adminSetBusinessAccountStatus } from '@/lib/actions/business-verification'
import type { AdminAccountStatusState } from '@/lib/business/business-verification-types'
import {
  ACCOUNT_SUSPENSION_REASON_DEFINITIONS,
  ACCOUNT_SUSPENSION_REASONS,
  parseAccountSuspensionReason,
  type AccountSuspensionReason,
} from '@/lib/business/account-suspension-reasons'
import {
  businessAccountStatusLabel,
  parseBusinessAccountStatus,
  type BusinessAccountStatus,
} from '@/lib/business/account-status'
import { CheckCircle2, Loader2 } from 'lucide-react'

type Props = {
  businessId: string
  accountStatus: string | null | undefined
  verificationNote?: string | null
  suspensionReason?: string | null
}

const initial: AdminAccountStatusState = undefined

const selectClass =
  'min-h-10 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30'

export function AdminBusinessStatusForm({
  businessId,
  accountStatus,
  verificationNote,
  suspensionReason,
}: Props) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(adminSetBusinessAccountStatus, initial)
  const serverStatus = parseBusinessAccountStatus(accountStatus)
  const serverReason =
    serverStatus === 'suspended' ? parseAccountSuspensionReason(suspensionReason) : null

  const [selectedStatus, setSelectedStatus] = useState<BusinessAccountStatus>(serverStatus)
  const [selectedReason, setSelectedReason] = useState<AccountSuspensionReason>(
    serverReason ?? ACCOUNT_SUSPENSION_REASONS[0],
  )

  useEffect(() => {
    if (state && 'success' in state) {
      router.refresh()
    }
  }, [state, router])

  return (
    <form
      action={formAction}
      className="rounded-2xl border border-outline-variant/25 bg-surface-container-high/30 p-4"
    >
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="account_status" value={selectedStatus} />
      {selectedStatus === 'suspended' ? (
        <input type="hidden" name="account_suspension_reason" value={selectedReason} />
      ) : null}

      <p className="text-[11px] font-bold uppercase tracking-wider text-outline">Status da conta</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`status-${businessId}`} className="sr-only">
            Status
          </label>
          <select
            id={`status-${businessId}`}
            value={selectedStatus}
            onChange={(event) => setSelectedStatus(parseBusinessAccountStatus(event.target.value))}
            className={selectClass}
          >
            <option value="active">Ativa</option>
            <option value="pending_verification">Verificação pendente</option>
            <option value="suspended">Suspensa</option>
          </select>
        </div>

        {selectedStatus === 'suspended' ? (
          <div>
            <label
              htmlFor={`suspension-reason-${businessId}`}
              className="mb-1 block text-[11px] font-semibold text-on-surface-variant"
            >
              Motivo da suspensão
            </label>
            <select
              id={`suspension-reason-${businessId}`}
              value={selectedReason}
              onChange={(event) =>
                setSelectedReason(parseAccountSuspensionReason(event.target.value))
              }
              className={selectClass}
            >
              {ACCOUNT_SUSPENSION_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {ACCOUNT_SUSPENSION_REASON_DEFINITIONS[reason].adminLabel}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="hidden sm:block" aria-hidden />
        )}
      </div>

      {selectedStatus === 'suspended' && selectedReason === 'invalid_documents' ? (
        <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
          Com motivo &quot;documentos inválidos&quot;, o titular pode reenviar na tela de suspensão —
          ao enviar, o status volta para verificação pendente automaticamente.
        </p>
      ) : null}

      <div className="mt-3">
        <label
          htmlFor={`verification-note-${businessId}`}
          className="mb-1 block text-[11px] font-semibold text-on-surface-variant"
        >
          Mensagem ao titular (opcional)
        </label>
        <textarea
          id={`verification-note-${businessId}`}
          name="verification_note"
          rows={2}
          defaultValue={verificationNote ?? ''}
          placeholder={
            selectedStatus === 'suspended'
              ? 'Ex.: prazo para regularização, orientações…'
              : 'Ex.: envie Contrato Social para concluir a verificação'
          }
          className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-[20px]">
          {state && 'error' in state ? (
            <p className="text-xs text-error">{state.error}</p>
          ) : null}
          {state && 'success' in state ? (
            <p className="inline-flex items-center gap-1 text-xs text-tertiary">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              Status atualizado com sucesso
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          Salvar {businessAccountStatusLabel(selectedStatus)}
        </button>
      </div>
    </form>
  )
}
