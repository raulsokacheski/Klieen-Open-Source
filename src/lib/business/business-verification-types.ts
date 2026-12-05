export type VerificationSubmitState =
  | { error: string }
  | { success: true; submittedAt: string }
  | undefined

export type AdminAccountStatusState = { error: string } | { success: true } | undefined

export type AdminDeleteVerificationDocumentResult =
  | { error: string }
  | { success: true }

export type AdminVerificationDocument = {
  id: string
  doc_kind: string
  file_name: string
  mime_type: string | null
  file_size: number | null
  created_at: string
  signed_url: string | null
}
