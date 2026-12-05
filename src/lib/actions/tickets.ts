'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin } from '@/lib/admin-auth'
import { getUserBusiness } from './business'
import {
  buildTaxIdOwnershipReviewMessage,
  TAX_ID_OWNERSHIP_REVIEW_CATEGORY,
  TAX_ID_OWNERSHIP_REVIEW_SUBJECT,
  type TicketCategory,
} from '@/lib/business/tax-id-ownership-review'

export type { TicketCategory } from '@/lib/business/tax-id-ownership-review'
import {
  digitsOnly,
  parseLegalPersonType,
  type LegalPersonType,
} from '@/lib/validation/br-tax-id'
import { taxIdOwnershipDeclarationError } from '@/lib/validation/tax-id-ownership-declaration'
import { notifyAdminPlatformEvent } from '@/lib/notifications/admin-platform'

// ─── Types ───────────────────────────────────────────────────────────────────

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent'
export type TicketSenderType = 'business' | 'client'

export type TicketFormState = { error: string } | { success: true; ticketId: string } | undefined
export type TaxIdOwnershipReviewState =
  | { error: string }
  | { success: true; ticketId: string; ticketNumber: number }
  | undefined
export type ActionState = { error: string } | { success: true } | undefined

export interface SupportTicket {
  id: string
  ticket_number: number
  sender_type: TicketSenderType
  sender_user_id: string | null
  business_id: string | null
  ticket_category: TicketCategory
  related_business_id: string | null
  subject: string
  status: TicketStatus
  priority: TicketPriority
  assigned_to: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
}

export interface TicketMessage {
  id: string
  ticket_id: string
  sender_user_id: string | null
  sender_role: 'user' | 'admin'
  message: string
  created_at: string
}

export interface TicketAttachment {
  id: string
  ticket_id: string
  message_id: string | null
  uploaded_by: string | null
  file_name: string
  storage_path: string
  mime_type: string | null
  file_size: number | null
  created_at: string
  signed_url?: string
}

// ─── User Actions ─────────────────────────────────────────────────────────────

/** Create a new support ticket (business or client).
 *  Caller decides sender_type; layout always passes 'business' for dashboard. */
export async function createTicket(
  _prev: TicketFormState,
  formData: FormData
): Promise<TicketFormState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const subject     = (formData.get('subject') as string)?.trim()
  const message     = (formData.get('message') as string)?.trim()
  const senderType  = (formData.get('sender_type') as TicketSenderType) ?? 'business'
  const priority    = (formData.get('priority') as TicketPriority) ?? 'normal'

  if (!subject || subject.length < 5 || subject.length > 120)
    return { error: 'Assunto deve ter entre 5 e 120 caracteres.' }
  if (!message || message.length < 10)
    return { error: 'Descrição deve ter pelo menos 10 caracteres.' }

  // For business tickets, attach the business_id
  let businessId: string | null = null
  if (senderType === 'business') {
    const biz = await getUserBusiness()
    businessId = biz?.id ?? null
  }

  // Insert ticket
  const { data: ticket, error: ticketErr } = await supabase
    .from('support_tickets')
    .insert({
      sender_type:    senderType,
      sender_user_id: user.id,
      business_id:    businessId,
      subject,
      priority,
    })
    .select('id')
    .single()

  if (ticketErr || !ticket) return { error: 'Erro ao criar chamado.' }

  // Insert first message
  const { error: msgErr } = await supabase
    .from('support_ticket_messages')
    .insert({
      ticket_id:      ticket.id,
      sender_user_id: user.id,
      sender_role:    'user',
      message,
    })

  if (msgErr) {
    // Best-effort rollback
    await supabase.from('support_tickets').delete().eq('id', ticket.id)
    return { error: 'Erro ao criar mensagem inicial.' }
  }

  revalidatePath('/p/dashboard/help')
  return { success: true, ticketId: ticket.id }
}

