'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2, Receipt, X } from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { ensureBookingBusinessPatientLinked } from '@/lib/actions/booking-request'
import { getBusinessPatientProfile } from '@/lib/actions/business-patient'
import {
  getClinicalEditorContext,
  type ClinicalEditorContext,
} from '@/lib/actions/clinical-editor-context'
import { ClinicalDocumentEditor } from '@/components/clinical-documents/ClinicalDocumentEditor'
import { mapBillingToReceiptPrefill } from '@/lib/clinical-documents/mappers/billing-to-receipt'
import { resolveReceiptHeader } from '@/lib/clinical-documents/mappers/receipt-header'
import { createEmptyReceipt } from '@/lib/clinical-documents/types/receipt'
import { formatCPF } from '@/lib/validation/br-format'

type ReadyState = {
  businessPatientId: string
  professionalId: string
  editorContext: ClinicalEditorContext
  patientCpf: string | null
}

export function BookingQuickReceiptModal({
  request,
  onClose,
}: {
  request: BookingRequest
  onClose: () => void
}) {
  const [ready, setReady] = useState<ReadyState | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setError(null)
      setReady(null)

      const professionalId = request.professional_id?.trim() || null
      if (!professionalId) {
        if (!cancelled) {
          setError('Esta consulta não tem profissional vinculado. Defina o profissional para emitir o recibo.')
        }
        return
      }

      let linkedId = request.business_patient_id
      if (!linkedId) {
        const linked = await ensureBookingBusinessPatientLinked(request.id)
        if (cancelled) return
        if ('error' in linked) {
          setError(linked.error)
          return
        }
        linkedId = linked.businessPatientId
      }

      if (cancelled) return

      const [ctxResult, profile] = await Promise.all([
        getClinicalEditorContext(professionalId, {
          locationId: request.location_id,
        }),
        getBusinessPatientProfile(linkedId),
      ])

      if (cancelled) return
      if (ctxResult.error || !ctxResult.context) {
        setError(ctxResult.error ?? 'Não foi possível carregar o recibo.')
        return
      }

      const cpfDigits = profile?.cpf_digits?.trim() || null
      setReady({
        businessPatientId: linkedId,
        professionalId,
        editorContext: ctxResult.context,
        patientCpf: cpfDigits ? formatCPF(cpfDigits) : null,
      })
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [request])

  const receiptPrefill = useMemo(() => {
    if (!ready) return null
    const header = resolveReceiptHeader(ready.editorContext)
    const amountCents = request.billing_amount_cents ?? 0
    const description = request.service_name?.trim()
      ? `Consulta — ${request.service_name.trim()}`
      : 'Consulta optométrica/oftalmológica'
    const date =
      request.preferred_date?.trim() || new Date().toISOString().slice(0, 10)

    if (amountCents > 0) {
      return mapBillingToReceiptPrefill({
        amountCents,
        payerName: request.patient_name,
        payerCpf: ready.patientCpf,
        description,
        header,
        paperSize: ready.editorContext.defaultPaperSize,
        date,
        city: ready.editorContext.clinicCity,
      })
    }

    const empty = createEmptyReceipt()
    return {
      ...empty,
      paperSize: ready.editorContext.defaultPaperSize,
      header,
      payerName: request.patient_name.trim(),
      payerCpf: ready.patientCpf ?? '',
      description,
      footer: {
        city: ready.editorContext.clinicCity,
        date,
      },
    }
  }, [ready, request])

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-on-surface/40 p-0 backdrop-blur-sm lg:items-center lg:p-4"
      onPointerDown={onClose}
    >
      <div
        className="relative z-[111] flex max-h-[min(94dvh,52rem)] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-surface-container-lowest shadow-xl lg:rounded-3xl"
        onPointerDown={(ev) => ev.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-quick-receipt-title"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-outline-variant/40 px-4 py-3 lg:px-5 lg:py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <Receipt className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <h2
                id="booking-quick-receipt-title"
                className="text-base font-bold text-on-surface lg:text-lg"
              >
                Gerar recibo
              </h2>
              <p className="truncate text-sm text-on-surface-variant">{request.patient_name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-outline transition-colors hover:bg-surface-container-high hover:text-on-surface"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface px-4 py-4 lg:px-5 lg:py-5">
          {error ? (
            <p className="rounded-xl border border-error/30 bg-error-container/40 px-4 py-3 text-sm text-on-error-container" role="alert">
              {error}
            </p>
          ) : !ready || !receiptPrefill ? (
            <div className="flex min-h-[12rem] flex-col items-center justify-center gap-3 text-on-surface-variant">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
              <p className="text-sm font-medium">Preparando recibo…</p>
            </div>
          ) : (
            <ClinicalDocumentEditor
              businessId={request.business_id}
              businessPatientId={ready.businessPatientId}
              professionalId={ready.professionalId}
              bookingId={request.id}
              documentType="receipt"
              editorContext={ready.editorContext}
              patientName={request.patient_name}
              patientCpf={ready.patientCpf}
              receiptPrefill={receiptPrefill}
              onSaved={onClose}
            />
          )}
        </div>
      </div>
    </div>
  )
}
