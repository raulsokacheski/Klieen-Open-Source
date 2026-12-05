export const BUSINESS_ACCOUNT_STATUSES = ['active', 'pending_verification', 'suspended'] as const

export type BusinessAccountStatus = (typeof BUSINESS_ACCOUNT_STATUSES)[number]

export function parseBusinessAccountStatus(raw: unknown): BusinessAccountStatus {
  const v = String(raw ?? '').trim()
  if (BUSINESS_ACCOUNT_STATUSES.includes(v as BusinessAccountStatus)) {
    return v as BusinessAccountStatus
  }
  return 'active'
}

export function isBusinessPubliclyAvailable(status: unknown): boolean {
  return parseBusinessAccountStatus(status) === 'active'
}

export function isBusinessDashboardRestricted(status: unknown): boolean {
  const s = parseBusinessAccountStatus(status)
  return s === 'pending_verification' || s === 'suspended'
}

export function businessAccountStatusLabel(status: unknown): string {
  switch (parseBusinessAccountStatus(status)) {
    case 'pending_verification':
      return 'Verificação pendente'
    case 'suspended':
      return 'Suspensa'
    default:
      return 'Ativa'
  }
}
