'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { normalizeBrazilLocalPhoneDigits } from '@/lib/phone/normalize-brazil-local-phone'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'

export interface UserPersonProfile {
  id: string
  full_name: string
  phone: string | null
  birth_date: string | null
  address_cep: string | null
  address_logradouro: string | null
  address_numero: string | null
  address_complemento: string | null
  address_bairro: string | null
  address_cidade: string | null
  address_estado: string | null
}

export type PersonProfileState =
  | { error: string }
  | { success: true; id?: string; person?: UserPersonProfile }
  | undefined

export async function getUserPersonProfiles(): Promise<UserPersonProfile[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('user_person_profiles')
    .select('id, full_name, phone, birth_date, address_cep, address_logradouro, address_numero, address_complemento, address_bairro, address_cidade, address_estado')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })

  return (data ?? []) as UserPersonProfile[]
}

export async function addPersonProfile(
  _prev: PersonProfileState,
  formData: FormData
): Promise<PersonProfileState> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const full_name           = normalizePatientDisplayName((formData.get('full_name') as string | null) ?? '')
  const phoneRaw            = (formData.get('phone')               as string | null)?.trim() ?? ''
  let phoneStore: string | null = null
  if (phoneRaw) {
    const n = normalizeBrazilLocalPhoneDigits(phoneRaw)
    if (!n) return { error: 'Telefone inválido.' }
    phoneStore = n
  }
  const birth_date          = (formData.get('birth_date')          as string | null)?.trim() || null
  const address_cep         = (formData.get('address_cep')         as string | null)?.trim() ?? ''
  const address_logradouro  = (formData.get('address_logradouro')  as string | null)?.trim() ?? ''
  const address_numero      = (formData.get('address_numero')      as string | null)?.trim() ?? ''
  const address_complemento = (formData.get('address_complemento') as string | null)?.trim() ?? ''
  const address_bairro      = (formData.get('address_bairro')      as string | null)?.trim() ?? ''
  const address_cidade      = (formData.get('address_cidade')      as string | null)?.trim() ?? ''
  const address_estado      = (formData.get('address_estado')      as string | null)?.trim().toUpperCase().slice(0, 2) ?? ''

  if (!full_name) return { error: 'Informe o nome completo.' }

  const { data, error } = await supabase
    .from('user_person_profiles')
    .insert({
      user_id: user.id, full_name,
      phone: phoneStore, birth_date,
      address_cep: address_cep || null,
      address_logradouro: address_logradouro || null,
      address_numero: address_numero || null,
      address_complemento: address_complemento || null,
      address_bairro: address_bairro || null,
      address_cidade: address_cidade || null,
      address_estado: address_estado || null,
    })
    .select('id')
    .single()

  if (error) return { error: 'Não foi possível salvar. Tente novamente.' }

  const person: UserPersonProfile = {
    id: data.id,
    full_name,
    phone: phoneStore,
    birth_date,
    address_cep: address_cep || null,
    address_logradouro: address_logradouro || null,
    address_numero: address_numero || null,
    address_complemento: address_complemento || null,
    address_bairro: address_bairro || null,
    address_cidade: address_cidade || null,
    address_estado: address_estado || null,
  }

  revalidatePath('/settings/perfil')
  return { success: true, id: data.id, person }
}

export async function updatePersonProfile(
  _prev: PersonProfileState,
  formData: FormData
): Promise<PersonProfileState> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const id                  = (formData.get('id')                  as string | null)?.trim() ?? ''
  const full_name           = normalizePatientDisplayName((formData.get('full_name') as string | null) ?? '')
  const phoneRaw            = (formData.get('phone')               as string | null)?.trim() ?? ''
  let phoneStore: string | null = null
  if (phoneRaw) {
    const n = normalizeBrazilLocalPhoneDigits(phoneRaw)
    if (!n) return { error: 'Telefone inválido.' }
    phoneStore = n
  }
  const birth_date          = (formData.get('birth_date')          as string | null)?.trim() || null
  const address_cep         = (formData.get('address_cep')         as string | null)?.trim() ?? ''
  const address_logradouro  = (formData.get('address_logradouro')  as string | null)?.trim() ?? ''
  const address_numero      = (formData.get('address_numero')      as string | null)?.trim() ?? ''
  const address_complemento = (formData.get('address_complemento') as string | null)?.trim() ?? ''
  const address_bairro      = (formData.get('address_bairro')      as string | null)?.trim() ?? ''
  const address_cidade      = (formData.get('address_cidade')      as string | null)?.trim() ?? ''
  const address_estado      = (formData.get('address_estado')      as string | null)?.trim().toUpperCase().slice(0, 2) ?? ''

  if (!id)        return { error: 'ID inválido.' }
  if (!full_name) return { error: 'Informe o nome completo.' }

  const { error } = await supabase
    .from('user_person_profiles')
    .update({
      full_name,
      phone: phoneStore, birth_date,
      address_cep: address_cep || null,
      address_logradouro: address_logradouro || null,
      address_numero: address_numero || null,
      address_complemento: address_complemento || null,
      address_bairro: address_bairro || null,
      address_cidade: address_cidade || null,
      address_estado: address_estado || null,
    })
    .eq('id', id)
    .eq('user_id', user.id)

  if (error) return { error: 'Não foi possível salvar. Tente novamente.' }

  revalidatePath('/settings/perfil')
  return { success: true }
}

export async function deletePersonProfile(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  // Cancel all active bookings linked to this person profile before deleting.
  await supabase
    .from('booking_requests')
    .update({ status: 'cancelled' })
    .eq('person_profile_id', id)
    .in('status', ['pending', 'contacted', 'scheduled'])

  const { error } = await supabase
    .from('user_person_profiles')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)

  if (error) return { error: 'Não foi possível remover. Tente novamente.' }

  revalidatePath('/settings/perfil')
  return {}
}