/** Solicita revisão de titularidade quando CPF/CNPJ já está em outra conta. */
export async function requestTaxIdOwnershipReview(
  _prev: TaxIdOwnershipReviewState,
  formData: FormData,
): Promise<TaxIdOwnershipReviewState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const legalPersonType = parseLegalPersonType(formData.get('legal_person_type') as string | null)
  const taxDigits = digitsOnly(String(formData.get('cnpj') ?? ''))
  const proposedBusinessName = String(formData.get('proposed_business_name') ?? '').trim()
  const userNotes = String(formData.get('user_notes') ?? '').trim()
  const reviewContextRaw = String(formData.get('review_context') ?? 'register').trim()
  const reviewContext = reviewContextRaw === 'legal_update' ? 'legal_update' : 'register'

  if (!legalPersonType) return { error: 'Tipo de pessoa inválido.' }
  if (legalPersonType === 'pf' && taxDigits.length !== 11) return { error: 'CPF inválido.' }
  if (legalPersonType === 'pj' && taxDigits.length !== 14) return { error: 'CNPJ inválido.' }

  const declarationErr = taxIdOwnershipDeclarationError(formData)
  if (declarationErr) return { error: declarationErr }

  if (userNotes.length > 2000) {
    return { error: 'Observações muito longas (máx. 2000 caracteres).' }
  }

  const admin = createAdminClient()
  const { data: existingBusiness, error: lookupErr } = await admin
    .from('businesses')
    .select('id, user_id, name')
    .eq('cnpj', taxDigits)
    .maybeSingle()

  if (lookupErr || !existingBusiness) {
    return { error: 'Este documento não está cadastrado. Tente concluir o cadastro normalmente.' }
  }

  if (existingBusiness.user_id === user.id) {
    return { error: 'Este documento já está vinculado à sua conta.' }
  }

  const { data: pendingTicket } = await admin
    .from('support_tickets')
    .select('id, ticket_number')
    .eq('sender_user_id', user.id)
    .eq('ticket_category', TAX_ID_OWNERSHIP_REVIEW_CATEGORY)
    .eq('related_business_id', existingBusiness.id)
    .in('status', ['open', 'in_progress'])
    .maybeSingle()

  if (pendingTicket) {
    return {
      error: `Você já possui o chamado #${pendingTicket.ticket_number} em análise para este documento.`,
    }
  }

  const message = buildTaxIdOwnershipReviewMessage({
    personType: legalPersonType,
    taxDigits,
    proposedBusinessName,
    userNotes: userNotes || null,
    context: reviewContext,
  })

  const { data: ticket, error: ticketErr } = await supabase
    .from('support_tickets')
    .insert({
      sender_type: 'client',
      sender_user_id: user.id,
      business_id: null,
      subject: TAX_ID_OWNERSHIP_REVIEW_SUBJECT,
      priority: 'high',
      ticket_category: TAX_ID_OWNERSHIP_REVIEW_CATEGORY,
      related_business_id: existingBusiness.id,
    })
    .select('id, ticket_number')
    .single()

  if (ticketErr || !ticket) {
    return { error: 'Não foi possível abrir o chamado. Tente novamente em instantes.' }
  }

  const { error: msgErr } = await supabase.from('support_ticket_messages').insert({
    ticket_id: ticket.id,
    sender_user_id: user.id,
    sender_role: 'user',
    message,
  })

  if (msgErr) {
    await admin.from('support_tickets').delete().eq('id', ticket.id)
    return { error: 'Não foi possível registrar a solicitação. Tente novamente.' }
  }

  void notifyAdminPlatformEvent({
    type: 'tax_id_ownership_review',
    entityId: ticket.id,
    summary: `Revisão de titularidade solicitada (${legalPersonType === 'pf' ? 'CPF' : 'CNPJ'})`,
    payload: {
      ticket_number: String(ticket.ticket_number),
      related_business_id: existingBusiness.id,
    },
  })

  revalidatePath('/admin/tickets')
  revalidatePath('/p/dashboard/help')
  return { success: true, ticketId: ticket.id, ticketNumber: ticket.ticket_number }
}

/** Record an attachment that was already uploaded to storage by the client */
export async function recordTicketAttachment(
  ticketId: string,
  messageId: string | null,
  fileName: string,
  storagePath: string,
  mimeType: string,
  fileSize: number
): Promise<{ error: string } | { success: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { error } = await supabase.from('support_ticket_attachments').insert({
    ticket_id:    ticketId,
    message_id:   messageId,
    uploaded_by:  user.id,
    file_name:    fileName,
    storage_path: storagePath,
    mime_type:    mimeType,
    file_size:    fileSize,
  })

  if (error) return { error: 'Erro ao registrar anexo.' }
  revalidatePath('/p/dashboard/help')
  return { success: true }
}

