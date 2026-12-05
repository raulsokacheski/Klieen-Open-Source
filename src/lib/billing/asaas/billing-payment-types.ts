export type BillingPaymentRow = {
  id: string
  valueLabel: string
  status: string
  statusLabel: string
  dueDateLabel: string | null
  paymentDateLabel: string | null
  description: string | null
  isPending: boolean
  canCancel: boolean
  /** ISO date used to sort history (newest first). */
  occurredAt: string | null
}
