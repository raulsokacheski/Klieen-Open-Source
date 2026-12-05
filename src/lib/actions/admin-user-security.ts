'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { getAdminUser, logAdminAction, requireAdmin } from '@/lib/admin-auth'
import { isAdminSenhaExtraConfigured, verifyAdminSenhaExtra } from '@/lib/admin-senha-extra'
import { validatePasswordStrength } from '@/lib/auth/password-strength'

export type AdminSetUserPasswordState = { error: string } | { success: true } | undefined

export async function adminSetUserPassword(
  _prev: AdminSetUserPasswordState,
  formData: FormData,
): Promise<AdminSetUserPasswordState> {
  const { admin: actingAdmin } = await requireAdmin('full_access')

  if (!isAdminSenhaExtraConfigured()) {
    return {
      error: 'Ação indisponível: configure ADMIN_SENHA_EXTRA no servidor (mín. 12 caracteres).',
    }
  }

  const senhaExtra = (formData.get('senha_extra_admin') as string | null) ?? ''
  if (!verifyAdminSenhaExtra(senhaExtra)) {
    return { error: 'Senha de confirmação administrativa incorreta.' }
  }

  const targetUserId = ((formData.get('target_user_id') as string | null) ?? '').trim()
  const newPassword = (formData.get('new_password') as string | null) ?? ''
  const confirmPassword = (formData.get('confirm_password') as string | null) ?? ''

  if (!targetUserId) return { error: 'Usuário alvo inválido.' }
  if (newPassword !== confirmPassword) return { error: 'As senhas não coincidem.' }

  const strengthError = validatePasswordStrength(newPassword)
  if (strengthError) return { error: strengthError }

  const targetAdmin = await getAdminUser(targetUserId)
  if (targetAdmin?.role === 'full_access') {
    return { error: 'Não é permitido alterar a senha de outro administrador com acesso total.' }
  }

  const supabase = createAdminClient()
  const { data: targetAuth, error: fetchError } = await supabase.auth.admin.getUserById(targetUserId)
  if (fetchError || !targetAuth.user) {
    return { error: 'Usuário não encontrado.' }
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(targetUserId, {
    password: newPassword,
  })
  if (updateError) {
    return { error: 'Não foi possível alterar a senha. Tente novamente.' }
  }

  await supabase.auth.admin.signOut(targetUserId, 'global')

  await logAdminAction({
    adminUserId: actingAdmin.id,
    action: 'admin_set_user_password',
    resourceType: 'auth_user',
    resourceId: targetUserId,
    details: {
      target_email: targetAuth.user.email ?? null,
    },
  })

  revalidatePath('/admin/contas')
  revalidatePath('/admin/users')
  return { success: true }
}
