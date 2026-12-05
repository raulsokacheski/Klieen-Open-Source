'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import { normalizePhoneDigits } from '@/lib/patients/business-patient'
import { isValidCPFDigits } from '@/lib/validation/br-tax-id'
import { resolvePatientCallerCtx } from '@/lib/actions/patient-records'
import { executeCanonicalPatientMerge } from '@/lib/patients/execute-patient-canonical-merge'
import { ensureBusinessPatient } from '@/lib/patients/business-patient-identity'

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

type MergeCandidate = {
  id: string
  cpf_digits: string | null
  person_profile_id: string | null
}

const MERGE_ROW_COLUMNS = 'id, canonical_name, canonical_phone, cpf_digits, person_profile_id'

export type LinkPatientInput = {
  targetPatientId: string
  sourcePhone: string
  sourceName: string
  sourceManualId?: string | null
}

async function loadMergeCandidate(
  supabase: SupabaseServer,
  businessId: string,
  patientId: string,
): Promise<MergeCandidate | null> {
  const { data } = await supabase
    .from('business_patients')
    .select(MERGE_ROW_COLUMNS)
    .eq('id', patientId)
    .eq('business_id', businessId)
    .maybeSingle()
  return (data as MergeCandidate | null) ?? null
}

/** Recusa CPFs válidos diferentes; senão move registros da origem para o destino. */
async function mergeCandidates(
  supabase: SupabaseServer,
  businessId: string,
  source: MergeCandidate,
  target: MergeCandidate,
): Promise<{ error?: string }> {
  const sourceCpf = source.cpf_digits
  const targetCpf = target.cpf_digits
  const sourceCpfValid = Boolean(sourceCpf && isValidCPFDigits(sourceCpf))
  const targetCpfValid = Boolean(targetCpf && isValidCPFDigits(targetCpf))
  if (sourceCpfValid && targetCpfValid && sourceCpf !== targetCpf) {
    return { error: 'Os cadastros têm CPFs diferentes. Não é possível unificar.' }
  }

  const merged = await executeCanonicalPatientMerge(supabase, {
    businessId,
    sourceId: source.id,
    targetId: target.id,
    sourceCpf: sourceCpfValid ? sourceCpf : null,
    targetCpf: targetCpfValid ? targetCpf : null,
    sourcePersonProfileId: source.person_profile_id ?? null,
    targetPersonProfileId: target.person_profile_id ?? null,
  })
  if ('error' in merged) return { error: merged.error }
  return {}
}

function revalidateMergeSurfaces(): void {
  revalidatePath('/p/dashboard/patients')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard', 'layout')
}

/** Unifica identidade phone+nome no paciente canônico alvo. */
export async function linkPatientToCanonical(
  input: LinkPatientInput,
): Promise<{ success: true; patientId: string } | { error: string }> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const sourcePhone = input.sourcePhone.trim()
  const sourceName = input.sourceName.trim()
  if (!sourcePhone || !sourceName) return { error: 'Dados de origem inválidos.' }

  const supabase = await createClient()

  const target = await loadMergeCandidate(supabase, ctx.businessId, input.targetPatientId)
  if (!target) return { error: 'Paciente de destino não encontrado.' }

  const sourceEnsured = await ensureBusinessPatient(
    ctx.businessId,
    sourcePhone,
    sourceName,
    'merged',
  )
  if ('error' in sourceEnsured) return { error: sourceEnsured.error }

  if (sourceEnsured.id === target.id) {
    return { success: true, patientId: target.id }
  }

  const source = await loadMergeCandidate(supabase, ctx.businessId, sourceEnsured.id)
  if (!source) return { error: 'Paciente de origem não encontrado.' }

  const merged = await mergeCandidates(supabase, ctx.businessId, source, target)
  if (merged.error) return { error: merged.error }

  const phoneDigits = normalizePhoneDigits(sourcePhone)
  const normalizedName = normalizePatientNameForKey(sourceName)
  if (phoneDigits && normalizedName) {
    const { error: aliasErr } = await supabase.from('patient_identity_aliases').upsert(
      {
        business_id: ctx.businessId,
        business_patient_id: target.id,
        phone_digits: phoneDigits,
        normalized_name: normalizedName,
        display_name: sourceName,
        source: 'merged',
      },
      { onConflict: 'business_id,phone_digits,normalized_name' },
    )
    if (aliasErr) return { error: 'Erro ao vincular identidade ao cadastro unificado.' }
  }

  revalidateMergeSurfaces()

  return { success: true, patientId: target.id }
}

/** Une dois pacientes canônicos (origem → destino). Sem exigir CPF. */
export async function mergeBusinessPatients(input: {
  sourcePatientId: string
  targetPatientId: string
}): Promise<{ success: true; patientId: string } | { error: string }> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const sourceId = input.sourcePatientId.trim()
  const targetId = input.targetPatientId.trim()
  if (!sourceId || !targetId) return { error: 'Pacientes inválidos.' }
  if (sourceId === targetId) return { success: true, patientId: targetId }

  const supabase = await createClient()

  const [source, target] = await Promise.all([
    loadMergeCandidate(supabase, ctx.businessId, sourceId),
    loadMergeCandidate(supabase, ctx.businessId, targetId),
  ])

  if (!source) return { error: 'Paciente de origem não encontrado.' }
  if (!target) return { error: 'Paciente de destino não encontrado.' }

  const merged = await mergeCandidates(supabase, ctx.businessId, source, target)
  if (merged.error) return { error: merged.error }

  {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { recordPatientActivityEvent, summaryPatientRegistered } = await import(
      '@/lib/patients/patient-activity-log'
    )
    void recordPatientActivityEvent({
      businessId: ctx.businessId,
      businessPatientId: targetId,
      eventType: 'patient_merged',
      summary: summaryPatientRegistered('merged'),
      actorKind: 'user',
      actorUserId: user?.id ?? null,
      metadata: {
        register_source: 'merged',
        source_patient_id: sourceId,
        target_patient_id: targetId,
      },
    })
  }

  revalidateMergeSurfaces()

  return { success: true, patientId: targetId }
}
