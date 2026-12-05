'use server'

import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/db-client/admin'
import { deliverStaffPushMessages } from '@/lib/push/fcm'

const TITLE_MAX = 100
const BODY_MAX = 300
const MAX_RECIPIENTS = 500
const HISTORY_LIMIT = 50
const EMAILS_STORED_MAX = 100

export type AdminPushAppVariantFilter = 'prod' | 'dev' | 'local' | 'all'

export type AdminPushRecipient = {
  userId: string
  email: string | null
  deviceCount: number
  platforms: string[]
  appVariants: string[]
  lastSeenAt: string | null
}

export type AdminPushBroadcastHistoryItem = {
  id: string
  createdAt: string
  sentByEmail: string | null
  title: string
  body: string
  route: string
  mode: 'selected' | 'all_with_devices'
  appVariant: string
  targetedUsers: number
  delivered: number
  recipientEmails: string[]
}

function mapVariantFilter(
  filter: AdminPushAppVariantFilter,
): Array<'local' | 'internal' | 'dev' | 'prod'> | undefined {
  if (filter === 'all') return undefined
  if (filter === 'prod') return ['prod']
  if (filter === 'dev') return ['dev']
  return ['local']
}

function sanitizeRoute(route: string | undefined): string | { error: string } {
  const raw = (route ?? '').trim()
  if (!raw) return '/p/dashboard'
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('://')) {
    return { error: 'Rota inválida. Use um caminho interno (ex.: /p/dashboard).' }
  }
  if (raw.length > 200) return { error: 'Rota muito longa.' }
  return raw
}

