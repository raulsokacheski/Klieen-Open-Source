import 'server-only'

import type { createClient } from '@/lib/db-client/server'
import {
  scopeBookingRequestQuery,
  type OperationalCallerCtx,
} from '@/lib/dashboard/operational-booking-scope'
import { assertClinicalWriteScope } from '@/lib/clinical-documents/clinical-write-auth'
import { loadClinicalBookingInScope } from '@/lib/clinical-documents/clinical-write-targets'

/*
 * Leitura de dado clínico pelo papel da sessão (mesma regra das gravações):
 * vinculado só os registros dele; dono os do profissional selecionado no painel;
 * secretariado os dos assistidos, nas unidades permitidas, e nunca receita.
 */

type SessionClient = Awaited<ReturnType<typeof createClient>>

export type ClinicalReadRow = {
  professional_id: string | null
  booking_id: string | null
  document_type?: string | null
}

export const SECRETARIADO_READABLE_DOCUMENT_TYPES = ['declaration', 'receipt']

function isRowInRoleScope(ctx: OperationalCallerCtx, row: ClinicalReadRow): boolean {
  if (assertClinicalWriteScope(ctx, row.professional_id)) return false
  if (ctx.isSecretariado && row.document_type != null) {
    return SECRETARIADO_READABLE_DOCUMENT_TYPES.includes(row.document_type)
  }
  return true
}

/** Ficha/documento (com `document_type`) visível ao caller; atendimento conferido p/ secretariado. */
export async function assertClinicalReadScope(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  row: ClinicalReadRow,
): Promise<boolean> {
  if (!isRowInRoleScope(ctx, row)) return false
  if (!ctx.isSecretariado || !row.booking_id) return true
  const booking = await loadClinicalBookingInScope(supabase, ctx, row.booking_id)
  return !('error' in booking)
}

/** Mantém a ordem da listagem e descarta o que está fora do escopo de leitura. */
export async function filterClinicalRowsInReadScope<T extends ClinicalReadRow>(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  rows: T[],
): Promise<T[]> {
  const inRole = rows.filter((row) => isRowInRoleScope(ctx, row))
  if (!ctx.isSecretariado) return inRole

  const bookingIds = [...new Set(inRole.map((row) => row.booking_id).filter(Boolean))] as string[]
  if (bookingIds.length === 0) return inRole

  const { data } = await scopeBookingRequestQuery(
    supabase
      .from('booking_requests')
      .select('id')
      .eq('business_id', ctx.businessId)
      .in('id', bookingIds),
    ctx,
  )
  const allowed = new Set(((data ?? []) as { id: string }[]).map((row) => row.id))
  return inRole.filter((row) => !row.booking_id || allowed.has(row.booking_id))
}
