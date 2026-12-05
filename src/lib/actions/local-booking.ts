'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { ensureLocalBusinessPatient } from '@/lib/patients/local-business-patient'
import { getServerUser } from '@/lib/auth/server-user'
import { query } from '@/lib/db/client'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type LocalBooking = {
  id: string
  patient_name: string
  patient_phone: string
  preferred_date: string
  preferred_time: string
  status: string
  service_name: string | null
  professional_name: string | null
  session_started_at: string | null
  session_ended_at: string | null
  session_paused_at: string | null
  checked_in_at: string | null
  note_content: string | null
}

function fail(message: string): never {
  redirect(`/painel?erro=${encodeURIComponent(message)}`)
}

function uniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}

function requireOwnedBusiness(): Promise<string> {
  return ownedActiveBusinessId().then((businessId) => {
    if (!businessId) fail('Escolha um consultório ativo')
    return businessId
  })
}

export async function listActiveBusinessBookings(): Promise<LocalBooking[]> {
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return []
  return query<LocalBooking>(
    `SELECT br.id,
            br.patient_name,
            br.patient_phone,
            br.preferred_date::text AS preferred_date,
            to_char(br.preferred_time, 'HH24:MI') AS preferred_time,
            br.status,
            br.service_name,
            br.professional_name,
            br.session_started_at::text AS session_started_at,
            br.session_ended_at::text AS session_ended_at,
            br.session_paused_at::text AS session_paused_at,
            br.checked_in_at::text AS checked_in_at,
            n.content AS note_content
       FROM public.booking_requests br
       LEFT JOIN public.booking_attendance_notes n
         ON n.booking_id = br.id
        AND n.business_id = br.business_id
      WHERE br.business_id = $1
        AND br.status <> 'cancelled'
      ORDER BY (br.session_started_at IS NOT NULL AND br.session_ended_at IS NULL) DESC,
               br.preferred_date DESC,
               br.preferred_time DESC
      LIMIT 20`,
    [businessId],
  )
}

export async function createLocalBooking(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await requireOwnedBusiness()

  const patientName = ((formData.get('patient_name') as string | null) ?? '').trim()
  const phoneDigits = normalizeBrazilPhoneDigits((formData.get('patient_phone') as string | null) ?? '')
  const preferredDate = ((formData.get('preferred_date') as string | null) ?? '').trim()
  const preferredTime = ((formData.get('preferred_time') as string | null) ?? '').trim().slice(0, 5)
  const professionalId = ((formData.get('professional_id') as string | null) ?? '').trim()
  const serviceId = ((formData.get('service_id') as string | null) ?? '').trim()

  if (patientName.length < 2 || patientName.length > 80) fail('Informe o nome do paciente')
  if (phoneDigits.length < 12) fail('Informe um telefone com DDD, como (43) 99999-9999')
  if (!validDate(preferredDate)) fail('Informe a data do atendimento')
  if (!validQuarterHour(preferredTime)) fail('O horário precisa cair na grade de 15 minutos')
  if (!UUID_RE.test(professionalId) || !UUID_RE.test(serviceId)) {
    fail('Escolha o profissional e o serviço')
  }

  const snapshot = await query<{
    professional_name: string
    service_name: string
    duration_min: number
  }>(
    `SELECT p.name AS professional_name, s.name AS service_name, s.duration_min
       FROM public.business_professionals p
       JOIN public.business_services s ON s.business_id = p.business_id
      WHERE p.id = $1
        AND s.id = $2
        AND p.business_id = $3
        AND p.is_active = true
        AND s.is_active = true`,
    [professionalId, serviceId, businessId],
  )
  const row = snapshot[0]
  if (!row) fail('Profissional ou serviço não pertence a este consultório')

  const displayName = normalizePatientDisplayName(patientName)
  const patientId = await ensureLocalBusinessPatient(businessId, phoneDigits, displayName)

  await query(
    `INSERT INTO public.booking_requests (
       business_id, patient_name, patient_phone, preferred_date, preferred_time,
       status, service_id, service_name, service_duration_min, professional_id, professional_name,
       business_patient_id
     ) VALUES ($1, $2, $3, $4, $5, 'scheduled', $6, $7, $8, $9, $10, $11)`,
    [
      businessId,
      displayName,
      phoneDigits,
      preferredDate,
      preferredTime,
      serviceId,
      row.service_name,
      row.duration_min,
      professionalId,
      row.professional_name,
      patientId,
    ],
  )
  revalidatePath('/painel')
  redirect('/painel')
}

