'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { query } from '@/lib/db/client'
import { getServerUser } from '@/lib/auth/server-user'
import { ownedActiveBusinessId } from '@/lib/actions/local-business'

export type LocalProfessional = {
  id: string
  name: string
  specialty: string | null
}

export async function listActiveBusinessProfessionals(): Promise<LocalProfessional[]> {
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return []
  return query<LocalProfessional>(
    `SELECT id, name, specialty
       FROM public.business_professionals
      WHERE business_id = $1
        AND is_active = true
      ORDER BY sort_order, created_at`,
    [businessId],
  )
}

export async function createLocalProfessional(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const businessId = await ownedActiveBusinessId()
  if (!businessId) redirect('/painel?erro=Escolha+um+consultório+ativo')

  const name = ((formData.get('professional_name') as string | null) ?? '').trim()
  const specialty = ((formData.get('specialty') as string | null) ?? '').trim()
  if (name.length < 2 || name.length > 80) {
    redirect('/painel?erro=Informe+o+nome+do+profissional')
  }

  await query(
    `INSERT INTO public.business_professionals (business_id, name, specialty, professional_type)
     VALUES ($1, $2, $3, 'local')`,
    [businessId, name, specialty || null],
  )
  revalidatePath('/painel')
  redirect('/painel')
}
