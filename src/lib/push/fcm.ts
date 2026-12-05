import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

export type FcmResult = 'ok' | 'unregistered' | 'skip' | 'error'

type FcmCredentials = {
  project_id: string
  client_email: string
  private_key: string
}

function parseServiceAccount(): FcmCredentials | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (!raw) return null
  try {
    const credentials = JSON.parse(raw) as FcmCredentials
    if (!credentials.project_id || !credentials.client_email || !credentials.private_key) {
      return null
    }
    return credentials
  } catch {
    console.error('[push] FIREBASE_SERVICE_ACCOUNT_JSON inválido')
    return null
  }
}

async function getGoogleAccessToken(credentials: {
  client_email: string
  private_key: string
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const claim = Buffer.from(
    JSON.stringify({
      iss: credentials.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  ).toString('base64url')

  const crypto = await import('node:crypto')
  const sign = crypto.createSign('RSA-SHA256')
  sign.update(`${header}.${claim}`)
  sign.end()
  const privateKey = credentials.private_key.replace(/\\n/g, '\n')
  const signature = sign.sign(privateKey, 'base64url')
  const jwt = `${header}.${claim}.${signature}`

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  })

  if (!tokenRes.ok) {
    throw new Error(`Google token exchange failed: ${tokenRes.status}`)
  }
  const json = (await tokenRes.json()) as { access_token?: string }
  if (!json.access_token) throw new Error('Google token missing access_token')
  return json.access_token
}

export async function sendFcmNotification(input: {
  token: string
  title: string
  body: string
  data: Record<string, string>
}): Promise<FcmResult> {
  const credentials = parseServiceAccount()
  if (!credentials) return 'skip'

  try {
    const accessToken = await getGoogleAccessToken(credentials)
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${credentials.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: input.token,
            notification: { title: input.title, body: input.body },
            data: input.data,
            android: {
              priority: 'HIGH',
              notification: { channelId: 'klieen_bookings', sound: 'default' },
            },
          },
        }),
      },
    )

    if (res.ok) return 'ok'

    const text = await res.text()
    if (
      res.status === 404 ||
      text.includes('UNREGISTERED') ||
      text.includes('NOT_FOUND')
    ) {
      return 'unregistered'
    }
    console.error('[push] FCM error', res.status, text.slice(0, 400))
    return 'error'
  } catch (e) {
    console.error('[push] FCM exception', e instanceof Error ? e.message : e)
    return 'error'
  }
}

export type StaffPushMessage = {
  userId: string
  title: string
  body: string
}

/**
 * Envia push para dispositivos dos userIds — uma mensagem (title/body) por usuário.
 * Sem vazamento cruzado: cada user só recebe a cópia do seu mapa.
 */
export async function deliverStaffPushMessages(input: {
  messages: StaffPushMessage[]
  data: Record<string, string>
  /** Se informado, só envia para devices com esses app_variant. */
  appVariants?: Array<'local' | 'internal' | 'dev' | 'prod'>
}): Promise<{ delivered: number }> {
  if (input.messages.length === 0) return { delivered: 0 }
  if (!parseServiceAccount()) return { delivered: 0 }

  const byUser = new Map<string, StaffPushMessage>()
  for (const msg of input.messages) {
    if (!msg.userId || !msg.title.trim() || !msg.body.trim()) continue
    byUser.set(msg.userId, msg)
  }
  if (byUser.size === 0) return { delivered: 0 }

  const userIds = [...byUser.keys()]
  const admin = createAdminClient()
  let q = admin
    .from('user_push_devices')
    .select('id, fcm_token, user_id')
    .in('user_id', userIds)
  if (input.appVariants?.length) {
    q = q.in('app_variant', input.appVariants)
  }
  const { data: devices, error } = await q

  if (error || !devices?.length) return { delivered: 0 }

  let delivered = 0
  for (const device of devices) {
    const userId = device.user_id as string
    const msg = byUser.get(userId)
    if (!msg) continue

    const token = device.fcm_token as string
    const ok = await sendFcmNotification({
      token,
      title: msg.title,
      body: msg.body,
      data: input.data,
    })

    if (ok === 'unregistered') {
      await admin.from('user_push_devices').delete().eq('id', device.id)
    } else if (ok === 'ok') {
      delivered += 1
      await admin
        .from('user_push_devices')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('id', device.id)
    }
  }

  return { delivered }
}
