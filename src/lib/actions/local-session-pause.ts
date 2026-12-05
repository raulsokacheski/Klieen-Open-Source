'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { getServerUser } from '@/lib/auth/server-user'
import { query } from '@/lib/db/client'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function fail(message: string): never {
  redirect(`/painel?erro=${encodeURIComponent(message)}`)
}

function uniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}

async function requireOwnedBusiness(): Promise<string> {
  const businessId = await ownedActiveBusinessId()
  if (!businessId) fail('Escolha um consultório ativo')
  return businessId
}

export async function pauseLocalSession(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await requireOwnedBusiness()
  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail('Consulta não encontrada')

  const updated = await query<{ id: string }>(
    `UPDATE public.booking_requests
        SET session_paused_at = now()
      WHERE id = $1
        AND business_id = $2
        AND session_started_at IS NOT NULL
        AND session_ended_at IS NULL
        AND session_paused_at IS NULL
        AND status <> 'done'
      RETURNING id`,
    [bookingId, businessId],
  )
  if (!updated[0]) fail('Não há atendimento em andamento para pausar')

  revalidatePath('/painel')
  redirect('/painel')
}

export async function resumeLocalSession(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const businessId = await requireOwnedBusiness()
  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail('Consulta não encontrada')

  try {
    const updated = await query<{ id: string }>(
      `UPDATE public.booking_requests
          SET session_pause_accumulated_seconds = session_pause_accumulated_seconds
                + GREATEST(0, floor(extract(epoch FROM (now() - session_paused_at)))::int),
              session_paused_at = NULL
        WHERE id = $1
          AND business_id = $2
          AND session_started_at IS NOT NULL
          AND session_ended_at IS NULL
          AND session_paused_at IS NOT NULL
          AND status <> 'done'
        RETURNING id`,
      [bookingId, businessId],
    )
    if (!updated[0]) fail('Não há atendimento pausado para retomar')
  } catch (error) {
    if (uniqueViolation(error)) {
      fail('Já existe um atendimento em andamento. Pause ou encerre antes de retomar.')
    }
    throw error
  }

  revalidatePath('/painel')
  redirect('/painel')
}
