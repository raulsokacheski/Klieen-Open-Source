import { isBusinessPubliclyAvailable } from '@/lib/business/account-status'

type BusinessRow = { account_status?: unknown }

export function isPublicBusinessRowAvailable<T extends BusinessRow>(
  business: T | null | undefined,
): business is T {
  if (!business) return false
  return isBusinessPubliclyAvailable(business.account_status)
}

export const PUBLIC_BUSINESS_UNAVAILABLE_MESSAGE =
  'Este estabelecimento está temporariamente indisponível para agendamento.'