export async function startLocalSession(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await requireOwnedBusiness()
  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail('Consulta não encontrada')

  const open = await query<{ id: string }>(
    `SELECT id
       FROM public.booking_requests
      WHERE business_id = $1
        AND session_started_at IS NOT NULL
        AND session_ended_at IS NULL
        AND session_paused_at IS NULL
        AND status <> 'done'
        AND id <> $2
      LIMIT 1`,
    [businessId, bookingId],
  )
  if (open[0]) fail('Já existe um atendimento em andamento. Pause ou encerre antes de iniciar outro.')

  const target = await query<{ checked_in_at: string | null; session_started_at: string | null }>(
    `SELECT checked_in_at::text AS checked_in_at, session_started_at::text AS session_started_at
       FROM public.booking_requests
      WHERE id = $1
        AND business_id = $2
        AND status <> 'cancelled'
        AND status <> 'done'`,
    [bookingId, businessId],
  )
  if (!target[0]) fail('Consulta não encontrada ou já iniciada')
  if (!target[0].checked_in_at) fail('Faça o check-in antes de iniciar')

  try {
    const updated = await query<{ id: string }>(
      `UPDATE public.booking_requests
          SET session_started_at = now()
        WHERE id = $1
          AND business_id = $2
          AND session_started_at IS NULL
          AND session_ended_at IS NULL
          AND checked_in_at IS NOT NULL
          AND status <> 'done'
          AND status <> 'cancelled'
        RETURNING id`,
      [bookingId, businessId],
    )
    if (!updated[0]) fail('Consulta não encontrada ou já iniciada')
  } catch (error) {
    if (uniqueViolation(error)) {
      fail('Já existe um atendimento em andamento. Pause ou encerre antes de iniciar outro.')
    }
    throw error
  }

  revalidatePath('/painel')
  redirect('/painel')
}

export async function endLocalSession(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await requireOwnedBusiness()
  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail('Consulta não encontrada')

  const updated = await query<{ id: string }>(
    `UPDATE public.booking_requests
        SET session_ended_at = now(),
            status = 'done'
      WHERE id = $1
        AND business_id = $2
        AND session_started_at IS NOT NULL
        AND session_ended_at IS NULL
      RETURNING id`,
    [bookingId, businessId],
  )
  if (!updated[0]) fail('Não há atendimento em andamento para encerrar')

  revalidatePath('/painel')
  redirect('/painel')
}

export async function checkInLocalBooking(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await requireOwnedBusiness()
  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail('Consulta não encontrada')

  const updated = await query<{ id: string }>(
    `UPDATE public.booking_requests
        SET checked_in_at = now()
      WHERE id = $1
        AND business_id = $2
        AND checked_in_at IS NULL
        AND session_started_at IS NULL
        AND status <> 'cancelled'
        AND status <> 'done'
      RETURNING id`,
    [bookingId, businessId],
  )
  if (!updated[0]) fail('Este horário não está aguardando check-in')

  revalidatePath('/painel')
  redirect('/painel')
}

export async function cancelLocalBooking(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await requireOwnedBusiness()
  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail('Consulta não encontrada')

  const updated = await query<{ id: string }>(
    `UPDATE public.booking_requests
        SET status = 'cancelled'
      WHERE id = $1
        AND business_id = $2
        AND session_started_at IS NULL
        AND status <> 'done'
        AND status <> 'cancelled'
      RETURNING id`,
    [bookingId, businessId],
  )
  if (!updated[0]) fail('Não é possível cancelar um atendimento em andamento')

  const slug = await query<{ slug: string }>(
    `SELECT slug FROM public.businesses WHERE id = $1`,
    [businessId],
  )
  revalidatePath('/painel')
  if (slug[0]) revalidatePath(`/c/${slug[0].slug}`)
  redirect('/painel')
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function validQuarterHour(value: string): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return false
  return Number(match[2]) % 15 === 0
}
