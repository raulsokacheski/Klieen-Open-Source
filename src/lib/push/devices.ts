import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'

export type PushAppVariant = 'local' | 'dev' | 'prod'
export type PushPlatform = 'android' | 'ios' | 'web'

/** Valor persistido em user_push_devices.app_variant (migration 356 + 364). */
export type PushAppVariantDb = 'local' | 'internal' | 'dev' | 'prod'

const VARIANTS = new Set(['local', 'dev', 'prod'])
const PLATFORMS = new Set(['android', 'ios', 'web'])

export function toDbAppVariant(variant: PushAppVariant): PushAppVariantDb {
  return variant
}

export function parsePushRegisterBody(body: unknown): {
  token: string
  platform: PushPlatform
  appVariant: PushAppVariant
  deviceId: string | null
} | { error: string } {
  if (!body || typeof body !== 'object') return { error: 'Dados inválidos.' }
  const o = body as Record<string, unknown>
  const token = typeof o.token === 'string' ? o.token.trim() : ''
  const platform = typeof o.platform === 'string' ? o.platform.trim() : ''
  const appVariant = typeof o.appVariant === 'string' ? o.appVariant.trim() : 'prod'
  const deviceId =
    typeof o.deviceId === 'string' && o.deviceId.trim() ? o.deviceId.trim() : null

  if (!token || token.length < 20 || token.length > 4096) {
    return { error: 'Token inválido.' }
  }
  if (!PLATFORMS.has(platform)) return { error: 'Platform inválida.' }
  if (!VARIANTS.has(appVariant)) return { error: 'appVariant inválido.' }

  return {
    token,
    platform: platform as PushPlatform,
    appVariant: appVariant as PushAppVariant,
    deviceId,
  }
}

export async function upsertCurrentUserPushDevice(input: {
  token: string
  platform: PushPlatform
  appVariant: PushAppVariant
  deviceId: string | null
}): Promise<{ error: string } | { success: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const now = new Date().toISOString()
  const { error } = await supabase.from('user_push_devices').upsert(
    {
      user_id: user.id,
      fcm_token: input.token,
      platform: input.platform,
      app_variant: toDbAppVariant(input.appVariant),
      device_id: input.deviceId,
      updated_at: now,
      last_seen_at: now,
    },
    { onConflict: 'user_id,fcm_token' },
  )

  if (error) {
    console.error('[push] upsert device', error.message)
    return { error: 'Não foi possível registrar o dispositivo.' }
  }
  return { success: true }
}

export async function deleteCurrentUserPushDevice(
  token: string | null,
): Promise<{ error: string } | { success: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  let q = supabase.from('user_push_devices').delete().eq('user_id', user.id)
  if (token?.trim()) q = q.eq('fcm_token', token.trim())

  const { error } = await q
  if (error) {
    console.error('[push] delete device', error.message)
    return { error: 'Não foi possível remover o dispositivo.' }
  }
  return { success: true }
}

/** Logout / delete account — service role purge. */
export async function deleteAllPushDevicesForUser(userId: string): Promise<void> {
  if (!userId) return
  const admin = createAdminClient()
  await admin.from('user_push_devices').delete().eq('user_id', userId)
}
