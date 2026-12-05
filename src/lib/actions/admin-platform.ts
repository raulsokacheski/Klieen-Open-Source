'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/db-client/admin'
import { SIMPLIFIED_PAGE_KEY, BETA_SIGNUP_GATE_KEY } from '@/lib/platform/platform-settings'

/**
 * Liga/desliga a trava da página pública simplificada (somente super admin).
 * Quando desligada, o público é redirecionado ao agendamento e a edição no
 * dashboard fica oculta.
 */
export async function setSimplifiedPublicPageEnabled(
  enabled: boolean,
): Promise<{ error?: string }> {
  const { admin } = await requireAdmin('full_access')

  const supabase = createAdminClient()
  const { error } = await supabase.from('platform_settings').upsert(
    {
      key: SIMPLIFIED_PAGE_KEY,
      value: enabled,
      updated_at: new Date().toISOString(),
      updated_by: admin.user_id,
    },
    { onConflict: 'key' },
  )

  if (error) return { error: 'Não foi possível salvar a configuração. Tente novamente.' }

  await logAdminAction({
    adminUserId: admin.id,
    action: enabled ? 'simplified_public_page_enabled' : 'simplified_public_page_disabled',
    resourceType: 'platform_settings',
    resourceId: SIMPLIFIED_PAGE_KEY,
  })

  revalidatePath('/admin/dashboard')
  return {}
}

/** Liga/desliga a trava de cadastro beta (código obrigatório no signup). */
export async function setBetaSignupGateEnabled(
  enabled: boolean,
): Promise<{ error?: string }> {
  const { admin } = await requireAdmin('full_access')

  const supabase = createAdminClient()
  const { error } = await supabase.from('platform_settings').upsert(
    {
      key: BETA_SIGNUP_GATE_KEY,
      value: enabled,
      updated_at: new Date().toISOString(),
      updated_by: admin.user_id,
    },
    { onConflict: 'key' },
  )

  if (error) return { error: 'Não foi possível salvar a configuração. Tente novamente.' }

  await logAdminAction({
    adminUserId: admin.id,
    action: enabled ? 'beta_signup_gate_enabled' : 'beta_signup_gate_disabled',
    resourceType: 'platform_settings',
    resourceId: BETA_SIGNUP_GATE_KEY,
  })

  revalidatePath('/admin/dashboard')
  revalidatePath('/register')
  return {}
}