async function resolveEmailsForUserIds(
  admin: ReturnType<typeof createAdminClient>,
  userIds: string[],
): Promise<string[]> {
  const emails: string[] = []
  const slice = userIds.slice(0, EMAILS_STORED_MAX)
  await Promise.all(
    slice.map(async (userId) => {
      const { data, error } = await admin.auth.admin.getUserById(userId)
      const email = data?.user?.email?.trim()
      if (!error && email) emails.push(email)
    }),
  )
  return emails.sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

export async function listAdminPushRecipients(input?: {
  appVariant?: AdminPushAppVariantFilter
}): Promise<{ error: string } | { recipients: AdminPushRecipient[] }> {
  try {
    await requireAdmin('full_access')
  } catch {
    return { error: 'Sem permissão.' }
  }

  const filter = input?.appVariant ?? 'prod'
  const variants = mapVariantFilter(filter)
  const admin = createAdminClient()

  let q = admin
    .from('user_push_devices')
    .select('user_id, platform, app_variant, last_seen_at')
    .order('last_seen_at', { ascending: false })
    .limit(2000)

  if (variants?.length) q = q.in('app_variant', variants)

  const { data: rows, error } = await q
  if (error) {
    console.error('[admin-push] list devices', error.message)
    return { error: 'Não foi possível listar dispositivos.' }
  }

  const byUser = new Map<
    string,
    {
      deviceCount: number
      platforms: Set<string>
      appVariants: Set<string>
      lastSeenAt: string | null
    }
  >()

  for (const row of rows ?? []) {
    const userId = row.user_id as string
    if (!userId) continue
    const cur = byUser.get(userId) ?? {
      deviceCount: 0,
      platforms: new Set<string>(),
      appVariants: new Set<string>(),
      lastSeenAt: null,
    }
    cur.deviceCount += 1
    if (row.platform) cur.platforms.add(String(row.platform))
    if (row.app_variant) cur.appVariants.add(String(row.app_variant))
    const seen = row.last_seen_at as string | null
    if (seen && (!cur.lastSeenAt || seen > cur.lastSeenAt)) cur.lastSeenAt = seen
    byUser.set(userId, cur)
  }

  const userIds = [...byUser.keys()].slice(0, MAX_RECIPIENTS)
  const emailByUser = new Map<string, string | null>()

  await Promise.all(
    userIds.map(async (userId) => {
      const { data, error: userErr } = await admin.auth.admin.getUserById(userId)
      if (userErr || !data.user) {
        emailByUser.set(userId, null)
        return
      }
      emailByUser.set(userId, data.user.email ?? null)
    }),
  )

  const recipients: AdminPushRecipient[] = userIds.map((userId) => {
    const cur = byUser.get(userId)!
    return {
      userId,
      email: emailByUser.get(userId) ?? null,
      deviceCount: cur.deviceCount,
      platforms: [...cur.platforms].sort(),
      appVariants: [...cur.appVariants].sort(),
      lastSeenAt: cur.lastSeenAt,
    }
  })

  recipients.sort((a, b) => {
    const ae = (a.email ?? '').toLowerCase()
    const be = (b.email ?? '').toLowerCase()
    if (ae && be) return ae.localeCompare(be, 'pt-BR')
    if (ae) return -1
    if (be) return 1
    return a.userId.localeCompare(b.userId)
  })

  return { recipients }
}

export async function listAdminPushBroadcastHistory(): Promise<
  { error: string } | { items: AdminPushBroadcastHistoryItem[] }
> {
  try {
    await requireAdmin('full_access')
  } catch {
    return { error: 'Sem permissão.' }
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('admin_push_broadcasts')
    .select(
      'id, created_at, sent_by_email, title, body, route, mode, app_variant, targeted_users, delivered, recipient_emails',
    )
    .order('created_at', { ascending: false })
    .limit(HISTORY_LIMIT)

  if (error) {
    console.error('[admin-push] list history', error.message)
    return { error: 'Não foi possível carregar o histórico.' }
  }

  const items: AdminPushBroadcastHistoryItem[] = (data ?? []).map((row) => ({
    id: row.id as string,
    createdAt: row.created_at as string,
    sentByEmail: (row.sent_by_email as string | null) ?? null,
    title: row.title as string,
    body: row.body as string,
    route: row.route as string,
    mode: row.mode as 'selected' | 'all_with_devices',
    appVariant: row.app_variant as string,
    targetedUsers: Number(row.targeted_users ?? 0),
    delivered: Number(row.delivered ?? 0),
    recipientEmails: Array.isArray(row.recipient_emails)
      ? (row.recipient_emails as string[])
      : [],
  }))

  return { items }
}

export async function adminSendPushNotification(input: {
  title: string
  body: string
  route?: string
  mode: 'selected' | 'all_with_devices'
  userIds?: string[]
  appVariant?: AdminPushAppVariantFilter
  confirmBroadcast: boolean
}): Promise<
  | { error: string }
  | {
      success: true
      delivered: number
      targetedUsers: number
      deviceFilter: string
      historyItem: AdminPushBroadcastHistoryItem | null
    }
> {
  let authUserId: string
  let adminRowId: string
  try {
    const auth = await requireAdmin('full_access')
    authUserId = auth.userId
    adminRowId = auth.admin.id
  } catch {
    return { error: 'Sem permissão.' }
  }

  const title = (input.title ?? '').trim()
  const body = (input.body ?? '').trim()
  if (!title || title.length > TITLE_MAX) {
    return { error: `Título obrigatório (máx. ${TITLE_MAX} caracteres).` }
  }
  if (!body || body.length > BODY_MAX) {
    return { error: `Mensagem obrigatória (máx. ${BODY_MAX} caracteres).` }
  }

  const routeResult = sanitizeRoute(input.route)
  if (typeof routeResult === 'object') return routeResult
  const route = routeResult

  const filter = input.appVariant ?? 'prod'
  const variants = mapVariantFilter(filter)
  const admin = createAdminClient()

  let targetUserIds: string[] = []

  if (input.mode === 'all_with_devices') {
    if (!input.confirmBroadcast) {
      return { error: 'Confirme o envio em massa antes de continuar.' }
    }
    let q = admin.from('user_push_devices').select('user_id').limit(2000)
    if (variants?.length) q = q.in('app_variant', variants)
    const { data, error } = await q
    if (error) {
      console.error('[admin-push] load all recipients', error.message)
      return { error: 'Não foi possível carregar destinatários.' }
    }
    targetUserIds = [...new Set((data ?? []).map((r) => r.user_id as string).filter(Boolean))]
  } else {
    const raw = Array.isArray(input.userIds) ? input.userIds : []
    targetUserIds = [
      ...new Set(
        raw.filter((id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id.trim())),
      ),
    ]
    if (targetUserIds.length === 0) {
      return { error: 'Selecione ao menos um destinatário.' }
    }
  }

  if (targetUserIds.length > MAX_RECIPIENTS) {
    return { error: `Limite de ${MAX_RECIPIENTS} destinatários por envio.` }
  }
  if (targetUserIds.length === 0) {
    return { error: 'Nenhum destinatário com dispositivo registrado neste filtro.' }
  }

  const [{ data: senderAuth }, recipientEmails] = await Promise.all([
    admin.auth.admin.getUserById(authUserId),
    resolveEmailsForUserIds(admin, targetUserIds),
  ])
  const sentByEmail = senderAuth?.user?.email?.trim() || null

  const { delivered } = await deliverStaffPushMessages({
    messages: targetUserIds.map((userId) => ({ userId, title, body })),
    data: {
      route,
      event: 'admin_broadcast',
    },
    appVariants: variants,
  })

  const { data: historyRow, error: historyErr } = await admin
    .from('admin_push_broadcasts')
    .insert({
      sent_by_admin_id: adminRowId,
      sent_by_user_id: authUserId,
      sent_by_email: sentByEmail,
      title,
      body,
      route,
      mode: input.mode,
      app_variant: filter,
      targeted_users: targetUserIds.length,
      delivered,
      recipient_emails: recipientEmails,
    })
    .select(
      'id, created_at, sent_by_email, title, body, route, mode, app_variant, targeted_users, delivered, recipient_emails',
    )
    .single()

  if (historyErr) {
    console.error('[admin-push] history insert', historyErr.message)
  }

  await logAdminAction({
    adminUserId: adminRowId,
    action: 'send_push_broadcast',
    resourceType: 'admin_push_broadcasts',
    resourceId: historyRow?.id ?? undefined,
    details: {
      mode: input.mode,
      appVariant: filter,
      targetedUsers: targetUserIds.length,
      delivered,
      title,
      route,
      bodyPreview: body.slice(0, 120),
    },
  })

  const historyItem: AdminPushBroadcastHistoryItem | null = historyRow
    ? {
        id: historyRow.id as string,
        createdAt: historyRow.created_at as string,
        sentByEmail: (historyRow.sent_by_email as string | null) ?? null,
        title: historyRow.title as string,
        body: historyRow.body as string,
        route: historyRow.route as string,
        mode: historyRow.mode as 'selected' | 'all_with_devices',
        appVariant: historyRow.app_variant as string,
        targetedUsers: Number(historyRow.targeted_users ?? 0),
        delivered: Number(historyRow.delivered ?? 0),
        recipientEmails: Array.isArray(historyRow.recipient_emails)
          ? (historyRow.recipient_emails as string[])
          : [],
      }
    : null

  return {
    success: true,
    delivered,
    targetedUsers: targetUserIds.length,
    deviceFilter: filter,
    historyItem,
  }
}
