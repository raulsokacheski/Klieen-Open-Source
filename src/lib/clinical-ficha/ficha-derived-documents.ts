import 'server-only'

import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import {
  getClinicalFichaRecordInScope,
  type ClinicalFichaRecord,
} from '@/lib/clinical-ficha/ficha-read'
import { loadClinicalDocumentSettings } from '@/lib/clinical-documents/clinical-document-settings-load'
import { saveClinicalDocumentInScope } from '@/lib/clinical-documents/clinical-document-write'
import { assertClinicalWriteScope } from '@/lib/clinical-documents/clinical-write-auth'
import { mapFichaToPrescription } from '@/lib/clinical-documents/mappers/ficha-to-prescription'
import { createEmptyDeclaration } from '@/lib/clinical-documents/types/declaration'
import type { ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import {
  normalizeFichaPayload,
  normalizeFichaPayloadForSchema,
} from '@/lib/clinical-ficha/ficha-payload'

/*
 * Receita/declaração derivadas de uma ficha no negócio do `ctx` (contexto operacional já
 * resolvido da sessão). Nunca 'use server': as actions públicas ficam em actions/clinical-ficha.ts.
 */

const FICHA_NOT_FOUND = 'Ficha não encontrada.'

async function loadFichaInScope(
  ctx: OperationalCallerCtx,
  fichaId: string,
): Promise<{ error: string } | { record: ClinicalFichaRecord }> {
  const fichaResult = await getClinicalFichaRecordInScope(ctx, fichaId)
  if ('error' in fichaResult) return { error: fichaResult.error }
  if (assertClinicalWriteScope(ctx, fichaResult.record.professionalId)) {
    return { error: FICHA_NOT_FOUND }
  }
  return { record: fichaResult.record }
}

export async function createPrescriptionFromFichaInScope(
  ctx: OperationalCallerCtx,
  fichaId: string,
): Promise<{ error?: string; id?: string }> {
  const loaded = await loadFichaInScope(ctx, fichaId)
  if (!('record' in loaded)) return { error: loaded.error }

  const record = loaded.record
  if (record.specialtyContext === 'psicanalise') {
    return { error: 'Receita não disponível para ficha psicanalítica.' }
  }

  const payload = normalizeFichaPayload(record.payload as Record<string, unknown>)
  const { getClinicalRecordCylinderAxisError, getPrescriptionCylinderAxisError } = await import(
    '@/lib/clinical-documents/validate/validate-cylinder-axis'
  )
  const fichaCylinderError = getClinicalRecordCylinderAxisError(payload)
  if (fichaCylinderError) return { error: fichaCylinderError }

  const prescriptionPayload = mapFichaToPrescription(payload)
  const rxCylinderError = getPrescriptionCylinderAxisError(prescriptionPayload)
  if (rxCylinderError) return { error: rxCylinderError }

  return saveClinicalDocumentInScope(ctx, {
    businessPatientId: record.businessPatientId,
    professionalId: record.professionalId,
    bookingId: record.bookingId,
    documentType: 'prescription',
    sourceFichaId: record.id,
    payload: prescriptionPayload as unknown as Record<string, unknown>,
  })
}

export async function createDeclarationFromFichaInScope(
  ctx: OperationalCallerCtx,
  fichaId: string,
): Promise<{ error?: string; id?: string }> {
  const loaded = await loadFichaInScope(ctx, fichaId)
  if (!('record' in loaded)) return { error: loaded.error }

  const record = loaded.record
  const payload = normalizeFichaPayloadForSchema(
    record.specialtyContext === 'psicanalise' ? 'clinical_psicanalise' : 'clinical_saude_ocular',
    record.payload as Record<string, unknown>,
  )
  const settingsResult = await loadClinicalDocumentSettings(ctx.businessId)
  if ('error' in settingsResult && settingsResult.error) {
    return { error: settingsResult.error }
  }

  const specialty = record.specialtyContext as ClinicalSpecialtyContext
  const texts = settingsResult.settings![specialty]
  const declaration = createEmptyDeclaration(specialty)

  return saveClinicalDocumentInScope(ctx, {
    businessPatientId: record.businessPatientId,
    professionalId: record.professionalId,
    bookingId: record.bookingId,
    documentType: 'declaration',
    sourceFichaId: record.id,
    payload: {
      ...declaration,
      paperSize: payload.paperSize,
      header: payload.header,
      patient: { fullName: payload.patient.fullName },
      title: texts.title,
      declarationText: texts.declarationText,
      attendanceText: texts.attendanceText,
      footer: payload.footer,
    } as unknown as Record<string, unknown>,
  })
}
