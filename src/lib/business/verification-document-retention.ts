import type { BusinessAccountStatus } from '@/lib/business/account-status'

/** Prazos de retenção após o marco relevante (aprovação, envio ou suspensão). */
export const VERIFICATION_DOCUMENT_RETENTION_DAYS: Record<BusinessAccountStatus, number> = {
  active: 7,
  pending_verification: 30,
  suspended: 90,
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY)
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value)
}

/**
 * Calcula quando um documento de verificação deve ser eliminado.
 *
 * - active: 7 dias após aprovação (`verification_status_changed_at`)
 * - pending_verification: 30 dias após o envio (`created_at` do documento)
 * - suspended: 90 dias após a suspensão (`verification_status_changed_at`)
 */
export function getVerificationDocumentExpiresAt(params: {
  accountStatus: BusinessAccountStatus
  documentCreatedAt: string | Date
  verificationStatusChangedAt: string | null
}): Date {
  const createdAt = toDate(params.documentCreatedAt)
  const statusChangedAt = params.verificationStatusChangedAt
    ? toDate(params.verificationStatusChangedAt)
    : null

  switch (params.accountStatus) {
    case 'active':
      return addDays(
        statusChangedAt ?? createdAt,
        VERIFICATION_DOCUMENT_RETENTION_DAYS.active,
      )
    case 'pending_verification':
      return addDays(createdAt, VERIFICATION_DOCUMENT_RETENTION_DAYS.pending_verification)
    case 'suspended':
      return addDays(
        statusChangedAt ?? createdAt,
        VERIFICATION_DOCUMENT_RETENTION_DAYS.suspended,
      )
  }
}

export function isVerificationDocumentExpired(
  params: {
    accountStatus: BusinessAccountStatus
    documentCreatedAt: string | Date
    verificationStatusChangedAt: string | null
  },
  now: Date = new Date(),
): boolean {
  return now.getTime() >= getVerificationDocumentExpiresAt(params).getTime()
}

export function verificationRetentionSummary(status: BusinessAccountStatus): string {
  const days = VERIFICATION_DOCUMENT_RETENTION_DAYS[status]
  switch (status) {
    case 'active':
      return `${days} dias após a aprovação`
    case 'pending_verification':
      return `${days} dias após o envio`
    case 'suspended':
      return `${days} dias após a suspensão`
  }
}
