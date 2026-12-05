'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { getUserBusiness } from '@/lib/actions/business'
import {
  parseBusinessAccountStatus,
  type BusinessAccountStatus,
  BUSINESS_ACCOUNT_STATUSES,
} from '@/lib/business/account-status'
import {
  parseAccountSuspensionReason,
  parseAccountSuspensionReasonFromForm,
} from '@/lib/business/account-suspension-reasons'
import {
  DOC_KIND_LABELS,
  type VerificationDocKind,
} from '@/lib/business/verification-doc-kinds'
import type {
  AdminAccountStatusState,
  AdminDeleteVerificationDocumentResult,
  AdminVerificationDocument,
  VerificationSubmitState,
} from '@/lib/business/business-verification-types'
import {
  SAFE_DOCUMENT_MAX_BYTES_DEFAULT,
  validateSafeDocumentUpload,
} from '@/lib/security/safe-document-upload'

function parseDocKind(raw: FormDataEntryValue | null): VerificationDocKind | null {
  const v = String(raw ?? '').trim()
  if (v in DOC_KIND_LABELS) return v as VerificationDocKind
  return null
}

function verificationConsentError(formData: FormData): string | null {
  const raw = String(formData.get('verification_data_consent') ?? '').trim().toLowerCase()
  if (raw === 'yes' || raw === 'on' || raw === 'true') return null
  return 'Autorize o tratamento dos documentos para concluir o envio.'
}

export async function getBusinessVerificationDocumentsForOwner() {
  const business = await getUserBusiness()
  if (!business) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_verification_documents')
    .select('id, doc_kind, file_name, created_at')
    .eq('business_id', business.id)
    .order('created_at', { ascending: false })

  return data ?? []
}

export async function submitBusinessVerificationDocuments(
  _prev: VerificationSubmitState,
  formData: FormData,
): Promise<VerificationSubmitState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const status = parseBusinessAccountStatus(
    (business as { account_status?: unknown }).account_status,
  )
  const suspensionReason = parseAccountSuspensionReason(
    (business as { account_suspension_reason?: string | null }).account_suspension_reason,
  )
  const canSubmitDocuments =
    status === 'pending_verification' ||
    (status === 'suspended' && suspensionReason === 'invalid_documents')

  if (!canSubmitDocuments) {
    return { error: 'Este negócio não está aguardando verificação de documentos.' }
  }

  const resubmitFromSuspension = status === 'suspended'

  const consentErr = verificationConsentError(formData)
  if (consentErr) return { error: consentErr }

  const docKind = parseDocKind(formData.get('doc_kind'))
  if (!docKind) return { error: 'Selecione o tipo de documento.' }

  const file = formData.get('document')
  if (!(file instanceof File)) {
    return { error: 'Selecione um arquivo para enviar.' }
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const validation = validateSafeDocumentUpload({
    fileName: file.name,
    declaredMime: file.type || 'application/octet-stream',
    buffer,
    maxBytes: SAFE_DOCUMENT_MAX_BYTES_DEFAULT,
  })
  if (!validation.ok) {
    console.warn('[submitBusinessVerificationDocuments] rejected upload:', validation.error)
    return { error: validation.error }
  }

  const { safeFileName, normalizedMime } = validation
  const storagePath = `${user.id}/verification/${business.id}/${Date.now()}_${safeFileName}`

  const admin = createAdminClient()
  const { error: uploadErr } = await admin.storage
    .from('support-attachments')
    .upload(storagePath, buffer, { contentType: normalizedMime, upsert: false })

  if (uploadErr) {
    console.error('[submitBusinessVerificationDocuments] upload failed:', uploadErr.message)
    return { error: 'Não foi possível enviar o arquivo. Tente novamente.' }
  }

  const { error: insertErr } = await supabase.from('business_verification_documents').insert({
    business_id: business.id,
    uploaded_by_user_id: user.id,
    doc_kind: docKind,
    file_name: safeFileName,
    storage_path: storagePath,
    mime_type: normalizedMime,
    file_size: file.size,
  })

  if (insertErr) {
    await admin.storage.from('support-attachments').remove([storagePath])
    return { error: 'Não foi possível registrar o documento. Tente novamente.' }
  }

  const businessUpdate: Record<string, unknown> = {
    verification_submitted_at: new Date().toISOString(),
  }
  if (resubmitFromSuspension) {
    businessUpdate.account_status = 'pending_verification'
    businessUpdate.account_suspension_reason = null
    businessUpdate.verification_status_changed_at = new Date().toISOString()
  }

  const { error: bizErr } = await supabase
    .from('businesses')
    .update(businessUpdate)
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (bizErr) {
    return { error: 'Documento enviado, mas não foi possível atualizar o status. Contate o suporte.' }
  }

  revalidatePath('/b/dashboard', 'layout')
  return { success: true, submittedAt: new Date().toISOString() }
}

