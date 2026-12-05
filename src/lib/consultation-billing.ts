/**
 * Tipos e validação de cobrança no fechamento de consulta (não substitui contabilidade).
 */

export type BookingRequestBillingStatus =
  | 'pending'
  | 'contacted'
  | 'scheduled'
  | 'cancelled'
  | 'done'
  | 'late'

export type BillingStatusSummary = 'pending' | 'not_charged' | 'charged'

export const BILLING_REGISTRATION_BLOCKED_STATUSES: BookingRequestBillingStatus[] = [
  'cancelled',
  'late',
]

/** Status em que o pagamento pode ser registrado antes de concluir a consulta. */
export const BILLING_EARLY_REGISTRATION_STATUSES: BookingRequestBillingStatus[] = [
  'pending',
  'contacted',
  'scheduled',
]

export type BillingPaymentMethod =
  | 'credit_card'
  | 'debit_card'
  | 'pix'
  | 'cash'
  | 'cheque'
  | 'bank_transfer'

export const BILLING_PAYMENT_METHOD_VALUES: BillingPaymentMethod[] = [
  'credit_card',
  'debit_card',
  'pix',
  'cash',
  'cheque',
  'bank_transfer',
]

export const BILLING_PAYMENT_METHOD_LABELS: Record<BillingPaymentMethod, string> = {
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  pix: 'Pix',
  cash: 'Dinheiro',
  cheque: 'Cheque',
  bank_transfer: 'Transferência bancária',
}

/** Uma linha de pagamento (permite pagamento misto). */
export type BillingPaymentSplit = {
  method: BillingPaymentMethod
  amountCents: number
  cardInstallments: number | null
}

/** Campos opcionais no select do Supabase (snake_case). */
export const BOOKING_BILLING_SELECT =
  'billing_was_charged, billing_amount_cents, billing_payment_method, billing_card_installments, billing_payment_splits, billing_notes, billing_updated_at'

export type ConsultationBillingInput = {
  wasCharged: boolean
  amountCents: number | null
  paymentSplits: BillingPaymentSplit[]
  notes: string | null
}

export type ConsultationBillingRow = {
  billing_was_charged: boolean | null
  billing_amount_cents: number | null
  billing_payment_method: string | null
  billing_card_installments: number | null
  billing_payment_splits: unknown
  billing_notes: string | null
  billing_updated_at: string | null
}

function isBillingPaymentMethod(s: unknown): s is BillingPaymentMethod {
  return typeof s === 'string' && BILLING_PAYMENT_METHOD_VALUES.includes(s as BillingPaymentMethod)
}

function parseSingleSplit(raw: unknown): BillingPaymentSplit | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const method = o.method
  const amountCents = o.amountCents ?? o.amount_cents
  if (!isBillingPaymentMethod(method)) return null
  if (typeof amountCents !== 'number' || !Number.isFinite(amountCents) || amountCents <= 0) return null

  const installmentsRaw = o.cardInstallments ?? o.card_installments
  let cardInstallments: number | null = null
  if (method === 'credit_card') {
    if (
      typeof installmentsRaw !== 'number' ||
      !Number.isInteger(installmentsRaw) ||
      installmentsRaw < 1 ||
      installmentsRaw > 10
    ) {
      return null
    }
    cardInstallments = installmentsRaw
  }

  return { method, amountCents, cardInstallments }
}

/** Normaliza JSON do banco ou legado (método único) em splits. */
export function parseBillingPaymentSplits(row: ConsultationBillingRow): BillingPaymentSplit[] {
  if (Array.isArray(row.billing_payment_splits)) {
    const parsed = row.billing_payment_splits
      .map((item) => parseSingleSplit(item))
      .filter((s): s is BillingPaymentSplit => s != null)
    if (parsed.length > 0) return parsed
  }

  if (
    row.billing_was_charged === true &&
    isBillingPaymentMethod(row.billing_payment_method) &&
    row.billing_amount_cents != null &&
    row.billing_amount_cents > 0
  ) {
    return [
      {
        method: row.billing_payment_method,
        amountCents: row.billing_amount_cents,
        cardInstallments:
          row.billing_payment_method === 'credit_card'
            ? row.billing_card_installments ?? null
            : null,
      },
    ]
  }

  return []
}

function splitsToDbJson(splits: BillingPaymentSplit[]): BillingPaymentSplit[] {
  return splits.map((s) => ({
    method: s.method,
    amountCents: s.amountCents,
    cardInstallments: s.method === 'credit_card' ? s.cardInstallments : null,
  }))
}

