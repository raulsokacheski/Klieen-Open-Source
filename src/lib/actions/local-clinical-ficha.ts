'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { getServerUser } from '@/lib/auth/server-user'
import {
  localClinicalPayloadIsEmpty,
  parseLocalClinicalPayload,
  type LocalClinicalPayload,
} from '@/lib/clinical/local-ficha-payload'
import { query } from '@/lib/db/client'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type LocalClinicalHistoryItem = {
  booking_id: string
  preferred_date: string
  queixa: string
}

export type LocalClinicalFicha = {
  booking_id: string
  patient_name: string
  preferred_date: string
  preferred_time: string
  professional_name: string | null
  service_name: string | null
  can_save: boolean
  payload: LocalClinicalPayload
  history: LocalClinicalHistoryItem[]
}

type FichaRow = {
  booking_id: string
  patient_name: string
  preferred_date: string
  preferred_time: string
  professional_name: string | null
  professional_id: string | null
  business_patient_id: string | null
  service_name: string | null
  payload: unknown
}

function fail(bookingId: string, message: string): never {
  const path = UUID_RE.test(bookingId) ? `/painel/ficha/${bookingId}` : '/painel'
  redirect(`${path}?erro=${encodeURIComponent(message)}`)
}

function clipField(value: FormDataEntryValue | null): string {
  return (typeof value === 'string' ? value : '').trim().slice(0, 2000)
}

export async function readLocalClinicalFicha(bookingId: string): Promise<LocalClinicalFicha | null> {
  if (!UUID_RE.test(bookingId)) return null
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return null
  const rows = await query<FichaRow>(
    `SELECT br.id AS booking_id,
            br.patient_name,
            br.preferred_date::text AS preferred_date,
            to_char(br.preferred_time, 'HH24:MI') AS preferred_time,
            br.professional_name,
            br.professional_id::text AS professional_id,
            br.business_patient_id::text AS business_patient_id,
            br.service_name,
            f.payload
       FROM public.booking_requests br
       LEFT JOIN public.clinical_ficha_records f
         ON f.booking_id = br.id
        AND f.business_id = br.business_id
      WHERE br.id = $1
        AND br.business_id = $2
        AND br.status <> 'cancelled'`,
    [bookingId, businessId],
  )
  const row = rows[0]
  if (!row) return null
  const history = row.business_patient_id
    ? await query<{ booking_id: string; preferred_date: string; payload: unknown }>(
        `SELECT br.id AS booking_id,
                br.preferred_date::text AS preferred_date,
                f.payload
           FROM public.clinical_ficha_records f
           JOIN public.booking_requests br
             ON br.id = f.booking_id
            AND br.business_id = f.business_id
          WHERE f.business_id = $1
            AND f.business_patient_id = $2
            AND f.booking_id <> $3
            AND br.status <> 'cancelled'
          ORDER BY br.preferred_date DESC NULLS LAST, f.created_at DESC
          LIMIT 8`,
        [businessId, row.business_patient_id, row.booking_id],
      )
    : []
  return {
    booking_id: row.booking_id,
    patient_name: row.patient_name,
    preferred_date: row.preferred_date,
    preferred_time: row.preferred_time,
    professional_name: row.professional_name,
    service_name: row.service_name,
    can_save: Boolean(row.professional_id && row.business_patient_id),
    payload: parseLocalClinicalPayload(row.payload),
    history: history.map((item) => ({
      booking_id: item.booking_id,
      preferred_date: item.preferred_date,
      queixa: parseLocalClinicalPayload(item.payload).queixa,
    })),
  }
}

export async function saveLocalClinicalFicha(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail(bookingId, 'Consulta não encontrada')

  const payload: LocalClinicalPayload = {
    queixa: clipField(formData.get('queixa')),
    refracao: clipField(formData.get('refracao')),
    conduta: clipField(formData.get('conduta')),
  }
  if (localClinicalPayloadIsEmpty(payload)) fail(bookingId, 'Preencha ao menos um campo da ficha')

  const businessId = await ownedActiveBusinessId()
  if (!businessId) redirect('/painel?erro=Escolha+um+consultório+ativo')

  const booking = await query<{ professional_id: string | null; business_patient_id: string | null }>(
    `SELECT professional_id::text AS professional_id,
            business_patient_id::text AS business_patient_id
       FROM public.booking_requests
      WHERE id = $1
        AND business_id = $2
        AND status <> 'cancelled'`,
    [bookingId, businessId],
  )
  const row = booking[0]
  if (!row?.professional_id || !row.business_patient_id) {
    fail(bookingId, 'Este horário precisa de profissional e paciente para gravar a ficha')
  }

  await query(
    `INSERT INTO public.clinical_ficha_records (
       business_id, business_patient_id, professional_id, booking_id, payload, created_by
     ) VALUES ($1, $2, $3, $4, $5::jsonb, $6)
     ON CONFLICT (booking_id) DO UPDATE
        SET payload = EXCLUDED.payload,
            updated_at = now(),
            created_by = EXCLUDED.created_by
      WHERE clinical_ficha_records.business_id = EXCLUDED.business_id`,
    [businessId, row.business_patient_id, row.professional_id, bookingId, JSON.stringify(payload), user.id],
  )

  revalidatePath('/painel')
  revalidatePath(`/painel/ficha/${bookingId}`)
  redirect(`/painel/ficha/${bookingId}?ok=ficha`)
}
