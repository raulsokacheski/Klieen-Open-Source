import { amountToWordsPtBr } from '../format/receipt-amount-words'
import { createEmptyReceipt, type ReceiptPayload } from '../types/receipt'
import type { DocumentHeader } from '../types/prescription'
import { formatCPF } from '@/lib/validation/br-format'

export type BillingReceiptPrefill = {
  amountCents: number
  payerName: string
  /** CPF do cadastro do paciente (opcional). */
  payerCpf?: string | null
  description: string
  header: DocumentHeader
  city?: string
  date?: string
  paperSize?: ReceiptPayload['paperSize']
}

function centsToDecimalString(cents: number): string {
  if (cents <= 0) return ''
  return (cents / 100).toFixed(2)
}

/** Prefill de recibo a partir da cobrança da consulta. */
export function mapBillingToReceiptPrefill(input: BillingReceiptPrefill): ReceiptPayload {
  const base = createEmptyReceipt()
  const amount = centsToDecimalString(input.amountCents)
  const date = input.date ?? new Date().toISOString().slice(0, 10)
  const cpfRaw = input.payerCpf?.trim() ?? ''

  return {
    ...base,
    paperSize: input.paperSize ?? base.paperSize,
    header: input.header,
    payerName: input.payerName.trim(),
    payerCpf: cpfRaw ? formatCPF(cpfRaw) : '',
    amount,
    amountInWords: amount ? amountToWordsPtBr(parseFloat(amount)) : '',
    description: input.description.trim(),
    footer: {
      city: input.city?.trim() ?? '',
      date,
    },
  }
}