export function inputToConsultationBilling(input: ConsultationBillingInput): {
  billing_was_charged: boolean
  billing_amount_cents: number | null
  billing_payment_method: BillingPaymentMethod | null
  billing_card_installments: number | null
  billing_payment_splits: BillingPaymentSplit[] | null
  billing_notes: string | null
  billing_updated_at: string
} {
  const now = new Date().toISOString()
  const notes = input.notes?.trim() ?? null
  const notesTrim = notes && notes.length > 0 ? notes : null

  if (!input.wasCharged) {
    return {
      billing_was_charged: false,
      billing_amount_cents: null,
      billing_payment_method: null,
      billing_card_installments: null,
      billing_payment_splits: null,
      billing_notes: notesTrim,
      billing_updated_at: now,
    }
  }

  const splits = splitsToDbJson(input.paymentSplits)
  const single = splits.length === 1 ? splits[0]! : null

  return {
    billing_was_charged: true,
    billing_amount_cents: input.amountCents ?? null,
    billing_payment_method: single?.method ?? null,
    billing_card_installments:
      single?.method === 'credit_card' ? single.cardInstallments ?? null : null,
    billing_payment_splits: splits.length > 0 ? splits : null,
    billing_notes: notesTrim,
    billing_updated_at: now,
  }
}

function validateSplit(split: BillingPaymentSplit, index: number): string | null {
  if (!isBillingPaymentMethod(split.method)) {
    return `Forma de pagamento inválida na linha ${index + 1}.`
  }
  if (
    split.amountCents == null ||
    split.amountCents <= 0 ||
    !Number.isFinite(split.amountCents) ||
    !Number.isInteger(split.amountCents)
  ) {
    return `Informe o valor da linha ${index + 1} (maior que zero).`
  }
  if (split.method === 'credit_card') {
    const p = split.cardInstallments
    if (p == null || p < 1 || p > 10 || !Number.isInteger(p)) {
      return `Selecione as parcelas do cartão na linha ${index + 1} (1 a 10).`
    }
  }
  return null
}

/** Retorna mensagem de erro ou null se válido. */
export function validateConsultationBilling(input: ConsultationBillingInput): string | null {
  if (input.amountCents != null && (input.amountCents < 0 || !Number.isFinite(input.amountCents))) {
    return 'Valor inválido.'
  }

  const notesTrim = input.notes?.trim() ?? ''

  if (input.wasCharged) {
    if (input.amountCents == null || input.amountCents <= 0) {
      return 'Informe o valor cobrado (maior que zero).'
    }
    if (!input.paymentSplits.length) {
      return 'Adicione ao menos uma forma de pagamento.'
    }
    if (input.paymentSplits.length > 10) {
      return 'Máximo de 10 formas de pagamento por consulta.'
    }

    for (let i = 0; i < input.paymentSplits.length; i++) {
      const err = validateSplit(input.paymentSplits[i]!, i)
      if (err) return err
    }

    const splitSum = input.paymentSplits.reduce((acc, s) => acc + s.amountCents, 0)
    if (splitSum !== input.amountCents) {
      return 'A soma dos pagamentos deve ser igual ao valor total cobrado.'
    }
  }

  if (notesTrim.length > 2000) {
    return 'Observações longas demais (máx. 2000 caracteres).'
  }

  return null
}

/**
 * Uma única forma sem valor na linha: usa o total.
 * Evita Encerrar falhar ao escolher Dinheiro/Pix só no select.
 */
export function amountDigitsForBillingSplit(
  splitAmountDigits: string,
  totalAmountDigits: string,
  splitsWithMethod: number,
): string {
  const split = splitAmountDigits.trim()
  if (split) return split
  if (splitsWithMethod === 1) return totalAmountDigits.trim()
  return ''
}

export function billingInputFromRow(row: ConsultationBillingRow): ConsultationBillingInput {
  const paymentSplits = parseBillingPaymentSplits(row)
  return {
    wasCharged: row.billing_was_charged === true,
    amountCents: row.billing_amount_cents ?? null,
    paymentSplits,
    notes: row.billing_notes,
  }
}

function formatMoneyCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatSplitLabel(split: BillingPaymentSplit): string {
  let label = BILLING_PAYMENT_METHOD_LABELS[split.method]
  if (split.method === 'credit_card' && split.cardInstallments) {
    label += ` (${split.cardInstallments}x)`
  }
  return label
}

/** Rótulo curto para listagens. */
export function formatBillingPaymentDisplay(row: ConsultationBillingRow): string {
  if (row.billing_was_charged !== true) return '—'

  const splits = parseBillingPaymentSplits(row)
  if (splits.length === 0) return '—'

  if (splits.length === 1) {
    return formatSplitLabel(splits[0]!)
  }

  return splits
    .map((s) => `${formatSplitLabel(s)} (${formatMoneyCents(s.amountCents)})`)
    .join(' · ')
}

export function canRegisterConsultationBilling(status: BookingRequestBillingStatus): boolean {
  return BILLING_EARLY_REGISTRATION_STATUSES.includes(status)
}

/** Permite persistir cobrança (antecipada ou edição pós-conclusão). */
export function canSaveConsultationBilling(status: BookingRequestBillingStatus): boolean {
  return !BILLING_REGISTRATION_BLOCKED_STATUSES.includes(status)
}

export function billingStatusSummary(row: ConsultationBillingRow): BillingStatusSummary {
  if (row.billing_was_charged === null) return 'pending'
  if (row.billing_was_charged === false) return 'not_charged'
  return 'charged'
}

export const BILLING_STATUS_SUMMARY_LABELS: Record<BillingStatusSummary, string> = {
  pending: 'Pendente',
  not_charged: 'Não cobrada',
  charged: 'Cobrada',
}
