'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { getServerUser } from '@/lib/auth/server-user'
import { query } from '@/lib/db/client'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type LocalAttendanceNote = {
  booking_id: string
  patient_name: string
  preferred_date: string
  preferred_time: string
  professional_name: string | null
  service_name: string | null
  content: string | null
}

function fail(bookingId: string, message: string): never {
  const path = UUID_RE.test(bookingId) ? `/painel/ficha/${bookingId}` : '/painel'
  redirect(`${path}?erro=${encodeURIComponent(message)}`)
}

export async function readLocalAttendanceNote(bookingId: string): Promise<LocalAttendanceNote | null> {
  if (!UUID_RE.test(bookingId)) return null
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return null
  const rows = await query<LocalAttendanceNote>(
    `SELECT br.id AS booking_id,
            br.patient_name,
            br.preferred_date::text AS preferred_date,
            to_char(br.preferred_time, 'HH24:MI') AS preferred_time,
            br.professional_name,
            br.service_name,
            n.content
       FROM public.booking_requests br
       LEFT JOIN public.booking_attendance_notes n
         ON n.booking_id = br.id
        AND n.business_id = br.business_id
      WHERE br.id = $1
        AND br.business_id = $2
        AND br.status <> 'cancelled'`,
    [bookingId, businessId],
  )
  return rows[0] ?? null
}

export async function saveLocalAttendanceNote(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  const content = ((formData.get('content') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail(bookingId, 'Consulta não encontrada')
  if (content.length < 1 || content.length > 4000) fail(bookingId, 'Escreva a ficha com até 4000 caracteres')

  const businessId = await ownedActiveBusinessId()
  if (!businessId) redirect('/painel?erro=Escolha+um+consultório+ativo')

  const booking = await query<{ id: string }>(
    `SELECT id
       FROM public.booking_requests
      WHERE id = $1
        AND business_id = $2
        AND status <> 'cancelled'`,
    [bookingId, businessId],
  )
  if (!booking[0]) fail(bookingId, 'Consulta não encontrada')

  await query(
    `INSERT INTO public.booking_attendance_notes (business_id, booking_id, content, created_by)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (booking_id) DO UPDATE
        SET content = EXCLUDED.content,
            updated_at = now(),
            created_by = EXCLUDED.created_by
      WHERE booking_attendance_notes.business_id = EXCLUDED.business_id`,
    [businessId, bookingId, content, user.id],
  )

  revalidatePath('/painel')
  revalidatePath(`/painel/ficha/${bookingId}`)
  redirect(`/painel/ficha/${bookingId}?ok=1`)
}
