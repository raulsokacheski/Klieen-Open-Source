import type { createClient } from '@/lib/db-client/server'

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

function mapMergeRpcError(message: string | undefined): string {
  const msg = String(message ?? '').trim()
  if (msg.includes('CPFs diferentes')) {
    return 'Os cadastros têm CPFs diferentes. Não é possível unificar.'
  }
  if (msg.includes('origem não encontrado')) {
    return 'Paciente de origem não encontrado.'
  }
  if (msg.includes('destino não encontrado')) {
    return 'Paciente de destino não encontrado.'
  }
  if (msg.includes('Acesso negado') || /42501/.test(msg)) {
    return 'Sem permissão para unificar estes pacientes.'
  }
  if (msg.includes('Pacientes inválidos')) {
    return 'Pacientes inválidos.'
  }
  return 'Erro ao unificar pacientes.'
}

export type ExecuteCanonicalPatientMergeInput = {
  businessId: string
  sourceId: string
  targetId: string
  /** Mantidos por compatibilidade com callers; a RPC lê CPF/profile no banco. */
  sourceCpf?: string | null
  targetCpf?: string | null
  sourcePersonProfileId?: string | null
  targetPersonProfileId?: string | null
  scopeBookingsByBusiness?: boolean
}

/**
 * Une origem → destino via RPC atômica `merge_business_patients`.
 */
export async function executeCanonicalPatientMerge(
  supabase: SupabaseServer,
  input: ExecuteCanonicalPatientMergeInput,
): Promise<{ success: true } | { error: string }> {
  const { businessId, sourceId, targetId } = input

  if (!sourceId || !targetId) return { error: 'Pacientes inválidos.' }
  if (sourceId === targetId) return { success: true }

  const { data, error } = await supabase.rpc('merge_business_patients', {
    p_business_id: businessId,
    p_source_patient_id: sourceId,
    p_target_patient_id: targetId,
  })

  if (error) {
    console.error('[executeCanonicalPatientMerge] rpc failed:', error.message)
    return { error: mapMergeRpcError(error.message) }
  }

  if (typeof data === 'string' && data && data !== targetId) {
    // RPC deveria devolver o target; se veio outro id, ainda tratamos como sucesso do merge.
  }

  return { success: true }
}
