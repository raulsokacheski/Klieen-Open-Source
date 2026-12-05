import 'server-only'

import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { loadProntuarioSchemasForBusiness } from '@/lib/prontuario/schema-catalog'
import { getProfessionalProntuarioSchemaIds } from '@/lib/actions/professionals'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { canUseClinicalPrescriptionFromSchemas } from '@/lib/clinical-documents/clinical-prescription-access'
import { assertClinicalProfessionalInBusiness } from '@/lib/clinical-documents/clinical-write-targets'
import {
  isClinicalSchemaKind,
  isLegacyClinicalSchemaKind,
} from '@/lib/clinical-documents/types/clinical-schema-config'

/*
 * Fichas clínicas e permissão de receita de um profissional, sempre no negócio da sessão
 * e só para profissional dentro do escopo do caller (nunca ids confiados do cliente).
 */

/** Ficha clínica (schema) do negócio; `businessId` deve vir do contexto da sessão. */
export async function getClinicalSchemaForBusiness(
  businessId: string,
  schemaId: string,
): Promise<ProntuarioSchema | null> {
  const schemas = await loadProntuarioSchemasForBusiness(businessId)
  const schema = schemas.find(s => s.id === schemaId)
  if (!schema || !isClinicalSchemaKind(schema.schema_kind)) return null
  return schema
}

async function loadProfessionalSchemas(ctx: OperationalCallerCtx, professionalId: string) {
  return Promise.all([
    loadProntuarioSchemasForBusiness(ctx.businessId),
    getProfessionalProntuarioSchemaIds(professionalId),
  ])
}

/** Receita clínica: nunca secretariado; profissional do escopo com ficha clínica liberada. */
export async function canUseClinicalPrescriptionInScope(
  ctx: OperationalCallerCtx,
  professionalId: string,
): Promise<boolean> {
  if (ctx.isSecretariado) return false
  if (await assertClinicalProfessionalInBusiness(ctx, professionalId)) return false
  const [schemas, allowedIds] = await loadProfessionalSchemas(ctx, professionalId)
  return canUseClinicalPrescriptionFromSchemas(schemas, allowedIds)
}

/** Fichas clínicas ativas permitidas ao profissional do escopo (para nova ficha no paciente). */
export async function listAllowedClinicalSchemasInScope(
  ctx: OperationalCallerCtx,
  professionalId: string,
): Promise<ProntuarioSchema[]> {
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', 'read')
  if ('error' in gate) return []
  if (await assertClinicalProfessionalInBusiness(ctx, professionalId)) return []

  const [schemas, allowedIds] = await loadProfessionalSchemas(ctx, professionalId)
  const clinical = schemas.filter(
    s => s.is_active && isClinicalSchemaKind(s.schema_kind) && !isLegacyClinicalSchemaKind(s.schema_kind),
  )
  if (!allowedIds || allowedIds.length === 0) return clinical
  const allowed = new Set(allowedIds)
  return clinical.filter(s => allowed.has(s.id))
}
