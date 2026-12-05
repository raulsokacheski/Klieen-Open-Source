'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { getServerUser } from '@/lib/auth/server-user'
import { validQuarterHour } from '@/lib/booking/local-open-slots'
import { query } from '@/lib/db/client'

export type LocalWeeklyHours = {
  days: number[]
  start: string
  end: string
  saved: boolean
}

export async function readActiveWeeklyHours(): Promise<LocalWeeklyHours> {
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return { days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00', saved: false }
  const rows = await query<{ day_of_week: number; start_time: string; end_time: string }>(
    `SELECT ps.day_of_week,
            to_char(ps.start_time, 'HH24:MI') AS start_time,
            to_char(ps.end_time, 'HH24:MI') AS end_time
       FROM public.professional_schedules ps
       JOIN public.business_professionals p ON p.id = ps.professional_id
      WHERE p.business_id = $1
        AND p.is_active = true
      ORDER BY ps.day_of_week, ps.start_time`,
    [businessId],
  )
  if (rows.length === 0) return { days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00', saved: false }
  return {
    days: [...new Set(rows.map((row) => row.day_of_week))],
    start: rows[0].start_time,
    end: rows[0].end_time,
    saved: true,
  }
}

export async function saveLocalWeeklyHours(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await ownedActiveBusinessId()
  if (!businessId) redirect('/painel?erro=Escolha+um+consultório+ativo')

  const days = [...new Set(
    formData.getAll('day').map((value) => Number(value)).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6),
  )]
  const start = ((formData.get('start_time') as string | null) ?? '').slice(0, 5)
  const end = ((formData.get('end_time') as string | null) ?? '').slice(0, 5)
  if (days.length === 0) redirect('/painel?erro=' + encodeURIComponent('Marque pelo menos um dia'))
  if (!validQuarterHour(start) || !validQuarterHour(end) || start >= end) {
    redirect('/painel?erro=' + encodeURIComponent('O horário de atendimento precisa caber na grade de 15 minutos'))
  }

  const professionals = await query<{ id: string }>(
    `SELECT id FROM public.business_professionals WHERE business_id = $1 AND is_active = true`,
    [businessId],
  )
  if (professionals.length === 0) {
    redirect('/painel?erro=' + encodeURIComponent('Cadastre um profissional antes da grade'))
  }

  await query(
    `DELETE FROM public.professional_schedules
      WHERE professional_id IN (
        SELECT id FROM public.business_professionals WHERE business_id = $1 AND is_active = true
      )`,
    [businessId],
  )
  await query(
    `INSERT INTO public.professional_schedules (professional_id, day_of_week, start_time, end_time)
     SELECT p.id, day_of_week, $3::time, $4::time
       FROM public.business_professionals p
       CROSS JOIN unnest($2::int[]) AS day_of_week
      WHERE p.business_id = $1
        AND p.is_active = true`,
    [businessId, days, start, end],
  )

  revalidatePath('/painel')
  redirect('/painel')
}