/** Get tickets for the currently authenticated user */
export async function getMyTickets(): Promise<SupportTicket[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('support_tickets')
    .select('*')
    .eq('sender_user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) return []
  return (data ?? []) as SupportTicket[]
}

/** Get a single ticket with all messages and attachments (signed URLs) */
export async function getTicketDetail(ticketId: string): Promise<{
  ticket: SupportTicket
  messages: TicketMessage[]
  attachments: TicketAttachment[]
} | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: ticket } = await supabase
    .from('support_tickets')
    .select('*')
    .eq('id', ticketId)
    .eq('sender_user_id', user.id)
    .single()

  if (!ticket) return null

  const [{ data: messages }, { data: attachments }] = await Promise.all([
    supabase
      .from('support_ticket_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true }),
    supabase
      .from('support_ticket_attachments')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true }),
  ])

  // Generate signed URLs for attachments (1 hour expiry)
  const attachmentsWithUrls: TicketAttachment[] = await Promise.all(
    (attachments ?? []).map(async (att) => {
      const { data: signed } = await supabase.storage
        .from('support-attachments')
        .createSignedUrl(att.storage_path, 3600)
      return { ...att, signed_url: signed?.signedUrl }
    })
  )

  return {
    ticket:      ticket as SupportTicket,
    messages:    (messages ?? []) as TicketMessage[],
    attachments: attachmentsWithUrls,
  }
}

/** Add a reply to a ticket (by the ticket owner) */
export async function addTicketReply(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const ticketId = (formData.get('ticket_id') as string)?.trim()
  const message  = (formData.get('message') as string)?.trim()

  if (!ticketId)          return { error: 'Chamado inválido.' }
  if (!message || message.length < 1)  return { error: 'Mensagem não pode ser vazia.' }
  if (message.length > 5000)           return { error: 'Mensagem muito longa (máx. 5000 caracteres).' }

  // Verify ownership
  const { data: ticket } = await supabase
    .from('support_tickets')
    .select('id, status')
    .eq('id', ticketId)
    .eq('sender_user_id', user.id)
    .single()

  if (!ticket) return { error: 'Chamado não encontrado.' }
  if (ticket.status === 'closed') return { error: 'Este chamado está fechado.' }

  const { error } = await supabase.from('support_ticket_messages').insert({
    ticket_id:      ticketId,
    sender_user_id: user.id,
    sender_role:    'user',
    message,
  })

  if (error) return { error: 'Erro ao enviar mensagem.' }

  // Re-open if resolved
  if (ticket.status === 'resolved') {
    await supabase
      .from('support_tickets')
      .update({ status: 'open', resolved_at: null })
      .eq('id', ticketId)
  }

  revalidatePath('/p/dashboard/help')
  return { success: true }
}

// ─── Admin Actions ───────────────────────────────────────────────────────────

/** List all tickets for admin (paginated, with optional filters) */
export async function getAdminTickets(
  page = 1,
  filters: {
    status?: TicketStatus | 'all'
    priority?: TicketPriority | 'all'
    senderType?: TicketSenderType | 'all'
    category?: TicketCategory | 'all'
    search?: string
  } = {}
): Promise<{ items: AdminTicketItem[]; total: number }> {
  await requireAdmin()
  const supabase = createAdminClient()
  const PAGE_SIZE = 20
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  let query = supabase
    .from('support_tickets')
    .select(
      `id, ticket_number, sender_type, sender_user_id, business_id, ticket_category,
       related_business_id, subject, status, priority, assigned_to, resolved_at, created_at, updated_at,
       businesses!support_tickets_business_id_fkey(name),
       related_business:businesses!support_tickets_related_business_id_fkey(id, name, slug)`,
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to)

  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status)
  }
  if (filters.priority && filters.priority !== 'all') {
    query = query.eq('priority', filters.priority)
  }
  if (filters.senderType && filters.senderType !== 'all') {
    query = query.eq('sender_type', filters.senderType)
  }
  if (filters.category && filters.category !== 'all') {
    query = query.eq('ticket_category', filters.category)
  }
  if (filters.search) {
    query = query.ilike('subject', `%${filters.search}%`)
  }

  const { data, count, error } = await query

  if (error) return { items: [], total: 0 }

  return {
    items: (data ?? []) as unknown as AdminTicketItem[],
    total: count ?? 0,
  }
}

export interface AdminTicketItem extends SupportTicket {
  businesses: { name: string } | null
  related_business: { id: string; name: string; slug: string } | null
}

