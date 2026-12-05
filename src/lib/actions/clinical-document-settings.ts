'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import type { ClinicalDocumentSettingsInput } from '@/lib/clinical-documents/db-types'
import type { ClinicalReceiptIssuerMode } from '@/lib/clinical-documents/types/specialty-context'

const SETTINGS_PATH = '/b/dashboard/config/documentos-clinicos'

export type { ClinicalDocumentSettingsView } from '@/lib/clinical-documents/clinical-document-settings-load'

/** Configuração do negócio da sessão (painel operacional). */
export async function getClinicalDocumentSettings() {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  const { loadClinicalDocumentSettings } = await import(
    '@/lib/clinical-documents/clinical-document-settings-load'
  )
  return loadClinicalDocumentSettings(ctx.businessId)
}

export async function saveClinicalDocumentSettings(
  businessId: string,
  input: ClinicalDocumentSettingsInput,
): Promise<{ error?: string; success?: true }> {
  const business = await getUserBusiness()
  if (!business || business.id !== businessId) {
    return { error: 'Sem permissão.' }
  }

  const gate = await requireBusinessOwnerPlanFeature(businessId, 'prontuario', 'update')
  if ('error' in gate) return { error: gate.error }

  if (input.receiptIssuerMode !== 'professional' && input.receiptIssuerMode !== 'clinic') {
    return { error: 'Modo de emissor inválido.' }
  }
  if (input.defaultPaperSize !== 'a4' && input.defaultPaperSize !== 'a5') {
    return { error: 'Formato de papel inválido.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const payload = {
    business_id: businessId,
    receipt_issuer_mode: input.receiptIssuerMode as ClinicalReceiptIssuerMode,
    default_paper_size: input.defaultPaperSize,
    optometria_declaration_title: input.optometria.title.trim(),
    optometria_declaration_body: input.optometria.declarationText.trim(),
    optometria_declaration_attendance: input.optometria.attendanceText.trim(),
    oftalmologia_declaration_title: input.oftalmologia.title.trim(),
    oftalmologia_declaration_body: input.oftalmologia.declarationText.trim(),
    oftalmologia_declaration_attendance: input.oftalmologia.attendanceText.trim(),
    psicanalise_declaration_title: input.psicanalise.title.trim(),
    psicanalise_declaration_body: input.psicanalise.declarationText.trim(),
    psicanalise_declaration_attendance: input.psicanalise.attendanceText.trim(),
    updated_at: new Date().toISOString(),
  }

  const { error } = await supabase
    .from('business_clinical_document_settings')
    .upsert(payload, { onConflict: 'business_id' })

  if (error) return { error: 'Não foi possível salvar as configurações.' }

  revalidatePath(SETTINGS_PATH)
  return { success: true }
}
