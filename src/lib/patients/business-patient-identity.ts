import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { patientNamesMatch, normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'
import { normalizePhoneDigits, type PatientAliasSource } from '@/lib/patients/business-patient'
import { buildNoContactPhoneAliasDigits } from '@/lib/patients/contact-phone'

/*
 * Identidade canônica do paciente (phone+nome → business_patient_id).
 * Recebe `businessId` do chamador: só pode ser usado por código de servidor que já
 * derivou o escopo da sessão (ou de um fluxo público validado). Nunca exportar via 'use server'.
 */

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

function mapEnsureBusinessPatientRpcError(message: string | undefined): string {
  const msg = String(message ?? '').trim()
  if (msg.includes('Nome do paciente é obrigatório')) {
    return 'Nome do paciente é obrigatório.'
  }
  if (msg.includes('Telefone e nome são obrigatórios')) {
    return 'Telefone e nome são obrigatórios.'
  }
  if (msg.includes('Acesso negado')) {
    return 'Sem permissão para vincular este paciente.'
  }
  return 'Erro ao criar cadastro do paciente.'
}

export type EnsureBusinessPatientOptions = {
  contactPhoneAvailable?: boolean
}

async function insertPatientWithAlias(
  supabase: SupabaseServer,
  params: {
    businessId: string
    name: string
    normalizedName: string
    patientPhone: string
    phoneDigits: string
    source: PatientAliasSource
    contactPhoneAvailable: boolean
  },
): Promise<{ id: string } | { error: string }> {
  const { businessId, name, normalizedName, source, contactPhoneAvailable } = params
  const { data: created, error: createErr } = await supabase
    .from('business_patients')
    .insert(
      contactPhoneAvailable
        ? { business_id: businessId, canonical_name: name, canonical_phone: params.patientPhone }
        : {
            business_id: businessId,
            canonical_name: name,
            canonical_phone: '',
            contact_phone_available: false,
          },
    )
    .select('id')
    .single()

  if (createErr || !created) {
    const step = contactPhoneAvailable ? 'insert' : 'insert no-phone'
    console.error(`[ensureBusinessPatient] ${step} failed:`, createErr?.message)
    return { error: 'Erro ao criar cadastro do paciente.' }
  }

  const { error: aliasErr } = await supabase.from('patient_identity_aliases').insert({
    business_id: businessId,
    business_patient_id: created.id,
    phone_digits: contactPhoneAvailable
      ? params.phoneDigits
      : buildNoContactPhoneAliasDigits(created.id),
    normalized_name: normalizedName,
    display_name: name,
    source,
  })

  if (aliasErr) {
    const step = contactPhoneAvailable ? 'alias insert' : 'no-phone alias'
    console.error(`[ensureBusinessPatient] ${step} failed:`, aliasErr.message)
    return { error: 'Erro ao registrar identidade do paciente.' }
  }

  return { id: created.id }
}

/** Garante paciente canônico + alias para phone+nome; retorna business_patient_id. */
export async function ensureBusinessPatient(
  businessId: string,
  patientPhone: string,
  patientName: string,
  source: PatientAliasSource = 'booking',
  options?: EnsureBusinessPatientOptions,
): Promise<{ id: string; created: boolean } | { error: string }> {
  const contactPhoneAvailable = options?.contactPhoneAvailable !== false
  const name = normalizePatientDisplayName(patientName)
  const normalizedName = normalizePatientNameForKey(name)

  if (!normalizedName) {
    return { error: 'Nome do paciente é obrigatório.' }
  }

  const phoneDigits = contactPhoneAvailable ? normalizePhoneDigits(patientPhone) : ''
  if (contactPhoneAvailable && !phoneDigits) {
    return { error: 'Telefone e nome são obrigatórios.' }
  }

  const supabase = await createClient()

  // Pré-checagem: se o alias já existe, não é cadastro novo.
  if (contactPhoneAvailable && phoneDigits) {
    const { data: existingAlias } = await supabase
      .from('patient_identity_aliases')
      .select('business_patient_id')
      .eq('business_id', businessId)
      .eq('phone_digits', phoneDigits)
      .eq('normalized_name', normalizedName)
      .maybeSingle()

    if (existingAlias?.business_patient_id) {
      return { id: existingAlias.business_patient_id as string, created: false }
    }
  }

  const { data: rpcId, error: rpcErr } = await supabase.rpc('ensure_business_patient_identity', {
    p_business_id: businessId,
    p_patient_phone: contactPhoneAvailable ? patientPhone : '',
    p_patient_name: name,
    p_source: source,
    p_contact_phone_available: contactPhoneAvailable,
  })

  if (!rpcErr && typeof rpcId === 'string' && rpcId) {
    // Sem alias prévio: se o RPC devolveu id, comparar created_at para saber se criou agora.
    const { data: row } = await supabase
      .from('business_patients')
      .select('created_at')
      .eq('id', rpcId)
      .eq('business_id', businessId)
      .maybeSingle()
    const createdAt = row?.created_at ? new Date(String(row.created_at)).getTime() : 0
    const created = createdAt > 0 && Date.now() - createdAt < 15_000
    return { id: rpcId, created }
  }

  if (rpcErr) {
    const rpcUnavailable =
      rpcErr.code === '42883' ||
      rpcErr.code === 'PGRST202' ||
      /ensure_business_patient_identity/i.test(rpcErr.message ?? '')

    if (!rpcUnavailable) {
      console.error('[ensureBusinessPatient] rpc failed:', rpcErr.message)
      return { error: mapEnsureBusinessPatientRpcError(rpcErr.message) }
    }
  }

  const { data: existingAlias } = await supabase
    .from('patient_identity_aliases')
    .select('business_patient_id')
    .eq('business_id', businessId)
    .eq('phone_digits', phoneDigits)
    .eq('normalized_name', normalizedName)
    .maybeSingle()

  if (existingAlias?.business_patient_id) {
    return { id: existingAlias.business_patient_id as string, created: false }
  }

  const inserted = await insertPatientWithAlias(supabase, {
    businessId,
    name,
    normalizedName,
    patientPhone,
    phoneDigits,
    source,
    contactPhoneAvailable,
  })
  if ('error' in inserted) return inserted
  return { id: inserted.id, created: true }
}

type LinkableRecordTable = 'booking_requests' | 'manual_patients' | 'patient_prontuarios'

function logLinkError(step: string, error: { message?: string } | null): boolean {
  if (!error) return false
  console.error(`[linkBusinessPatientIdToRecords] ${step} failed:`, error.message)
  return true
}

/** Vincula ao paciente as linhas da tabela com o mesmo telefone e nome compatível. */
async function linkMatchingNameRows(
  supabase: SupabaseServer,
  table: LinkableRecordTable,
  businessId: string,
  patientId: string,
  phone: string,
  name: string,
): Promise<boolean> {
  const { data: rows, error } = await supabase
    .from(table)
    .select('id, patient_name')
    .eq('business_id', businessId)
    .eq('patient_phone', phone)
  let failed = logLinkError(`${table} select`, error)

  for (const row of rows ?? []) {
    if (!patientNamesMatch(String(row.patient_name ?? ''), name)) continue
    const { error: updateErr } = await supabase
      .from(table)
      .update({ business_patient_id: patientId })
      .eq('id', row.id)
    failed = logLinkError(`${table} update`, updateErr) || failed
  }
  return failed
}

/**
 * Grava `business_patient_id` em agendamentos, fichas manuais e prontuários do mesmo phone+nome.
 * O passo só por telefone (sem olhar o nome) toca apenas agendamentos ainda sem vínculo: um
 * telefone de família não pode reescrever o vínculo de outra pessoa.
 * Segue nas demais tabelas se uma falhar; qualquer falha vira mensagem segura para o chamador.
 */
export async function linkBusinessPatientIdToRecords(
  businessId: string,
  patientId: string,
  patientPhone: string,
  patientName: string,
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const phone = patientPhone.trim()
  const name = patientName.trim()
  if (!phone || !name) return {}

  const { error: bulkErr } = await supabase
    .from('booking_requests')
    .update({ business_patient_id: patientId })
    .eq('business_id', businessId)
    .eq('patient_phone', phone)
    .is('business_patient_id', null)
  let failed = logLinkError('booking_requests bulk update', bulkErr)

  for (const table of ['booking_requests', 'manual_patients', 'patient_prontuarios'] as const) {
    failed = (await linkMatchingNameRows(supabase, table, businessId, patientId, phone, name)) || failed
  }

  return failed ? { error: 'Erro ao vincular registros do paciente.' } : {}
}
