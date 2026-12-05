'use client'

import { useMemo } from 'react'
import { Receipt } from 'lucide-react'
import { ClinicalDocumentEditor } from '@/components/clinical-documents/ClinicalDocumentEditor'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import { mapBillingToReceiptPrefill } from '@/lib/clinical-documents/mappers/billing-to-receipt'
import { resolveReceiptHeader } from '@/lib/clinical-documents/mappers/receipt-header'

type ConsultationReceiptPromptProps = {
  businessId: string
  businessPatientId: string
  professionalId: string
  patientName: string
  patientCpf?: string | null
  billingAmountCents: number | null
  serviceName?: string | null
  editorContext: ClinicalEditorContext
  onDismiss: () => void
}

export function ConsultationReceiptPrompt({
  businessId,
  businessPatientId,
  professionalId,
  patientName,
  patientCpf = null,
  billingAmountCents,
  serviceName,
  editorContext,
  onDismiss,
}: ConsultationReceiptPromptProps) {
  const receiptPrefill = useMemo(
    () =>
      mapBillingToReceiptPrefill({
        amountCents: billingAmountCents ?? 0,
        payerName: patientName,
        payerCpf: patientCpf,
        description: serviceName?.trim()
          ? `Consulta — ${serviceName.trim()}`
          : 'Consulta optométrica/oftalmológica',
        header: resolveReceiptHeader(editorContext),
        paperSize: editorContext.defaultPaperSize,
      }),
    [billingAmountCents, editorContext, patientCpf, patientName, serviceName],
  )

  if (!billingAmountCents || billingAmountCents <= 0) return null

  return (
    <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
            <Receipt className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold text-on-surface">Emitir recibo da consulta?</p>
            <p className="text-xs text-on-surface-variant">
              Pagamento registrado — gere o recibo com valor e textos pré-preenchidos.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer text-xs font-medium text-on-surface-variant hover:text-on-surface"
        >
          Dispensar
        </button>
      </div>
      <ClinicalDocumentEditor
        businessId={businessId}
        businessPatientId={businessPatientId}
        professionalId={professionalId}
        documentType="receipt"
        editorContext={editorContext}
        patientName={patientName}
        patientCpf={patientCpf}
        receiptPrefill={receiptPrefill}
        onSaved={onDismiss}
      />
    </section>
  )
}
