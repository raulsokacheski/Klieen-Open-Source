'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import {
  BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS,
  KLIEEN_OFFICIAL_TEMPLATE_SEED_ROWS,
} from '@/lib/notifications/booking-template-defaults'

export type BookingTemplateRow = {
  id: string
  event: string
  audience: string
  body_template: string
}

/**
 * Escopo do editor global no admin:
 * - `klieen_official`: envio pela instância oficial KLIEEN (WhatsApp próprio inativo)
 * - `business_default`: padrão quando o negócio conecta o WhatsApp próprio (antes de personalizar)
 */
export type AdminTemplateScope = 'klieen_official' | 'business_default'

const SCOPE_TABLE: Record<
  AdminTemplateScope,
  'global_booking_notification_templates' | 'business_default_booking_notification_templates'
> = {
  klieen_official: 'global_booking_notification_templates',
  business_default: 'business_default_booking_notification_templates',
}

const SCOPE_SEEDS: Record<AdminTemplateScope, typeof KLIEEN_OFFICIAL_TEMPLATE_SEED_ROWS> = {
  klieen_official: KLIEEN_OFFICIAL_TEMPLATE_SEED_ROWS,
  business_default: BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS,
}

const SCOPE_AUDIT_ACTION: Record<AdminTemplateScope, string> = {
  klieen_official: 'update_klieen_official_templates',
  business_default: 'update_business_default_templates',
}

function normalizeScope(scope: unknown): AdminTemplateScope {
  return scope === 'business_default' ? 'business_default' : 'klieen_official'
}

/** Garante que todos os eventos/audiências existam na tabela do escopo (upsert idempotente). */
async function ensureDefaultBookingTemplateRows(scope: AdminTemplateScope): Promise<void> {
  const supabase = createAdminClient()
  await supabase
    .from(SCOPE_TABLE[scope])
    .upsert(SCOPE_SEEDS[scope], { onConflict: 'event,audience', ignoreDuplicates: true })
}

function audienceSortKey(a: string): number {
  if (a === 'patient') return 0
  if (a === 'professional') return 1
  if (a === 'professional_on_patient_failure') return 2
  return 9
}

/**
 * Lista templates globais de um escopo (KLIEEN oficial ou padrão do cliente). Só admin full_access.
 */
export async function getBookingNotificationTemplatesForAdmin(
  scopeInput: AdminTemplateScope = 'klieen_official',
): Promise<{ rows: BookingTemplateRow[] } | { error: string }> {
  try {
    await requireAdmin('full_access')
  } catch {
    return { error: 'Você não tem permissão para acessar esta página.' }
  }

  const scope = normalizeScope(scopeInput)
  const supabase = createAdminClient()
  await ensureDefaultBookingTemplateRows(scope)
  const { data, error } = await supabase
    .from(SCOPE_TABLE[scope])
    .select('id, event, audience, body_template')
    .order('event')

  if (error) return { error: 'Não foi possível carregar os templates.' }

  const rows = (data ?? []) as BookingTemplateRow[]
  rows.sort((a, b) => {
    const ev = String(a.event).localeCompare(String(b.event))
    if (ev !== 0) return ev
    return audienceSortKey(a.audience) - audienceSortKey(b.audience)
  })

  return { rows }
}

/**
 * Persiste atualizações em massa (`body_<uuid>`) de um escopo. Só admin full_access.
 * O escopo é lido do campo oculto `scope` do formulário.
 */
export async function saveBookingNotificationTemplatesAction(
  _prev: { error?: string; success?: true } | undefined,
  formData: FormData,
): Promise<{ error?: string; success?: true }> {
  let adminId: string
  try {
    const { admin } = await requireAdmin('full_access')
    adminId = admin.id
  } catch {
    return { error: 'Sem permissão.' }
  }

  const scope = normalizeScope(formData.get('scope'))
  const table = SCOPE_TABLE[scope]
  const supabase = createAdminClient()
  const updates: { id: string; body_template: string }[] = []
  formData.forEach((value, key) => {
    if (key.startsWith('body_')) {
      updates.push({ id: key.slice('body_'.length), body_template: String(value) })
    }
  })

  if (updates.length === 0) {
    return { error: 'Nenhum campo para salvar.' }
  }

  for (const u of updates) {
    if (u.body_template.trim().length === 0) {
      return { error: 'Todos os templates devem ter texto.' }
    }
    if (u.body_template.length > 6000) {
      return { error: 'Um dos textos excede o tamanho máximo permitido.' }
    }

    const { error } = await supabase
      .from(table)
      .update({ body_template: u.body_template })
      .eq('id', u.id)

    if (error) return { error: 'Erro ao salvar. Tente novamente.' }
  }

  await logAdminAction({
    adminUserId: adminId,
    action: SCOPE_AUDIT_ACTION[scope],
    resourceType: table,
    details: { updated_count: updates.length, scope },
  })

  revalidatePath('/admin/integracao/whatsapp/textos')
  return { success: true }
}

/**
 * Persiste atualização de um único template de um escopo. Só admin full_access.
 */
export async function saveBookingNotificationTemplateByIdAction(input: {
  id: string
  bodyTemplate: string
  scope?: AdminTemplateScope
}): Promise<{ error?: string; success?: true }> {
  let adminId: string
  try {
    const { admin } = await requireAdmin('full_access')
    adminId = admin.id
  } catch {
    return { error: 'Sem permissão.' }
  }

  const scope = normalizeScope(input.scope)
  const table = SCOPE_TABLE[scope]
  const id = String(input.id ?? '').trim()
  const bodyTemplate = String(input.bodyTemplate ?? '')

  if (!id) return { error: 'Template inválido.' }
  if (bodyTemplate.trim().length === 0) {
    return { error: 'O template deve ter texto.' }
  }
  if (bodyTemplate.length > 6000) {
    return { error: 'O texto excede o tamanho máximo permitido.' }
  }

  const supabase = createAdminClient()
  const { error } = await supabase
    .from(table)
    .update({ body_template: bodyTemplate })
    .eq('id', id)

  if (error) {
    return { error: 'Erro ao salvar. Tente novamente.' }
  }

  await logAdminAction({
    adminUserId: adminId,
    action: `${SCOPE_AUDIT_ACTION[scope]}_single`,
    resourceType: table,
    details: { template_id: id, updated_count: 1, scope },
  })

  revalidatePath('/admin/integracao/whatsapp/textos')
  return { success: true }
}
