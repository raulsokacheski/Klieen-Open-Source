const MFA_SKIP_COOKIE = 'klieen_mfa_skip'
/** Evita round-trip MFA no middleware entre navegações rápidas no dashboard. */
const MFA_SKIP_MAX_AGE_SEC = 900

export function readMfaSkipFresh(request: { cookies: { get: (name: string) => { value: string } | undefined } }, userId: string): boolean {
  const raw = request.cookies.get(MFA_SKIP_COOKIE)?.value
  if (!raw) return false
  const sep = raw.indexOf(':')
  if (sep < 0) return false
  const uid = raw.slice(0, sep)
  const ts = Number(raw.slice(sep + 1))
  if (uid !== userId || !Number.isFinite(ts)) return false
  return Date.now() - ts < MFA_SKIP_MAX_AGE_SEC * 1000
}

export function setMfaSkipCookie(response: { cookies: { set: (name: string, value: string, options?: object) => void } }, userId: string): void {
  response.cookies.set(MFA_SKIP_COOKIE, `${userId}:${Date.now()}`, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: MFA_SKIP_MAX_AGE_SEC,
    path: '/',
  })
}

export function clearMfaSkipCookie(response: { cookies: { delete: (name: string) => void } }): void {
  response.cookies.delete(MFA_SKIP_COOKIE)
}
