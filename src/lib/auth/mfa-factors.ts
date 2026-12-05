/** Fatores TOTP retornados pelo Supabase (união de `totp` + `all`). */
export type TotpFactorRef = {
  id: string
  status: string
  friendly_name?: string | null
}

export function isVerifiedTotpFactor(factor: TotpFactorRef): boolean {
  return factor.status === 'verified'
}

export function collectTotpFactors(data: {
  all?: TotpFactorRef[] | null
  totp?: TotpFactorRef[] | null
} | null | undefined): TotpFactorRef[] {
  if (!data) return []
  const merged = [
    ...(data.totp ?? []),
    ...(data.all ?? []).filter((f) => (f as { factor_type?: string }).factor_type === 'totp'),
  ]
  const byId = new Map<string, TotpFactorRef>()
  for (const f of merged) byId.set(f.id, f)
  return [...byId.values()]
}
