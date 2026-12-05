'use server'

import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import { decryptModuleData } from '@/lib/actions/prontuario-crypto'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { filterClinicalRowsInReadScope } from '@/lib/clinical-documents/clinical-read-scope'

export type ExternalArchiveTabField = {
  name: string
  kind: string
  value: string
  ordering?: number
}

export type ExternalArchiveAttachment = {
  storagePath: string
  fileName: string
  contentType?: string
  bytes?: number
  signedUrl?: string
}

export type ExternalArchivePayload = {
  source?: string
  clinicName?: string
  tabs?: Record<string, ExternalArchiveTabField[]>
  procedure?: string
  meta?: Record<string, string>
  attachments?: ExternalArchiveAttachment[]
}

export type ExternalClinicalArchiveSummary = {
  id: string
  source: string
  externalId: string
  recordDate: string
  startTime: string | null
  endTime: string | null
  physicianName: string | null
  procedureLabel: string | null
  title: string | null
  bookingId: string | null
}

export type ExternalClinicalArchiveDetail = ExternalClinicalArchiveSummary & {
  payload: ExternalArchivePayload
}

type ArchiveSummaryRow = {
  id: string
  source: string
  external_id: string
  record_date: string
  start_time: string | null
  end_time: string | null
  physician_name: string | null
  procedure_label: string | null
  title: string | null
  booking_id: string | null
  professional_id: string | null
}

const ARCHIVE_SUMMARY_SELECT =
  'id, source, external_id, record_date, start_time, end_time, physician_name, procedure_label, title, booking_id, professional_id'

async function assertPatientAccess(businessPatientId: string) {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { ok: false as const, error: 'Sem permissão.' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('business_patients')
    .select('id')
    .eq('id', businessPatientId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (error || !data) {
    return { ok: false as const, error: 'Paciente não encontrado.' }
  }
  return { ok: true as const, supabase, ctx }
}

/*
 * Registro importado sem profissional (legado da clínica) segue a RLS do negócio;
 * com profissional, vale o escopo de leitura clínica do papel.
 */
async function filterArchivesInScope(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ctx: OperationalCallerCtx,
  rows: ArchiveSummaryRow[],
): Promise<ArchiveSummaryRow[]> {
  const assigned = rows.filter((row) => row.professional_id)
  const allowed = new Set(
    (await filterClinicalRowsInReadScope(supabase, ctx, assigned)).map((row) => row.id),
  )
  return rows.filter((row) => !row.professional_id || allowed.has(row.id))
}

function mapSummary(row: ArchiveSummaryRow): ExternalClinicalArchiveSummary {
  return {
    id: row.id,
    source: row.source,
    externalId: row.external_id,
    recordDate: row.record_date,
    startTime: row.start_time,
    endTime: row.end_time,
    physicianName: row.physician_name,
    procedureLabel: row.procedure_label,
    title: row.title,
    bookingId: row.booking_id,
  }
}

/** Lista prontuários de backup externo do paciente (mais recentes primeiro). */
export async function listExternalClinicalArchives(
  businessPatientId: string,
): Promise<{ error: string } | { items: ExternalClinicalArchiveSummary[] }> {
  const access = await assertPatientAccess(businessPatientId)
  if (!access.ok) return { error: access.error }
  const { supabase, ctx } = access

  const { data, error } = await supabase
    .from('external_clinical_archives')
    .select(ARCHIVE_SUMMARY_SELECT)
    .eq('business_id', ctx.businessId)
    .eq('business_patient_id', businessPatientId)
    .order('record_date', { ascending: false })
    .order('start_time', { ascending: false })

  if (error) return { error: 'Não foi possível carregar o histórico externo.' }
  const rows = await filterArchivesInScope(supabase, ctx, (data ?? []) as ArchiveSummaryRow[])
  return { items: rows.map(mapSummary) }
}

export async function getExternalClinicalArchive(
  archiveId: string,
): Promise<{ error: string } | { item: ExternalClinicalArchiveDetail }> {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Sem permissão.' }
  const businessId = ctx.businessId

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('external_clinical_archives')
    .select(`${ARCHIVE_SUMMARY_SELECT}, payload`)
    .eq('id', archiveId)
    .eq('business_id', businessId)
    .maybeSingle()

  const row = data as (ArchiveSummaryRow & { payload: unknown }) | null
  if (error || !row || (await filterArchivesInScope(supabase, ctx, [row])).length === 0) {
    return { error: 'Registro não encontrado.' }
  }

  const payload = decryptModuleData(
    (row.payload ?? {}) as Record<string, unknown>,
  ) as ExternalArchivePayload

  const rawAttachments = Array.isArray(payload.attachments) ? payload.attachments : []
  const { isSafeProntuarioStoragePath } = await import('@/lib/prontuario/file-upload')
  const safeAttachments = rawAttachments.filter(
    (a) =>
      a &&
      typeof a.storagePath === 'string' &&
      isSafeProntuarioStoragePath(a.storagePath, businessId),
  )

  if (safeAttachments.length > 0) {
    try {
      const admin = createAdminClient()
      const signed = await Promise.all(
        safeAttachments.map(async (a) => {
          const { data: signedData, error: signErr } = await admin.storage
            .from('patient-records')
            .createSignedUrl(a.storagePath, 3600)
          if (signErr || !signedData?.signedUrl) {
            console.error('[getExternalClinicalArchive] signedUrl', signErr?.message)
            return { ...a, signedUrl: undefined }
          }
          return { ...a, signedUrl: signedData.signedUrl }
        }),
      )
      payload.attachments = signed
    } catch (e) {
      console.error('[getExternalClinicalArchive] attachments', e)
      payload.attachments = safeAttachments
    }
  } else {
    payload.attachments = []
  }

  return {
    item: {
      ...mapSummary(row),
      payload,
    },
  }
}
