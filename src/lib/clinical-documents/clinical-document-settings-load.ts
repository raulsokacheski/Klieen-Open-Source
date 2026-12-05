import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import { DEFAULT_DECLARATION_BY_SPECIALTY } from '@/lib/clinical-documents/defaults/declaration-defaults'
import type { ClinicalDocumentSettingsRow } from '@/lib/clinical-documents/db-types'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

/*
 * Configuração de documentos clínicos de um negócio. `businessId` deve vir do servidor
 * (contexto da sessão ou negócio do dono); a action pública deriva da sessão.
 */

function mapRow(row: ClinicalDocumentSettingsRow) {
  return {
    businessId: row.business_id,
    receiptIssuerMode: row.receipt_issuer_mode,
    defaultPaperSize: row.default_paper_size as PaperSize,
    optometria: {
      title: row.optometria_declaration_title,
      declarationText: row.optometria_declaration_body,
      attendanceText: row.optometria_declaration_attendance,
    },
    oftalmologia: {
      title: row.oftalmologia_declaration_title,
      declarationText: row.oftalmologia_declaration_body,
      attendanceText: row.oftalmologia_declaration_attendance,
    },
    psicanalise: {
      title: row.psicanalise_declaration_title,
      declarationText: row.psicanalise_declaration_body,
      attendanceText: row.psicanalise_declaration_attendance,
    },
    updatedAt: row.updated_at,
  }
}

function buildDefaultRow(businessId: string): ClinicalDocumentSettingsRow {
  const now = new Date().toISOString()
  return {
    business_id: businessId,
    receipt_issuer_mode: 'professional',
    default_paper_size: 'a4',
    optometria_declaration_title: DEFAULT_DECLARATION_BY_SPECIALTY.optometria.title,
    optometria_declaration_body: DEFAULT_DECLARATION_BY_SPECIALTY.optometria.declarationText,
    optometria_declaration_attendance: DEFAULT_DECLARATION_BY_SPECIALTY.optometria.attendanceText,
    oftalmologia_declaration_title: DEFAULT_DECLARATION_BY_SPECIALTY.oftalmologia.title,
    oftalmologia_declaration_body: DEFAULT_DECLARATION_BY_SPECIALTY.oftalmologia.declarationText,
    oftalmologia_declaration_attendance: DEFAULT_DECLARATION_BY_SPECIALTY.oftalmologia.attendanceText,
    psicanalise_declaration_title: DEFAULT_DECLARATION_BY_SPECIALTY.psicanalise.title,
    psicanalise_declaration_body: DEFAULT_DECLARATION_BY_SPECIALTY.psicanalise.declarationText,
    psicanalise_declaration_attendance: DEFAULT_DECLARATION_BY_SPECIALTY.psicanalise.attendanceText,
    created_at: now,
    updated_at: now,
  }
}

export type ClinicalDocumentSettingsView = ReturnType<typeof mapRow>

export async function loadClinicalDocumentSettings(businessId: string) {
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'prontuario', 'read')
  if ('error' in gate) return { error: gate.error as string }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('business_clinical_document_settings')
    .select('*')
    .eq('business_id', businessId)
    .maybeSingle()

  if (error) return { error: 'Não foi possível carregar as configurações.' }

  const row = (data as ClinicalDocumentSettingsRow | null) ?? buildDefaultRow(businessId)
  return { settings: mapRow(row) }
}
