/** Indica histórico de cobrança Asaas — trial Pro legado não deve reativar com trial_activated_at órfão. */
export function subscriptionNotesIndicateAsaasBilling(notes: string | null | undefined): boolean {
  if (!notes) return false
  return (
    notes.startsWith('asaas_paid_') ||
    notes.startsWith('asaas_cancelled') ||
    notes === 'asaas_overdue' ||
    notes === 'asaas_reactivated'
  )
}

export const TRIAL_FIELDS_CLEARED_ON_ASAAS_BILLING = {
  trial_activated_at: null,
  post_trial_downgrade_applied_at: null,
} as const
