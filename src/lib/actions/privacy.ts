'use server'

import { createClient } from '@/lib/db-client/server'
import { revalidatePath } from 'next/cache'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type DataConsent = {
  id: string
  business_id: string
  business_name: string
  business_slug: string
  granted_at: string
  revoked_at: string | null
}

export async function getMyDataConsents(): Promise<DataConsent[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('booking_data_consents')
    .select('id, business_id, granted_at, revoked_at, businesses(name, slug)')
    .eq('user_id', user.id)
    .order('granted_at', { ascending: false })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((row: any) => ({
    id: row.id,
    business_id: row.business_id,
    business_name: row.businesses?.name ?? 'Estabelecimento',
    business_slug: row.businesses?.slug ?? '',
    granted_at: row.granted_at,
    revoked_at: row.revoked_at ?? null,
  }))
}

export async function revokeDataConsent(
  businessId: string
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { error } = await supabase
    .from('booking_data_consents')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .eq('business_id', businessId)
    .is('revoked_at', null)

  if (error) {
    console.error('[revokeDataConsent]', error.message)
    return { error: 'Não foi possível revogar o consentimento. Tente novamente.' }
  }
  revalidatePath('/settings/privacidade')
  return {}
}

export async function restoreDataConsent(
  businessId: string
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { error } = await supabase
    .from('booking_data_consents')
    .update({ revoked_at: null })
    .eq('user_id', user.id)
    .eq('business_id', businessId)
    .not('revoked_at', 'is', null)

  if (error) {
    console.error('[restoreDataConsent]', error.message)
    return { error: 'Não foi possível restaurar o consentimento. Tente novamente.' }
  }
  revalidatePath('/settings/privacidade')
  return {}
}

/**
 * LGPD Art. 18, VIII — Direito ao apagamento.
 * Permanently deletes ALL data this user has associated with a business:
 * booking_requests, booking_data_consents, business_account_connections.
 * This action is irreversible.
 */
export async function eraseMyDataFromBusiness(
  businessId: string
): Promise<{ error?: string }> {
  if (!UUID_RE.test(businessId)) return { error: 'Identificador inválido.' }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { error } = await supabase.rpc('erase_user_data_from_business', {
    p_business_id: businessId,
  })

  if (error) return { error: 'Erro ao excluir os dados. Tente novamente.' }

  revalidatePath('/settings/privacidade')
  return {}
}
