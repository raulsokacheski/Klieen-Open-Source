export function getClientIp(req: { headers: { get(name: string): string | null } }): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim()
  if (cf) return cf.slice(0, 45)

  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded) return forwarded.slice(0, 45)

  const real = req.headers.get('x-real-ip')?.trim()
  if (real) return real.slice(0, 45)

  return 'unknown'
}
