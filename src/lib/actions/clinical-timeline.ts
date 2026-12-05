'use server'

import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import { scopeClinicalProfessionalQuery } from '@/lib/clinical-documents/clinical-record-scope'
import {
  SECRETARIADO_READABLE_DOCUMENT_TYPES,
  filterClinicalRowsInReadScope,
} from '@/lib/clinical-documents/clinical-read-scope'
import type { ClinicalDocumentRow, ClinicalFichaRecordRow } from '@/lib/clinical-documents/db-types'
import type { ClinicalDocumentType, ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import { decryptClinicalPayload } from '@/lib/clinical-documents/crypto'
import {
  isOpticalResponsibilityDeclaration,
} from '@/lib/clinical-documents/types/declaration'
import { OPTICAL_RESPONSIBILITY_TIMELINE_LABEL } from '@/lib/clinical-documents/defaults/declaration-defaults'
import {
  formatClinicalTimelineBookingLabel,
  mapBookingRowToMeta,
  type BookingTimelineRow,
  type ClinicalTimelineBookingMeta,
} from '@/lib/clinical-documents/clinical-timeline-format'

const DOC_LABELS: Record<ClinicalDocumentType, string> = {
  prescription: 'Receita',
  declaration: 'Declaração de Comparecimento',
  receipt: 'Recibo',
}

export type ClinicalTimelineEntry = {
  kind: 'ficha' | 'document'
  id: string
  parentId: string | null
  label: string
  updatedAt: string
  bookingId: string | null
  professionalId: string
  finalizedAt: string | null
  specialtyContext?: ClinicalSpecialtyContext
  documentType?: ClinicalDocumentType
  /** Receita vinculada à ficha clínica (null = avulsa). */
  sourceFichaId?: string | null
  schemaName?: string | null
  addenda: ClinicalTimelineEntry[]
}

export type ClinicalTimelineGroup = {
  bookingId: string | null
  label: string
  sortAt: string
  items: ClinicalTimelineEntry[]
  booking?: ClinicalTimelineBookingMeta
}

function mapFichaTimelineRow(row: ClinicalFichaRecordRow): Omit<ClinicalTimelineEntry, 'addenda'> {
  return {
    kind: 'ficha',
    id: row.id,
    parentId: row.parent_id ?? null,
    label: row.schema_name?.trim() || `Ficha ${row.specialty_context}`,
    updatedAt: row.updated_at,
    bookingId: row.booking_id,
    professionalId: row.professional_id,
    finalizedAt: row.finalized_at,
    specialtyContext: row.specialty_context,
    schemaName: row.schema_name,
  }
}

function mapDocTimelineRow(row: ClinicalDocumentRow): Omit<ClinicalTimelineEntry, 'addenda'> {
  let label = DOC_LABELS[row.document_type]
  if (row.document_type === 'declaration') {
    try {
      const payload = decryptClinicalPayload(row.payload_enc)
      if (isOpticalResponsibilityDeclaration(payload)) {
        label = OPTICAL_RESPONSIBILITY_TIMELINE_LABEL
      }
    } catch {
      // Mantém rótulo padrão se o payload não puder ser lido.
    }
  }

  return {
    kind: 'document',
    id: row.id,
    parentId: row.parent_id ?? null,
    label,
    updatedAt: row.updated_at,
    bookingId: row.booking_id,
    professionalId: row.professional_id,
    finalizedAt: row.finalized_at,
    documentType: row.document_type,
    sourceFichaId: row.source_ficha_id,
  }
}

function nestAddenda(flat: Omit<ClinicalTimelineEntry, 'addenda'>[]): ClinicalTimelineEntry[] {
  const byId = new Map(flat.map(item => [item.id, { ...item, addenda: [] as ClinicalTimelineEntry[] }]))
  const roots: ClinicalTimelineEntry[] = []

  for (const item of byId.values()) {
    if (item.parentId && byId.has(item.parentId)) {
      byId.get(item.parentId)!.addenda.push(item)
    } else if (!item.parentId) {
      roots.push(item)
    }
  }

  for (const root of roots) {
    root.addenda.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
  }

  return roots.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

function groupByBooking(
  items: ClinicalTimelineEntry[],
  bookingMeta: Map<string, ClinicalTimelineBookingMeta>,
): ClinicalTimelineGroup[] {
  const groups = new Map<string | null, ClinicalTimelineEntry[]>()

  for (const item of items) {
    const key = item.bookingId
    const list = groups.get(key) ?? []
    list.push(item)
    groups.set(key, list)
  }

  const result: ClinicalTimelineGroup[] = []

  for (const [bookingId, groupItems] of groups) {
    const sortAt = groupItems.reduce(
      (max, item) => (item.updatedAt > max ? item.updatedAt : max),
      groupItems[0]?.updatedAt ?? '',
    )
    const booking = bookingId ? bookingMeta.get(bookingId) : undefined
    result.push({
      bookingId,
      label: bookingId
        ? booking
          ? formatClinicalTimelineBookingLabel(booking)
          : 'Atendimento'
        : 'Documentos avulsos',
      sortAt,
      items: groupItems.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      booking,
    })
  }

  return result.sort((a, b) => {
    if (a.bookingId === null) return 1
    if (b.bookingId === null) return -1
    const aDate = a.booking?.preferredDate ?? a.sortAt.slice(0, 10)
    const bDate = b.booking?.preferredDate ?? b.sortAt.slice(0, 10)
    if (aDate !== bDate) return bDate.localeCompare(aDate)
    return b.sortAt.localeCompare(a.sortAt)
  })
}

/** Histórico clínico do paciente no negócio da sessão, só com registros do escopo do papel. */
export async function getPatientClinicalTimeline(
  businessPatientId: string,
): Promise<{ error: string } | { groups: ClinicalTimelineGroup[] }> {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  const businessId = ctx.businessId

  const gate = await requireBusinessOwnerPlanFeature(businessId, 'prontuario', 'read')
  if ('error' in gate) return { error: gate.error }

  const supabase = await createClient()

  let fichaQuery = supabase
    .from('clinical_ficha_records')
    .select('*')
    .eq('business_id', businessId)
    .eq('business_patient_id', businessPatientId)

  let docQuery = supabase
    .from('clinical_documents')
    .select('*')
    .eq('business_id', businessId)
    .eq('business_patient_id', businessPatientId)

  fichaQuery = scopeClinicalProfessionalQuery(fichaQuery, ctx)
  docQuery = scopeClinicalProfessionalQuery(docQuery, ctx)
  if (ctx.isSecretariado) {
    docQuery = docQuery.in('document_type', SECRETARIADO_READABLE_DOCUMENT_TYPES)
  }

  const [{ data: fichaRows, error: fichaError }, { data: docRows, error: docError }] =
    await Promise.all([fichaQuery, docQuery])

  if (fichaError || docError) {
    return { error: 'Não foi possível carregar o histórico clínico.' }
  }

  const [scopedFichas, scopedDocs] = await Promise.all([
    filterClinicalRowsInReadScope(supabase, ctx, (fichaRows ?? []) as ClinicalFichaRecordRow[]),
    filterClinicalRowsInReadScope(supabase, ctx, (docRows ?? []) as ClinicalDocumentRow[]),
  ])

  const flat: Omit<ClinicalTimelineEntry, 'addenda'>[] = [
    ...scopedFichas.map(mapFichaTimelineRow),
    ...scopedDocs.map(mapDocTimelineRow),
  ]

  const roots = nestAddenda(flat)
  const bookingIds = [...new Set(roots.map(r => r.bookingId).filter(Boolean))] as string[]

  const bookingMeta = new Map<string, ClinicalTimelineBookingMeta>()

  if (bookingIds.length > 0) {
    const { data: bookings } = await supabase
      .from('booking_requests')
      .select(
        'id, preferred_date, preferred_time, service_name, professional_name, session_ended_at',
      )
      .eq('business_id', businessId)
      .in('id', bookingIds)

    for (const row of (bookings ?? []) as BookingTimelineRow[]) {
      bookingMeta.set(row.id, mapBookingRowToMeta(row))
    }
  }

  return { groups: groupByBooking(roots, bookingMeta) }
}
