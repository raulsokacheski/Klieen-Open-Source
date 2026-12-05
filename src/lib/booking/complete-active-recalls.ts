import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

/**
 * Encerra retornos abertos do paciente quando um novo atendimento é marcado.
 * Usa service role e recebe `businessId` do chamador: só para código de servidor que já
 * derivou o negócio da sessão. Nunca exportar via 'use server'.
 */
export async function completeActiveRecallsForPatient(params: {
  businessId: string
  patientPhone: string
  professionalId: string | null
}): Promise<void> {
  const admin = createAdminClient()
  const now = new Date().toISOString()

  let query = admin
    .from('consultation_recalls')
    .update({ status: 'completed', completed_at: now })
    .eq('business_id', params.businessId)
    .eq('patient_phone', params.patientPhone)
    .in('status', ['scheduled', 'due', 'notified'])

  if (params.professionalId) {
    query = query.eq('professional_id', params.professionalId) as typeof query
  }

  await query
}
