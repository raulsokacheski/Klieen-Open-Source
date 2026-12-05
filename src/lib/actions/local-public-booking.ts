'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ensureLocalBusinessPatient } from '@/lib/patients/local-business-patient'
import { buildOpenSlots, saoPauloNow, validIsoDate, validQuarterHour, type ScheduleWindow } from '@/lib/booking/local-open-slots'
import { PUBLIC_BOOKABLE_SERVICE_SQL } from '@/lib/booking/public-bookable-service'
import { query } from '@/lib/db/client'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type PublicClinicOption = { id: string; name: string; specialty?: string | null; duration_min?: number }

export type PublicClinic = {
  id: string
  name: string
  slug: string
  professionals: PublicClinicOption[]
  services: PublicClinicOption[]
}

function fail(slug: string, message: string): never {
  redirect(`/c/${encodeURIComponent(slug)}?erro=${encodeURIComponent(message)}`)
}

export async function readPublicClinic(slug: string): Promise<PublicClinic | null> {
  const clean = slug.trim().toLowerCase()
  if (!/^[a-z0-9-]{1,60}$/.test(clean)) return null
  const businesses = await query<{ id: string; name: string; slug: string }>(
    `SELECT id, name, slug FROM public.businesses WHERE slug = $1`,
    [clean],
  )
  const business = businesses[0]
  if (!business) return null
  const [professionals, services] = await Promise.all([
    query<PublicClinicOption>(
      `SELECT id, name, specialty
         FROM public.business_professionals
        WHERE business_id = $1
          AND is_active = true
          AND show_on_public_page = true
          AND deleted_at IS NULL
        ORDER BY sort_order, created_at`,
      [business.id],
    ),
    query<PublicClinicOption>(
      `SELECT id, name, duration_min
         FROM public.business_services
        WHERE business_id = $1
          AND ${PUBLIC_BOOKABLE_SERVICE_SQL}
        ORDER BY sort_order, created_at`,
      [business.id],
    ),
  ])
  return { ...business, professionals, services }
}

export async function listPublicOpenSlots(input: {
  businessId: string
  professionalId: string
  serviceId: string
  date: string
}): Promise<string[]> {
  if (!validIsoDate(input.date) || !UUID_RE.test(input.professionalId) || !UUID_RE.test(input.serviceId)) return []
  const services = await query<{ duration_min: number }>(
    `SELECT duration_min
       FROM public.business_services
      WHERE id = $1
        AND business_id = $2
        AND ${PUBLIC_BOOKABLE_SERVICE_SQL}`,
    [input.serviceId, input.businessId],
  )
  const duration = services[0]?.duration_min
  if (!duration) return []
  const [windows, busy] = await Promise.all([
    query<ScheduleWindow>(
      `SELECT ps.day_of_week,
              to_char(ps.start_time, 'HH24:MI') AS start_time,
              to_char(ps.end_time, 'HH24:MI') AS end_time
         FROM public.professional_schedules ps
         JOIN public.business_professionals p ON p.id = ps.professional_id
        WHERE p.id = $1
          AND p.business_id = $2
          AND p.is_active = true
          AND p.show_on_public_page = true
          AND p.deleted_at IS NULL`,
      [input.professionalId, input.businessId],
    ),
    query<{ start: string; durationMin: number }>(
      `SELECT to_char(preferred_time, 'HH24:MI') AS start,
              COALESCE(service_duration_min, 30) AS "durationMin"
         FROM public.booking_requests
        WHERE business_id = $1
          AND professional_id = $2
          AND preferred_date = $3::date
          AND status <> 'cancelled'
          AND preferred_time IS NOT NULL`,
      [input.businessId, input.professionalId, input.date],
    ),
  ])
  return buildOpenSlots({
    date: input.date,
    durationMin: duration,
    windows,
    busy,
    now: saoPauloNow(),
  })
}

export async function createPublicLocalBooking(formData: FormData) {
  const slug = ((formData.get('slug') as string | null) ?? '').trim().toLowerCase()
  const clinic = await readPublicClinic(slug)
  if (!clinic) redirect('/')

  const patientName = ((formData.get('patient_name') as string | null) ?? '').trim()
  const phoneDigits = normalizeBrazilPhoneDigits((formData.get('patient_phone') as string | null) ?? '')
  const preferredDate = ((formData.get('preferred_date') as string | null) ?? '').trim()
  const preferredTime = ((formData.get('preferred_time') as string | null) ?? '').trim().slice(0, 5)
  const professionalId = ((formData.get('professional_id') as string | null) ?? '').trim()
  const serviceId = ((formData.get('service_id') as string | null) ?? '').trim()

  if (patientName.length < 2 || patientName.length > 80) fail(slug, 'Informe o nome do paciente')
  if (phoneDigits.length < 12) fail(slug, 'Informe um telefone com DDD, como (43) 99999-9999')
  if (!validIsoDate(preferredDate) || !validQuarterHour(preferredTime)) fail(slug, 'Escolha data e horário')
  if (!clinic.professionals.some((item) => item.id === professionalId)) fail(slug, 'Escolha o profissional')
  if (!clinic.services.some((item) => item.id === serviceId)) fail(slug, 'Escolha o serviço')

  const slots = await listPublicOpenSlots({
    businessId: clinic.id,
    professionalId,
    serviceId,
    date: preferredDate,
  })
  if (!slots.includes(preferredTime)) fail(slug, 'Esse horário não está livre')

  const service = clinic.services.find((item) => item.id === serviceId)
  const professional = clinic.professionals.find((item) => item.id === professionalId)
  const displayName = normalizePatientDisplayName(patientName)
  const patientId = await ensureLocalBusinessPatient(clinic.id, phoneDigits, displayName)

  await query(
    `INSERT INTO public.booking_requests (
       business_id, patient_name, patient_phone, preferred_date, preferred_time,
       status, service_id, service_name, service_duration_min, professional_id, professional_name,
       business_patient_id
     ) VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, $8, $9, $10, $11)`,
    [
      clinic.id,
      displayName,
      phoneDigits,
      preferredDate,
      preferredTime,
      serviceId,
      service?.name ?? null,
      service?.duration_min ?? 30,
      professionalId,
      professional?.name ?? null,
      patientId,
    ],
  )

  revalidatePath('/painel')
  revalidatePath(`/c/${clinic.slug}`)
  redirect(`/c/${clinic.slug}?ok=1`)
}
