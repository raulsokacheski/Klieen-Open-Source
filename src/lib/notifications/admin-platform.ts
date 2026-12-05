import { createAdminClient } from '@/lib/db-client/admin'

export type AdminPlatformEventType = 'user_signup' | 'business_created' | 'tax_id_ownership_review'

type NotifyParams = {
  type: AdminPlatformEventType
  entityId: string
  summary: string
  payload?: Record<string, string>
}

/**
 * Registra evento de plataforma para auditoria interna (admin_platform_events).
 * A sinalização para admins ocorre no painel (/admin/cadastros, dashboard, badges).
 * Fire-and-forget: falhas não bloqueiam signup nem criação de negócio.
 */
export async function notifyAdminPlatformEvent(params: NotifyParams): Promise<void> {
  try {
    const supabase = createAdminClient()

    await supabase.from('admin_platform_events').insert({
      event_type: params.type,
      entity_id: params.entityId,
      summary: params.summary,
      payload: params.payload ?? {},
    })
  } catch {
    // Registro administrativo é best-effort.
  }
}
