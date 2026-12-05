import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import {
  loadClinicalDocumentSettings,
  type ClinicalDocumentSettingsView,
} from '@/lib/clinical-documents/clinical-document-settings-load'
import { assertClinicalProfessionalInBusiness } from '@/lib/clinical-documents/clinical-write-targets'
import { mapBusinessToClinicReceiptHeader, CLINIC_HEADER_SELECT } from '@/lib/clinical-documents/mappers/clinic-header'
import {
  mapProfessionalToDocumentHeader,
  PROFESSIONAL_HEADER_SELECT,
} from '@/lib/clinical-documents/mappers/professional-header'
import type { DocumentHeader, PaperSize } from '@/lib/clinical-documents/types/prescription'
import type { ClinicalReceiptIssuerMode } from '@/lib/clinical-documents/types/specialty-context'

export type ClinicalEditorContext = {
  professionalId: string
  professionalHeader: DocumentHeader
  clinicHeader: DocumentHeader
  /**
   * Cidade do atendimento: preferência pela unidade (locations.address_city);
   * fallback para businesses.city.
   */
  clinicCity: string
  receiptIssuerMode: ClinicalReceiptIssuerMode
  defaultPaperSize: PaperSize
  settings: ClinicalDocumentSettingsView
}

const PROFESSIONAL_NOT_FOUND = 'Profissional não encontrado.'

/** Cabeçalhos e configurações do editor no negócio do `ctx`, só para profissional do escopo. */
export async function loadClinicalEditorContextInScope(
  ctx: OperationalCallerCtx,
  professionalId: string,
  options?: { locationId?: string | null },
): Promise<{ error?: string; context?: ClinicalEditorContext }> {
  const businessId = ctx.businessId
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'prontuario', 'read')
  if ('error' in gate) return { error: gate.error }
  if (await assertClinicalProfessionalInBusiness(ctx, professionalId)) {
    return { error: PROFESSIONAL_NOT_FOUND }
  }

  const supabase = await createClient()
  const locationId = options?.locationId?.trim() || null

  const [settingsResult, profResult, businessResult, locationResult] = await Promise.all([
    loadClinicalDocumentSettings(businessId),
    supabase
      .from('business_professionals')
      .select(PROFESSIONAL_HEADER_SELECT)
      .eq('id', professionalId)
      .eq('business_id', businessId)
      .maybeSingle(),
    supabase
      .from('businesses')
      .select(`${CLINIC_HEADER_SELECT}, city`)
      .eq('id', businessId)
      .maybeSingle(),
    locationId
      ? supabase
          .from('business_locations')
          .select('address_city')
          .eq('id', locationId)
          .eq('business_id', businessId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])

  if ('error' in settingsResult && settingsResult.error) {
    return { error: settingsResult.error }
  }
  if (profResult.error || !profResult.data) {
    return { error: PROFESSIONAL_NOT_FOUND }
  }
  if (businessResult.error || !businessResult.data) {
    return { error: 'Negócio não encontrado.' }
  }

  const settings = settingsResult.settings!
  const professionalHeader = mapProfessionalToDocumentHeader(profResult.data)
  const clinicHeader = mapBusinessToClinicReceiptHeader(businessResult.data)
  if (locationId && locationResult.error) {
    console.error(
      '[getClinicalEditorContext] unidade',
      locationResult.error.message,
    )
  }

  const locationCity =
    !locationResult.error && locationResult.data
      ? (locationResult.data.address_city?.trim() ?? '')
      : ''
  const businessCity = businessResult.data.city?.trim() ?? ''

  return {
    context: {
      professionalId,
      professionalHeader,
      clinicHeader,
      clinicCity: locationCity || businessCity,
      receiptIssuerMode: settings.receiptIssuerMode,
      defaultPaperSize: settings.defaultPaperSize,
      settings,
    },
  }
}
