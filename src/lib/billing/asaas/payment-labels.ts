const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Aguardando pagamento',
  CONFIRMED: 'Pago',
  RECEIVED: 'Recebido',
  OVERDUE: 'Vencido',
  REFUNDED: 'Estornado',
  REFUND_REQUESTED: 'Estorno solicitado',
  CHARGEBACK_REQUESTED: 'Chargeback',
  CHARGEBACK_DISPUTE: 'Em disputa',
  AWAITING_CHARGEBACK_REVERSAL: 'Aguardando reversão',
  DUNNING_REQUESTED: 'Negativação solicitada',
  DUNNING_RECEIVED: 'Negativado',
  AWAITING_RISK_ANALYSIS: 'Análise de risco',
  CANCELLED: 'Cancelada',
}

export function formatAsaasPaymentStatus(status: string | null | undefined): string {
  if (!status) return 'Desconhecido'
  return STATUS_LABELS[status] ?? status
}

export function formatPaymentDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const normalized = iso.length === 10 ? `${iso}T12:00:00` : iso
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatPaymentValue(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function isPendingPaymentStatus(status: string | null | undefined): boolean {
  return status === 'PENDING' || status === 'OVERDUE'
}
