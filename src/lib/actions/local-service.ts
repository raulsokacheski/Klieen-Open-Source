'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { getServerUser } from '@/lib/auth/server-user'
import { isAllowedServiceDuration, SERVICE_DURATION_ERROR } from '@/lib/booking/service-duration'
import { query } from '@/lib/db/client'

export type LocalService = {
  id: string
  name: string
  duration_min: number
}

export async function listActiveBusinessServices(): Promise<LocalService[]> {
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return []
  return query<LocalService>(
    `SELECT id, name, duration_min
       FROM public.business_services
      WHERE business_id = $1
        AND is_active = true
      ORDER BY sort_order, created_at`,
    [businessId],
  )
}

export async function createLocalService(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const businessId = await ownedActiveBusinessId()
  if (!businessId) redirect('/painel?erro=Escolha+um+consultório+ativo')

  const name = ((formData.get('service_name') as string | null) ?? '').trim()
  const duration = Number(formData.get('duration_min'))
  if (name.length < 2 || name.length > 80) {
    redirect('/painel?erro=Informe+o+nome+do+serviço')
  }
  if (!isAllowedServiceDuration(duration)) {
    redirect(`/painel?erro=${encodeURIComponent(SERVICE_DURATION_ERROR)}`)
  }

  await query(
    `INSERT INTO public.business_services (business_id, name, duration_min)
     VALUES ($1, $2, $3)`,
    [businessId, name, duration],
  )
  revalidatePath('/painel')
  redirect('/painel')
}