export async function getAdminBusinessVerificationDocuments(
  businessId: string,
): Promise<AdminVerificationDocument[]> {
  const { userId } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('business_verification_documents')
    .select('id, doc_kind, file_name, storage_path, mime_type, file_size, created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })

  if (error || !data?.length) return []

  if (data.length > 0) {
    await logAdminAction({
      adminUserId: userId,
      action: 'view_business_verification_documents',
      resourceType: 'business',
      resourceId: businessId,
      details: { document_count: data.length },
    })
  }

  return Promise.all(
    data.map(async (row) => {
      const { data: signed } = await supabase.storage
        .from('support-attachments')
        .createSignedUrl(row.storage_path, 3600)
      return {
        id: row.id,
        doc_kind: row.doc_kind,
        file_name: row.file_name,
        mime_type: row.mime_type,
        file_size: row.file_size,
        created_at: row.created_at,
        signed_url: signed?.signedUrl ?? null,
      }
    }),
  )
}

export async function adminDeleteBusinessVerificationDocument(
  documentId: string,
  businessId: string,
): Promise<AdminDeleteVerificationDocumentResult> {
  const { userId } = await requireAdmin('full_access')
  const trimmedDocId = documentId.trim()
  const trimmedBusinessId = businessId.trim()

  if (!trimmedDocId || !trimmedBusinessId) {
    return { error: 'Documento inválido.' }
  }

  const supabase = createAdminClient()
  const { data: doc, error: fetchErr } = await supabase
    .from('business_verification_documents')
    .select('id, business_id, storage_path, file_name, doc_kind')
    .eq('id', trimmedDocId)
    .eq('business_id', trimmedBusinessId)
    .maybeSingle()

  if (fetchErr || !doc) {
    return { error: 'Documento não encontrado.' }
  }

  const { error: storageErr } = await supabase.storage
    .from('support-attachments')
    .remove([doc.storage_path])

  if (storageErr) {
    console.error('[adminDeleteBusinessVerificationDocument] storage failed:', storageErr.message)
    return { error: 'Não foi possível remover o arquivo do armazenamento.' }
  }

  const { error: dbErr } = await supabase
    .from('business_verification_documents')
    .delete()
    .eq('id', trimmedDocId)
    .eq('business_id', trimmedBusinessId)

  if (dbErr) {
    return { error: 'Não foi possível excluir o registro do documento.' }
  }

  await logAdminAction({
    adminUserId: userId,
    action: 'delete_business_verification_document',
    resourceType: 'business',
    resourceId: trimmedBusinessId,
    details: {
      document_id: trimmedDocId,
      file_name: doc.file_name,
      doc_kind: doc.doc_kind,
    },
  })

  revalidatePath('/admin/contas')
  revalidatePath('/admin/businesses')
  revalidatePath('/b/dashboard', 'layout')
  return { success: true }
}

export async function adminSetBusinessAccountStatus(
  _prev: AdminAccountStatusState,
  formData: FormData,
): Promise<AdminAccountStatusState> {
  const { userId } = await requireAdmin('full_access')
  const businessId = String(formData.get('business_id') ?? '').trim()
  const statusRaw = String(formData.get('account_status') ?? '').trim()
  const note = String(formData.get('verification_note') ?? '').trim()

  if (!businessId) return { error: 'Negócio inválido.' }
  if (!BUSINESS_ACCOUNT_STATUSES.includes(statusRaw as BusinessAccountStatus)) {
    return { error: 'Status inválido.' }
  }

  const status = statusRaw as BusinessAccountStatus
  const supabase = createAdminClient()
  const suspensionReason = parseAccountSuspensionReasonFromForm(formData.get('account_suspension_reason'))

  if (status === 'suspended' && !suspensionReason) {
    return { error: 'Selecione o motivo da suspensão.' }
  }

  const payload: Record<string, unknown> = {
    account_status: status,
    verification_status_changed_at: new Date().toISOString(),
    verification_note: note || null,
    account_suspension_reason: status === 'suspended' ? suspensionReason : null,
  }
  if (status === 'active') {
    payload.verification_submitted_at = null
  }

  const { error } = await supabase.from('businesses').update(payload).eq('id', businessId)
  if (error) return { error: 'Não foi possível atualizar o status do negócio.' }

  await logAdminAction({
    adminUserId: userId,
    action: 'set_business_account_status',
    resourceType: 'business',
    resourceId: businessId,
    details: {
      account_status: status,
      verification_note: note || null,
      account_suspension_reason: status === 'suspended' ? suspensionReason : null,
    },
  })

  revalidatePath('/admin/contas')
  revalidatePath('/admin/businesses')
  revalidatePath('/b/dashboard', 'layout')
  return { success: true }
}
