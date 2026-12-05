/** Controle de sessão web (sem Supabase Pro): inatividade + tempo máximo fixos. */

export const SESSION_STARTED_COOKIE = 'klieen_session_started'
export const LAST_ACTIVITY_COOKIE = 'klieen_last_activity'

/** Renova cookies de sessão no middleware no máximo a cada N segundos. */
export const SESSION_TOUCH_INTERVAL_SECONDS = 5 * 60

/** Sem abrir o sistema por este período → desloga. */
export const SESSION_INACTIVITY_SECONDS = 24 * 60 * 60
/** Teto absoluto desde o início da sessão (mesmo usando todo dia). */
export const SESSION_MAX_LIFETIME_SECONDS = 7 * 24 * 60 * 60

const SESSION_COOKIE_MAX_AGE = SESSION_MAX_LIFETIME_SECONDS

export type SessionLifetimeState = {
  startedAtMs: number
  lastActivityMs: number
}

type CookieReader = {
  get(name: string): { value: string } | undefined
}

type CookieWriter = CookieReader & {
  set: (
    name: string,
    value: string,
    options: {
      httpOnly?: boolean
      secure?: boolean
      sameSite?: 'lax' | 'strict' | 'none'
      path?: string
      maxAge?: number
    },
  ) => void
  delete?: (name: string) => void
}

function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_COOKIE_MAX_AGE,
  }
}

function parseIsoMs(value: string | undefined): number | null {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? null : ms
}

export function readSessionLifetime(store: CookieReader): SessionLifetimeState | null {
  const startedAtMs = parseIsoMs(store.get(SESSION_STARTED_COOKIE)?.value)
  const lastActivityMs = parseIsoMs(store.get(LAST_ACTIVITY_COOKIE)?.value)
  if (startedAtMs == null || lastActivityMs == null) return null
  return { startedAtMs, lastActivityMs }
}

export function isSessionLifetimeExpired(
  state: SessionLifetimeState,
  nowMs = Date.now(),
): boolean {
  if (nowMs - state.lastActivityMs > SESSION_INACTIVITY_SECONDS * 1000) return true
  if (nowMs - state.startedAtMs > SESSION_MAX_LIFETIME_SECONDS * 1000) return true
  return false
}

export function shouldTouchSessionLifetime(
  state: SessionLifetimeState,
  nowMs = Date.now(),
): boolean {
  return nowMs - state.lastActivityMs >= SESSION_TOUCH_INTERVAL_SECONDS * 1000
}

export function writeSessionLifetimeBegin(store: CookieWriter): void {
  const now = new Date().toISOString()
  const options = sessionCookieOptions()
  store.set(SESSION_STARTED_COOKIE, now, options)
  store.set(LAST_ACTIVITY_COOKIE, now, options)
}

/** Renova última atividade; preserva início da sessão (ou inicia se ausente). */
export function writeSessionLifetimeTouch(store: CookieWriter): void {
  const now = new Date().toISOString()
  const options = sessionCookieOptions()
  const existingStarted = store.get(SESSION_STARTED_COOKIE)?.value
  const started =
    existingStarted && parseIsoMs(existingStarted) ? existingStarted : now
  store.set(SESSION_STARTED_COOKIE, started, options)
  store.set(LAST_ACTIVITY_COOKIE, now, options)
}

export function clearSessionLifetime(store: CookieWriter): void {
  store.delete?.(SESSION_STARTED_COOKIE)
  store.delete?.(LAST_ACTIVITY_COOKIE)
}

export async function beginSessionLifetimeCookies(): Promise<void> {
  const { cookies } = await import('next/headers')
  writeSessionLifetimeBegin(await cookies())
}

export async function clearSessionLifetimeCookies(): Promise<void> {
  const { cookies } = await import('next/headers')
  clearSessionLifetime(await cookies())
}

export const SESSION_EXPIRED_MESSAGE =
  'Sua sessão expirou por inatividade ou tempo máximo. Entre novamente.'
