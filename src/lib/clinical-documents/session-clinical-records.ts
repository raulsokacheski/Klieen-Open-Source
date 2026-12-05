import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { listClinicalDocumentsForBookingInScope } from '@/lib/clinical-documents/clinical-document-read'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { clinicalRecordHasPrescribedRx } from '@/lib/clinical-documents/clinical-record-has-prescribed-rx'
import { saveClinicalDocumentInScope } from '@/lib/clinical-documents/clinical-document-write'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import {
  createEmptyOpticalResponsibilityTerm,
  isOpticalResponsibilityDeclaration,
} from '@/lib/clinical-documents/types/declaration'
import { normalizeFichaPayload } from '@/lib/clinical-ficha/ficha-payload'

/*
 * Recebe o contexto operacional e o `bookingId` do chamador e trava fichas/documentos do
 * atendimento: só para código de servidor que já validou o agendamento contra a sessão.
 * Nunca 'use server'.
 */

function opticalTermFromFicha(ficha: ClinicalRecordPayload): Record<string, unknown> {
  const term = createEmptyOpticalResponsibilityTerm()
  return {
    ...term,
    paperSize: ficha.paperSize,
    header: ficha.header,
    patient: { fullName: ficha.patient.fullName },
    footer: {
      city: ficha.footer.city,
      date: ficha.footer.date || term.footer.date,
    },
  }
}

export type EnsureSessionDocsResult = {
  createdPrescription: boolean
  createdTerm: boolean
  createdDeclaration: boolean
}

/** Cria declaração, termo e receita (se houver RX) a partir das fichas do atendimento. */
export async function ensureSessionDerivedClinicalDocuments(
  ctx: OperationalCallerCtx,
  bookingId: string,
  opts?: { syncPrescriptions?: boolean },
): Promise<EnsureSessionDocsResult> {
  const result: EnsureSessionDocsResult = {
    createdPrescription: false,
    createdTerm: false,
    createdDeclaration: false,
  }

  const { listClinicalFichaForBookingInScope } = await import('@/lib/clinical-ficha/ficha-read')
  const { createPrescriptionFromFichaInScope, createDeclarationFromFichaInScope } = await import(
    '@/lib/clinical-ficha/ficha-derived-documents'
  )

  const fichasResult = await listClinicalFichaForBookingInScope(ctx, bookingId)
  if ('error' in fichasResult) return result

  const docsResult = await listClinicalDocumentsForBookingInScope(ctx, bookingId)
  if ('error' in docsResult) return result

  const roots = fichasResult.records.filter((row) => !row.parentId)
  const prescriptions = docsResult.documents.filter(
    (doc) => doc.documentType === 'prescription' && !doc.parentId,
  )
  const declarations = docsResult.documents.filter(
    (doc) => doc.documentType === 'declaration' && !doc.parentId,
  )
  const hasOpticalTerm = declarations.some((doc) =>
    isOpticalResponsibilityDeclaration(doc.payload),
  )
  const hasAttendanceDeclaration = declarations.some(
    (doc) => !isOpticalResponsibilityDeclaration(doc.payload),
  )

  for (const ficha of roots) {
    const isPsicanalise = ficha.specialtyContext === 'psicanalise'
    const payload = isPsicanalise
      ? null
      : normalizeFichaPayload(ficha.payload as Record<string, unknown>)
    const linked = prescriptions.find((doc) => doc.sourceFichaId === ficha.id)

    if (!isPsicanalise && payload && clinicalRecordHasPrescribedRx(payload)) {
      if (!linked) {
        const created = await createPrescriptionFromFichaInScope(ctx, ficha.id)
        if (created.id) result.createdPrescription = true
        else if (created.error) {
          console.error(
            '[ensureSessionDerivedClinicalDocuments] receita',
            created.error,
          )
        }
      } else if (opts?.syncPrescriptions && !linked.finalizedAt) {
        await saveClinicalDocumentInScope(ctx, {
          id: linked.id,
          businessPatientId: ficha.businessPatientId,
          professionalId: ficha.professionalId,
          bookingId: ficha.bookingId,
          documentType: 'prescription',
          sourceFichaId: ficha.id,
          payload: linked.payload as Record<string, unknown>,
        })
      }
    }

    if (!isPsicanalise && payload && !hasOpticalTerm && !result.createdTerm) {
      const termResult = await saveClinicalDocumentInScope(ctx, {
        businessPatientId: ficha.businessPatientId,
        professionalId: ficha.professionalId,
        bookingId: ficha.bookingId,
        documentType: 'declaration',
        sourceFichaId: ficha.id,
        payload: opticalTermFromFicha(payload),
      })
      if (termResult.id) result.createdTerm = true
      else if (termResult.error) {
        console.error(
          '[ensureSessionDerivedClinicalDocuments] termo',
          termResult.error,
        )
      }
    }

    if (!hasAttendanceDeclaration && !result.createdDeclaration) {
      const declarationResult = await createDeclarationFromFichaInScope(ctx, ficha.id)
      if (declarationResult.id) result.createdDeclaration = true
      else if (declarationResult.error) {
        console.error(
          '[ensureSessionDerivedClinicalDocuments] declaração',
          declarationResult.error,
        )
      }
    }
  }

  return result
}

/**
 * Gera receita/termo/declaração que faltarem e trava ficha + documentos do atendimento.
 * Usa o contexto já resolvido no encerramento (não reconsulta o escopo).
 */
export async function finalizeSessionClinicalRecords(
  ctx: OperationalCallerCtx,
  bookingId: string,
): Promise<void> {
  await ensureSessionDerivedClinicalDocuments(ctx, bookingId, {
    syncPrescriptions: true,
  })

  const supabase = await createClient()
  const now = new Date().toISOString()

  const { error: fichaError } = await supabase
    .from('clinical_ficha_records')
    .update({ finalized_at: now, updated_at: now })
    .eq('business_id', ctx.businessId)
    .eq('booking_id', bookingId)
    .is('finalized_at', null)

  if (fichaError) {
    console.error('[finalizeSessionClinicalRecords] fichas', fichaError.message)
  }

  const { error: docsError } = await supabase
    .from('clinical_documents')
    .update({ finalized_at: now, updated_at: now })
    .eq('business_id', ctx.businessId)
    .eq('booking_id', bookingId)
    .in('document_type', ['prescription', 'declaration'])
    .is('finalized_at', null)

  if (docsError) {
    console.error('[finalizeSessionClinicalRecords] documents', docsError.message)
  }
}
