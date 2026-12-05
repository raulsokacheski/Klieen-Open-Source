/**
 * Admin authentication helpers — server-only.
 * All checks use the service-role client (createAdminClient) so they bypass
 * RLS and cannot be tampered with by the calling user.
 */
import 'server-only'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'

export type AdminRole = 'full_access' | 'support_access'

export interface AdminUser {
  id: string
  user_id: string
  role: AdminRole
  is_active: boolean
}

/**
 * Returns the admin record for a given user_id, or null if the user is not
 * an active admin.  Uses the service-role client so RLS cannot interfere.
 */
export async function getAdminUser(userId: string): Promise<AdminUser | null> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('admin_users')
    .select('id, user_id, role, is_active')
    .eq('user_id', userId)
    .eq('is_active', true)
    .single()

  if (error || !data) return null
  return data as AdminUser
}

/**
 * Resolves the current Supabase session and returns the admin record.
 * Throws if the user is unauthenticated or not an admin.
 * Use this at the top of every admin Server Action.
 */
export async function requireAdmin(
  requiredRole?: 'full_access'
): Promise<{ userId: string; admin: AdminUser }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Not authenticated')

  const admin = await getAdminUser(user.id)
  if (!admin) throw new Error('Not authorized')

  if (requiredRole === 'full_access' && admin.role !== 'full_access') {
    throw new Error('Insufficient permissions')
  }

  return { userId: user.id, admin }
}

/**
 * Writes an entry to admin_audit_logs.  Fire-and-forget — never throws.
 */
export async function logAdminAction(params: {
  adminUserId: string
  action: string
  resourceType?: string
  resourceId?: string
  details?: Record<string, unknown>
}): Promise<void> {
  try {
    const supabase = createAdminClient()
    await supabase.from('admin_audit_logs').insert({
      admin_user_id: params.adminUserId,
      action: params.action,
      resource_type: params.resourceType ?? null,
      resource_id: params.resourceId ?? null,
      details: params.details ?? null,
    })
  } catch (e) {
    // Audit log failures must never break the main operation
    console.error('[logAdminAction] Failed to write audit log:', e)
  }
}

export const isFullAccess = (admin: AdminUser) => admin.role === 'full_access'
export const canAccessSupport = (_admin: AdminUser) => true // both roles

/** Link "Painel de Admin" no menu da conta — papel `full_access` (super admin). */
export function shouldShowAdminPanelNavLink(admin: AdminUser | null): boolean {
  return admin?.role === 'full_access'
}