/** Get ticket detail for admin (no ownership restriction, includes user email) */
export async function getAdminTicketDetail(ticketId: string): Promise<{
  ticket: SupportTicket
  messages: TicketMessage[]
  attachments: TicketAttachment[]
  senderEmail: string | null
  relatedBusiness: { id: string; name: string; slug: string } | null
} | null> {
  await requireAdmin()
  const supabase = createAdminClient()

  const { data: ticket } = await supabase
    .from('support_tickets')
    .select('*')
    .eq('id', ticketId)
    .single()

  if (!ticket) return null

  let relatedBusiness: { id: string; name: string; slug: string } | null = null
  if (ticket.related_business_id) {
    const { data: related } = await supabase
      .from('businesses')
      .select('id, name, slug')
      .eq('id', ticket.related_business_id)
      .maybeSingle()
    relatedBusiness = related ?? null
  }

  const [{ data: messages }, { data: attachments }] = await Promise.all([
    supabase
      .from('support_ticket_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true }),
    supabase
      .from('support_ticket_attachments')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true }),
  ])

  // Get sender email via admin client (bypasses auth.users RLS)
  let senderEmail: string | null = null
  if (ticket.sender_user_id) {
    const { data: userData } = await supabase.auth.admin.getUserById(ticket.sender_user_id)
    senderEmail = userData?.user?.email ?? null
  }

  // Signed URLs for admin
  const attachmentsWithUrls: TicketAttachment[] = await Promise.all(
    (attachments ?? []).map(async (att) => {
      const { data: signed } = await supabase.storage
        .from('support-attachments')
        .createSignedUrl(att.storage_path, 3600)
      return { ...att, signed_url: signed?.signedUrl }
    })
  )

  return {
    ticket:      ticket as SupportTicket,
    messages:    (messages ?? []) as TicketMessage[],
    attachments: attachmentsWithUrls,
    senderEmail,
    relatedBusiness,
  }
}

/** Update ticket status (admin) */
export async function updateTicketStatus(
  ticketId: string,
  status: TicketStatus
): Promise<ActionState> {
  await requireAdmin()
  const supabase = await createClient()

  const update: Record<string, unknown> = { status }
  if (status === 'resolved' || status === 'closed') {
    update.resolved_at = new Date().toISOString()
  } else {
    update.resolved_at = null
  }

  const { error } = await supabase
    .from('support_tickets')
    .update(update)
    .eq('id', ticketId)

  if (error) return { error: 'Erro ao atualizar status.' }

  revalidatePath('/admin/tickets')
  revalidatePath(`/admin/tickets/${ticketId}`)
  return { success: true }
}

/** Update ticket priority (admin) */
export async function updateTicketPriority(
  ticketId: string,
  priority: TicketPriority
): Promise<ActionState> {
  await requireAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('support_tickets')
    .update({ priority })
    .eq('id', ticketId)

  if (error) return { error: 'Erro ao atualizar prioridade.' }

  revalidatePath('/admin/tickets')
  revalidatePath(`/admin/tickets/${ticketId}`)
  return { success: true }
}

/** Admin reply to a ticket */
export async function addAdminReply(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { userId } = await requireAdmin()
  const supabase = await createClient()

  const ticketId = (formData.get('ticket_id') as string)?.trim()
  const message  = (formData.get('message') as string)?.trim()

  if (!ticketId)                       return { error: 'Chamado inválido.' }
  if (!message || message.length < 1)  return { error: 'Mensagem não pode ser vazia.' }
  if (message.length > 5000)           return { error: 'Mensagem muito longa.' }

  const { error } = await supabase.from('support_ticket_messages').insert({
    ticket_id:      ticketId,
    sender_user_id: userId,
    sender_role:    'admin',
    message,
  })

  if (error) return { error: 'Erro ao enviar resposta.' }

  // Mark as in_progress when admin first responds (if still open)
  await supabase
    .from('support_tickets')
    .update({ status: 'in_progress' })
    .eq('id', ticketId)
    .eq('status', 'open')

  revalidatePath('/admin/tickets')
  revalidatePath(`/admin/tickets/${ticketId}`)
  return { success: true }
}

/** Delete a ticket and its storage files (admin) */
export async function deleteTicketAdmin(ticketId: string): Promise<ActionState> {
  await requireAdmin('full_access')
  const supabase = createAdminClient()

  // Fetch attachment paths before deleting
  const { data: attachments } = await supabase
    .from('support_ticket_attachments')
    .select('storage_path')
    .eq('ticket_id', ticketId)

  if (attachments && attachments.length > 0) {
    const paths = attachments.map((a) => a.storage_path)
    await supabase.storage.from('support-attachments').remove(paths)
  }

  const { error } = await supabase
    .from('support_tickets')
    .delete()
    .eq('id', ticketId)

  if (error) return { error: 'Erro ao excluir chamado.' }

  revalidatePath('/admin/tickets')
  return { success: true }
}

/** Get ticket counts by status (for admin dashboard badge) */
export async function getAdminTicketCounts(): Promise<Record<TicketStatus, number>> {
  await requireAdmin()
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('support_tickets')
    .select('status')

  const counts: Record<TicketStatus, number> = {
    open: 0, in_progress: 0, resolved: 0, closed: 0,
  }
  for (const row of data ?? []) {
    counts[row.status as TicketStatus]++
  }
  return counts
}
