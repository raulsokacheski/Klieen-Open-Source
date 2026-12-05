import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  parseBusinessAccountStatus,
} from '@/lib/business/account-status'
import { isVerificationDocumentExpired } from '@/lib/business/verification-document-retention'

const STORAGE_BUCKET = 'support-attachments'

export type VerificationDocumentPurgeResult = {
  scanned: number
  deleted: number
  storage_errors: number
  db_errors: number
}

type VerificationDocumentRow = {
  id: string
  storage_path: string
  created_at: string
  business_id: string
}

type BusinessRow = {
  id: string
  account_status: unknown
  verification_status_changed_at: string | null
}

export async function runPurgeVerificationDocumentsCron(
  now: Date = new Date(),
): Promise<VerificationDocumentPurgeResult> {
  const admin = createAdminClient()

  const { data: documents, error: docsError } = await admin
    .from('business_verification_documents')
    .select('id, storage_path, created_at, business_id')

  if (docsError) {
    console.error('[purge-verification-documents] list failed:', docsError.message)
    throw new Error('Não foi possível listar documentos de verificação.')
  }

  const rows = (documents ?? []) as VerificationDocumentRow[]
  if (rows.length === 0) {
    return { scanned: 0, deleted: 0, storage_errors: 0, db_errors: 0 }
  }

  const businessIds = [...new Set(rows.map((row) => row.business_id))]
  const { data: businesses, error: bizError } = await admin
    .from('businesses')
    .select('id, account_status, verification_status_changed_at')
    .in('id', businessIds)

  if (bizError) {
    console.error('[purge-verification-documents] businesses failed:', bizError.message)
    throw new Error('Não foi possível carregar status dos negócios.')
  }

  const businessById = new Map<string, BusinessRow>(
    ((businesses ?? []) as BusinessRow[]).map((business) => [business.id, business]),
  )

  const expired = rows.filter((doc) => {
    const business = businessById.get(doc.business_id)
    if (!business) return false

    const accountStatus = parseBusinessAccountStatus(business.account_status)
    return isVerificationDocumentExpired(
      {
        accountStatus,
        documentCreatedAt: doc.created_at,
        verificationStatusChangedAt: business.verification_status_changed_at,
      },
      now,
    )
  })

  if (expired.length === 0) {
    return { scanned: rows.length, deleted: 0, storage_errors: 0, db_errors: 0 }
  }

  let deleted = 0
  let storageErrors = 0
  let dbErrors = 0

  for (const doc of expired) {
    const { error: storageError } = await admin.storage
      .from(STORAGE_BUCKET)
      .remove([doc.storage_path])

    if (storageError) {
      console.error(
        '[purge-verification-documents] storage remove failed:',
        doc.id,
        storageError.message,
      )
      storageErrors += 1
      continue
    }

    const { error: dbError } = await admin
      .from('business_verification_documents')
      .delete()
      .eq('id', doc.id)

    if (dbError) {
      console.error('[purge-verification-documents] db delete failed:', doc.id, dbError.message)
      dbErrors += 1
      continue
    }

    deleted += 1
  }

  return {
    scanned: rows.length,
    deleted,
    storage_errors: storageErrors,
    db_errors: dbErrors,
  }
}
