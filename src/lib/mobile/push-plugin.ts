export const PENDING_FCM_TOKEN_KEY = 'klieen_pending_fcm_token'

type PushNotificationsPlugin = {
  requestPermissions: () => Promise<{ receive: string }>
  register: () => Promise<void>
  createChannel?: (opts: {
    id: string
    name: string
    description?: string
    importance?: number
  }) => Promise<void>
  addListener: (
    event: string,
    cb: (payload: {
      value?: string
      error?: string
      notification?: { data?: Record<string, string> }
    }) => void,
  ) => Promise<{ remove: () => void }> | { remove: () => void }
}

type PreferencesPlugin = {
  get: (opts: { key: string }) => Promise<{ value: string | null }>
  set: (opts: { key: string; value: string }) => Promise<void>
  remove: (opts: { key: string }) => Promise<void>
}

function asPushPlugin(value: unknown): PushNotificationsPlugin | null {
  if (!value || typeof value !== 'object') return null
  const plugin = value as PushNotificationsPlugin
  if (typeof plugin.requestPermissions !== 'function') return null
  return plugin
}

export function resolvePushPlugin(): PushNotificationsPlugin | null {
  if (typeof window === 'undefined') return null
  const cap = window.Capacitor
  if (!cap) return null

  const fromPlugins = asPushPlugin(
    (cap.Plugins as { PushNotifications?: unknown } | undefined)?.PushNotifications,
  )
  if (fromPlugins) return fromPlugins

  if (typeof cap.registerPlugin === 'function') {
    try {
      const registered = asPushPlugin(cap.registerPlugin('PushNotifications'))
      if (registered) return registered
    } catch {
      /* bridge ainda carregando */
    }
  }

  return null
}

function resolvePreferencesPlugin(): PreferencesPlugin | null {
  if (typeof window === 'undefined') return null
  const cap = window.Capacitor
  if (!cap) return null

  const fromPlugins = (cap.Plugins as { Preferences?: PreferencesPlugin } | undefined)
    ?.Preferences
  if (typeof fromPlugins?.get === 'function') return fromPlugins

  if (typeof cap.registerPlugin === 'function') {
    try {
      const registered = cap.registerPlugin('Preferences') as PreferencesPlugin
      if (typeof registered?.get === 'function') return registered
    } catch {
      /* ignore */
    }
  }

  return null
}

function readPendingFcmTokenViaNative(): string | null {
  try {
    const raw = window.KlieenNative?.getPendingFcmToken?.()
    const token = typeof raw === 'string' ? raw.trim() : ''
    return token || null
  } catch {
    return null
  }
}

function clearPendingFcmTokenViaNative(): void {
  try {
    window.KlieenNative?.clearPendingFcmToken?.()
  } catch {
    /* ignore */
  }
}

export async function waitForPushPlugin(
  timeoutMs = 8000,
): Promise<PushNotificationsPlugin | null> {
  const started = Date.now()
  for (;;) {
    const plugin = resolvePushPlugin()
    if (plugin) return plugin
    if (Date.now() - started >= timeoutMs) return null
    await new Promise((r) => setTimeout(r, 50))
  }
}

export async function ensurePushNotificationChannel(
  push: PushNotificationsPlugin,
): Promise<void> {
  if (!push.createChannel) return
  try {
    await push.createChannel({
      id: 'klieen_bookings',
      name: 'Agendamentos',
      description: 'Solicitações e confirmações de agendamento',
      importance: 4,
    })
  } catch {
    /* canal já existe ou API indisponível */
  }
}

export async function requestPushPermissions(
  push: PushNotificationsPlugin,
): Promise<boolean> {
  const perm = await push.requestPermissions()
  return perm.receive === 'granted'
}

export function detectPushAppVariant(): 'local' | 'dev' | 'prod' {
  if (typeof window === 'undefined') return 'prod'
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return 'local'
  }
  if (host.startsWith('dev.') || host.includes('dev.klieen')) return 'dev'
  return 'prod'
}

export async function readPendingFcmToken(): Promise<string | null> {
  const prefs = resolvePreferencesPlugin()
  if (prefs) {
    try {
      const { value } = await prefs.get({ key: PENDING_FCM_TOKEN_KEY })
      const fromPrefs = value?.trim() || null
      if (fromPrefs) return fromPrefs
    } catch {
      /* fallthrough para bridge nativo */
    }
  }
  return readPendingFcmTokenViaNative()
}

export async function clearPendingFcmToken(): Promise<void> {
  const prefs = resolvePreferencesPlugin()
  if (prefs) {
    try {
      await prefs.remove({ key: PENDING_FCM_TOKEN_KEY })
    } catch {
      /* ignore */
    }
  }
  clearPendingFcmTokenViaNative()
}

export async function postPushTokenToServer(token: string): Promise<boolean> {
  try {
    const res = await fetch('/api/me/push/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        token,
        platform: 'android',
        appVariant: detectPushAppVariant(),
      }),
    })
    if (!res.ok) {
      console.error('[push] register failed', res.status)
      return false
    }
    await clearPendingFcmToken()
    return true
  } catch (e) {
    console.error('[push] register exception', e instanceof Error ? e.message : e)
    return false
  }
}

export type { PushNotificationsPlugin }
