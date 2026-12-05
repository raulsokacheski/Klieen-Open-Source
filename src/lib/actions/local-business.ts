'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { query } from '@/lib/db/client'
import { getServerUser } from '@/lib/auth/server-user'
import { slugifyScheduleToken } from '@/lib/booking/public-schedule-slug'

const ACTIVE_BUSINESS_COOKIE = 'active_business_id'

export type LocalBusiness = {
  id: string
  name: string
  slug: string
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  }
}

function uniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}

export async function listMyBusinesses(): Promise<LocalBusiness[]> {
  const user = await getServerUser()
  if (!user) return []
  return query<LocalBusiness>(
    `SELECT id, name, slug
       FROM public.businesses
      WHERE user_id = $1
      ORDER BY created_at`,
    [user.id],
  )
}

export async function readActiveBusinessId(): Promise<string | null> {
  const store = await cookies()
  return store.get(ACTIVE_BUSINESS_COOKIE)?.value ?? null
}

export async function ownedActiveBusinessId(): Promise<string | null> {
  const user = await getServerUser()
  const businessId = await readActiveBusinessId()
  if (!user || !businessId) return null
  const rows = await query<{ id: string }>(
    `SELECT id FROM public.businesses WHERE id = $1 AND user_id = $2`,
    [businessId, user.id],
  )
  return rows[0]?.id ?? null
}

export async function createLocalBusiness(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const name = ((formData.get('name') as string | null) ?? '').trim()
  if (name.length < 2 || name.length > 80) {
    redirect('/painel?erro=Informe+um+nome+entre+2+e+80+caracteres')
  }

  const base = slugifyScheduleToken(name).slice(0, 48)
  let createdId: string | null = null
  for (let attempt = 0; attempt < 5 && !createdId; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`.slice(0, 60)
    try {
      const rows = await query<{ id: string }>(
        `INSERT INTO public.businesses (user_id, name, slug)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [user.id, name, slug],
      )
      createdId = rows[0]?.id ?? null
    } catch (error) {
      if (!uniqueViolation(error)) {
        console.error('consultório local:', error instanceof Error ? error.message : 'falha')
        redirect('/painel?erro=Não+foi+possível+criar+o+consultório')
      }
    }
  }

  if (!createdId) redirect('/painel?erro=Não+foi+possível+criar+o+consultório')

  const store = await cookies()
  store.set(ACTIVE_BUSINESS_COOKIE, createdId, cookieOptions())
  revalidatePath('/painel')
  redirect('/painel')
}

export async function selectLocalBusiness(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const businessId = ((formData.get('business_id') as string | null) ?? '').trim()
  const rows = await query<{ id: string }>(
    `SELECT id FROM public.businesses WHERE id = $1 AND user_id = $2`,
    [businessId, user.id],
  )
  if (!rows[0]) redirect('/painel?erro=Consultório+não+encontrado')

  const store = await cookies()
  store.set(ACTIVE_BUSINESS_COOKIE, rows[0].id, cookieOptions())
  revalidatePath('/painel')
  redirect('/painel')
}
