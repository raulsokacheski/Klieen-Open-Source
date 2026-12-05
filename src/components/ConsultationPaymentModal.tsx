'use client'

import { Wallet } from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { saveConsultationBilling } from '@/lib/actions/booking-request'
import {
  BILLING_STATUS_SUMMARY_LABELS,
  billingStatusSummary,
  canRegisterConsultationBilling,
  type ConsultationBillingRow,
} from '@/lib/consultation-billing'
import { FinalizeConsultationBillingModal, type FinalizeConsultationSubmitPayload } from '@/components/FinalizeConsultationBillingModal'

type Props = {
  request: BookingRequest
  onClose: () => void
  onSuccess?: (payload?: FinalizeConsultationSubmitPayload) => void
}

export function ConsultationPaymentModal({ request, onClose, onSuccess }: Props) {
  return (
    <FinalizeConsultationBillingModal
      request={request}
      heading="Registrar pagamento"
      submitLabel="Salvar pagamento"
      showReturnReminder={false}
      submitBilling={(payload) => saveConsultationBilling(request.id, payload.billing)}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  )
}

type TriggerProps = {
  request: Pick<BookingRequest, 'status'> & ConsultationBillingRow
  onClick: () => void
  className?: string
  compact?: boolean
}

export function ConsultationPaymentTrigger({
  request,
  onClick,
  className = '',
  compact = false,
}: TriggerProps) {
  if (!canRegisterConsultationBilling(request.status)) return null

  const summary = billingStatusSummary(request)
  const label = BILLING_STATUS_SUMMARY_LABELS[summary]

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={summary === 'pending' ? 'Registrar pagamento' : `Pagamento: ${label}`}
        className={`flex items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container-highest text-on-surface font-semibold px-3.5 h-9 text-sm hover:bg-primary/10 hover:border-primary/40 active:scale-[0.98] transition-all cursor-pointer ${className}`}
      >
        <Wallet className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Pagamento</span>
        {summary !== 'pending' ? (
          <span
            className={`hidden md:inline text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md ${
              summary === 'charged'
                ? 'bg-green-500/15 text-green-700 dark:text-green-300'
                : 'bg-outline-variant/25 text-on-surface-variant'
            }`}
          >
            {label}
          </span>
        ) : null}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-on-surface bg-surface-container-highest/60 hover:bg-surface-container-highest py-2 rounded-xl transition-colors cursor-pointer border border-outline-variant/30 ${className}`}
    >
      <Wallet className="w-3.5 h-3.5 shrink-0" />
      {summary === 'pending' ? 'Registrar pagamento' : `Pagamento: ${label}`}
    </button>
  )
}
