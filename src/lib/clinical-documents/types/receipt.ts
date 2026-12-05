import type { DocumentHeader, PaperSize } from './prescription'

export type ReceiptCopies = 1 | 2

export type ReceiptPayload = {
  paperSize: PaperSize
  /** 1 ou 2 vias na impressão */
  copies: ReceiptCopies
  header: DocumentHeader
  /** Nome de quem pagou (Recebi de…) */
  payerName: string
  /** CPF de quem pagou (opcional) */
  payerCpf: string
  /** Valor armazenado com ponto decimal (ex.: "150.00") */
  amount: string
  amountInWords: string
  /** Referente a… */
  description: string
  footer: {
    city: string
    date: string
  }
}

export const createEmptyReceipt = (): ReceiptPayload => ({
  paperSize: 'a4',
  copies: 1,
  header: {
    logoUrl: '',
    professionalName: '',
    professionalTitle: '',
    registration: '',
    phone: '',
  },
  payerName: '',
  payerCpf: '',
  amount: '',
  amountInWords: '',
  description: '',
  footer: {
    city: '',
    date: new Date().toISOString().slice(0, 10),
  },
})

/** 2 vias só cabem em A4; A5 com 2 vias quebra impressão/PDF. */
export function resolveReceiptPrintPaperSize(
  receipt: Pick<ReceiptPayload, 'paperSize' | 'copies'>,
): PaperSize {
  if (receipt.copies === 2) return 'a4'
  return receipt.paperSize === 'a5' ? 'a5' : 'a4'
}
