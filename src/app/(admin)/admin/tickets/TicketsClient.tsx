'use client'

import { useRef, useState, useTransition, useActionState } from 'react'
import {
  updateTicketStatus,
  updateTicketPriority,
  deleteTicketAdmin,
  addAdminReply,
  recordTicketAttachment,
  type AdminTicketItem,
  type TicketStatus,
  type TicketPriority,
  type SupportTicket,
  type TicketMessage,
  type TicketAttachment,
} from '@/lib/actions/tickets'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import {
  ChevronDown,
  Trash2,
  X,
  Loader2,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Download,
  ImageIcon,
  FileText,
  Video,
  Building2,
  ShieldQuestion,
  User,
  Clock,
  MessageSquareDot,
} from 'lucide-react'
import Link from 'next/link'
import { TAX_ID_OWNERSHIP_REVIEW_CATEGORY } from '@/lib/business/tax-id-ownership-review'

// ─── Utilities ────────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Aberto', in_progress: 'Em andamento', resolved: 'Resolvido', closed: 'Fechado',
}
const STATUS_COLORS: Record<TicketStatus, string> = {
  open:        'bg-warning-container/40 text-warning',
  in_progress: 'bg-primary/10 text-primary',
  resolved:    'bg-tertiary/10 text-tertiary',
  closed:      'bg-outline/10 text-outline',
}
const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Baixa', normal: 'Normal', high: 'Alta', urgent: 'Urgente',
}
const PRIORITY_COLORS: Record<TicketPriority, string> = {
  low:    'bg-tertiary/10 text-tertiary',
  normal: 'bg-surface-container-high text-on-surface-variant',
  high:   'bg-warning-container/40 text-warning',
  urgent: 'bg-error-container/30 text-error',
}

/** Barra lateral do card por status (identidade visual rápida na fila). */
const TICKET_STATUS_BAR: Record<TicketStatus, string> = {
  open: 'bg-warning',
  in_progress: 'bg-primary',
  resolved: 'bg-tertiary',
  closed: 'bg-outline',
}

function Badge({ cls, label }: { cls: string; label: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-lg border border-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-sm dark:border-white/5 ${cls}`}
    >
      {label}
    </span>
  )
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

function AttachIcon({ mime }: { mime: string | null }) {
  if (!mime) return <FileText className="w-4 h-4" />
  if (mime.startsWith('image/')) return <ImageIcon className="w-4 h-4 text-primary" />
  if (mime.startsWith('video/')) return <Video className="w-4 h-4 text-secondary" />
  return <FileText className="w-4 h-4 text-on-surface-variant" />
}

// ─── Quick status/priority buttons ───────────────────────────────────────────

function StatusPicker({ ticketId, current }: { ticketId: string; current: TicketStatus }) {
  const [, startTransition] = useTransition()
  const [loading, setLoading] = useState<TicketStatus | null>(null)

  function change(s: TicketStatus) {
    if (s === current) return
    setLoading(s)
    startTransition(async () => {
      await updateTicketStatus(ticketId, s)
      setLoading(null)
    })
  }

  return (
    <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
      {(Object.keys(STATUS_LABELS) as TicketStatus[]).map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => change(s)}
          disabled={s === current || loading !== null}
          className={[
            'flex min-h-9 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition sm:min-h-0 sm:py-1',
            s === current
              ? STATUS_COLORS[s] + ' ring-1 ring-current/30 cursor-default'
              : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest cursor-pointer',
            loading !== null && s !== current ? 'cursor-not-allowed' : '',
            loading === s ? 'opacity-60' : '',
          ].join(' ')}
        >
          {loading === s && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
          {STATUS_LABELS[s]}
        </button>
      ))}
    </div>
  )
}

function PriorityPicker({ ticketId, current }: { ticketId: string; current: TicketPriority }) {
  const [, startTransition] = useTransition()
  const [loading, setLoading] = useState<TicketPriority | null>(null)

  function change(p: TicketPriority) {
    if (p === current) return
    setLoading(p)
    startTransition(async () => {
      await updateTicketPriority(ticketId, p)
      setLoading(null)
    })
  }

  return (
    <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
      {(Object.keys(PRIORITY_LABELS) as TicketPriority[]).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => change(p)}
          disabled={p === current || loading !== null}
          className={[
            'flex min-h-9 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition sm:min-h-0 sm:py-1',
            p === current
              ? PRIORITY_COLORS[p] + ' ring-1 ring-current/30 cursor-default'
              : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest cursor-pointer',
            loading !== null && p !== current ? 'cursor-not-allowed' : '',
            loading === p ? 'opacity-60' : '',
          ].join(' ')}
        >
          {loading === p && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
          {PRIORITY_LABELS[p]}
        </button>
      ))}
    </div>
  )
}

// ─── Delete button ────────────────────────────────────────────────────────────

function DeleteButton({ ticketId }: { ticketId: string }) {
  const [confirming, setConfirming] = useState(false)
  const [, startTransition]         = useTransition()
  const [loading, setLoading]       = useState(false)

  function handle() {
    if (!confirming) { setConfirming(true); return }
    setLoading(true)
    startTransition(async () => {
      await deleteTicketAdmin(ticketId)
      setLoading(false)
      setConfirming(false)
    })
  }

  return (
    <button
      type="button"
      onClick={handle}
      onBlur={() => setTimeout(() => setConfirming(false), 200)}
      disabled={loading}
      className={[
        'flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition sm:min-h-0 sm:py-1.5',
        confirming
          ? 'bg-error text-on-error hover:opacity-90'
          : 'text-error hover:bg-error-container/20',
        loading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
      ].join(' ')}
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
      {confirming ? 'Confirmar exclusão' : 'Excluir'}
    </button>
  )
}

// ─── Ticket Detail Panel ──────────────────────────────────────────────────────

interface DetailPanelProps {
  ticketId: string
  adminUserId: string
  onClose: () => void
}

function TicketDetailPanel({ ticketId, adminUserId, onClose }: DetailPanelProps) {
  const [detail, setDetail] = useState<{
    ticket: SupportTicket
    messages: TicketMessage[]
    attachments: TicketAttachment[]
    senderEmail: string | null
    relatedBusiness: { id: string; name: string; slug: string } | null
  } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [files, setFiles]         = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [, startTransition]       = useTransition()
  const fileRef                   = useRef<HTMLInputElement>(null)
  const formRef                   = useRef<HTMLFormElement>(null)

  async function load() {
    setLoadError(null)
    const res = await fetch(`/api/admin/tickets/${ticketId}`)
    if (!res.ok) { setLoadError('Erro ao carregar chamado.'); return }
    const data = await res.json()
    setDetail(data)
  }

  // Load on mount — safe to call directly since it only runs once
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const hasLoaded = useRef(false)
  if (!hasLoaded.current) {
    hasLoaded.current = true
    load()
  }

  const [replyState, replyAction, isPending] = useActionState(
    async (prev: Parameters<typeof addAdminReply>[0], formData: FormData) => {
      const result = await addAdminReply(prev, formData)
      if (result && 'success' in result) {
        if (files.length > 0) {
          setUploading(true)
          const ticket_id = formData.get('ticket_id') as string
          for (const file of files) {
            const path = `${adminUserId}/${ticket_id}/${Date.now()}_${file.name}`
            const uploadResult = await getSignedUploadUrl('support-attachments', path)
            if ('error' in uploadResult) continue
            const res = await fetch(uploadResult.signedUrl, {
              method: 'PUT',
              body: file,
              headers: { 'Content-Type': file.type },
            })
            if (res.ok) {
              await recordTicketAttachment(ticket_id, null, file.name, path, file.type, file.size)
            }
          }
          setUploading(false)
          setFiles([])
        }
        formRef.current?.reset()
        // Reload detail to show new message
        await load()
      }
      return result
    },
    undefined
  )

  const attachsByMsg: Record<string, TicketAttachment[]> = {}
  const orphanAttachs: TicketAttachment[] = []
  if (detail) {
    for (const a of detail.attachments) {
      if (a.message_id) {
        attachsByMsg[a.message_id] = [...(attachsByMsg[a.message_id] ?? []), a]
      } else {
        orphanAttachs.push(a)
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-4">
      <div className="flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-surface-container-lowest shadow-2xl ring-1 ring-primary/10 sm:max-h-[90dvh] sm:rounded-3xl">
        {/* Header */}
        <div className="relative shrink-0 overflow-hidden border-b border-outline-variant/30 px-5 py-4">
          <div
            className="pointer-events-none absolute -right-6 -top-8 h-24 w-36 rounded-full bg-primary/10 blur-2xl"
            aria-hidden
          />
          <div className="relative flex items-start justify-between gap-3">
            {detail ? (
              <div className="min-w-0 flex-1">
                <p className="mb-0.5 font-mono text-[11px] font-bold text-outline">#{detail.ticket.ticket_number}</p>
                <h2 className="text-base font-bold tracking-tight text-on-surface">{detail.ticket.subject}</h2>
                {detail.senderEmail && (
                  <p className="mt-1 text-xs text-on-surface-variant">
                    {detail.ticket.sender_type === 'business' ? (
                      <span className="flex items-center gap-1">
                        <Building2 className="h-3 w-3" />
                        {detail.senderEmail}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <User className="h-3 w-3" />
                        {detail.senderEmail}
                      </span>
                    )}
                  </p>
                )}
                {detail.ticket.ticket_category === TAX_ID_OWNERSHIP_REVIEW_CATEGORY && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-warning/10 px-2 py-1 text-[11px] font-semibold text-warning">
                    <ShieldQuestion className="h-3.5 w-3.5" aria-hidden />
                    Revisão de titularidade CPF/CNPJ
                  </p>
                )}
                {detail.relatedBusiness && (
                  <p className="mt-2 text-xs text-on-surface-variant">
                    Conta com documento disputado:{' '}
                    <Link
                      href={`/admin/contas?q=${encodeURIComponent(detail.relatedBusiness.name)}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {detail.relatedBusiness.name}
                    </Link>
                  </p>
                )}
              </div>
            ) : (
              <div className="h-10 w-48 rounded-xl bg-surface-container-high animate-pulse" />
            )}
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 cursor-pointer rounded-xl p-2 text-on-surface-variant transition hover:bg-surface-container-high"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Quick controls */}
        {detail && (
          <div className="shrink-0 space-y-3 border-b border-outline-variant/20 bg-surface-container-low/50 px-5 py-3 dark:bg-surface-container-low/30">
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-outline">Status</p>
              <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-high/35 p-2 dark:bg-surface-container-high/20">
                <StatusPicker ticketId={detail.ticket.id} current={detail.ticket.status} />
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-outline">Prioridade</p>
              <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-high/35 p-2 dark:bg-surface-container-high/20">
                <PriorityPicker ticketId={detail.ticket.id} current={detail.ticket.priority} />
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-1 text-xs text-outline">
                <Clock className="h-3 w-3 shrink-0" />
                Aberto em {fmtDate(detail.ticket.created_at)}
              </p>
              <DeleteButton ticketId={detail.ticket.id} />
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!detail && !loadError && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-outline animate-spin" />
            </div>
          )}
          {loadError && (
            <p className="text-xs text-error flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />{loadError}
            </p>
          )}
          {detail?.messages.map((msg) => {
            const isAdmin = msg.sender_role === 'admin'
            const msgAttachs = attachsByMsg[msg.id] ?? []
            return (
              <div key={msg.id} className={`flex gap-3 ${isAdmin ? 'flex-row-reverse' : ''}`}>
                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold ${
                  isAdmin ? 'bg-primary/15 text-primary' : 'bg-surface-container-high text-on-surface-variant'
                }`}>
                  {isAdmin ? 'SP' : 'U'}
                </div>
                <div className={`flex-1 min-w-0 flex flex-col ${isAdmin ? 'items-end' : ''}`}>
                  <div className={`rounded-2xl px-4 py-3 text-sm text-on-surface whitespace-pre-wrap break-words ${
                    isAdmin ? 'bg-primary/10 rounded-tr-sm' : 'bg-surface-container-high rounded-tl-sm'
                  }`}>
                    {msg.message}
                  </div>
                  {msgAttachs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {msgAttachs.map((a) => (
                        <a key={a.id} href={a.signed_url ?? '#'} target="_blank" rel="noopener noreferrer"
                          className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-surface-container-high px-2.5 py-1.5 text-xs text-on-surface-variant transition hover:text-primary">
                          <AttachIcon mime={a.mime_type} />
                          <span className="max-w-[120px] truncate">{a.file_name}</span>
                          <Download className="w-3 h-3 shrink-0 opacity-50" />
                        </a>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-[10px] text-outline">{fmtDate(msg.created_at)}</p>
                </div>
              </div>
            )
          })}
          {orphanAttachs.length > 0 && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-outline mb-2">Anexos iniciais</p>
              <div className="flex flex-wrap gap-2">
                {orphanAttachs.map((a) => (
                  <a key={a.id} href={a.signed_url ?? '#'} target="_blank" rel="noopener noreferrer"
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-surface-container-high px-2.5 py-1.5 text-xs text-on-surface-variant transition hover:text-primary">
                    <AttachIcon mime={a.mime_type} />
                    <span className="max-w-[140px] truncate">{a.file_name}</span>
                    <Download className="w-3 h-3 shrink-0 opacity-50" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Admin reply form */}
        {detail && detail.ticket.status !== 'closed' && (
          <form
            ref={formRef}
            action={(fd) => startTransition(() => replyAction(fd))}
            className="border-t border-outline-variant/30 space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] shrink-0 sm:pb-4"
          >
            <input type="hidden" name="ticket_id" value={detail.ticket.id} />
            <textarea
              name="message"
              required
              rows={3}
              placeholder="Responder ao usuário…"
              className="w-full resize-none rounded-xl border border-outline-variant/40 bg-surface-container-high px-3.5 py-2.5 text-sm text-on-surface placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />
            {replyState && 'error' in replyState && (
              <p className="flex items-center gap-1 text-xs text-error">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />{replyState.error}
              </p>
            )}
            {replyState && 'success' in replyState && (
              <p className="flex items-center gap-1 text-xs text-tertiary">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />Resposta enviada!
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => fileRef.current?.click()}
                  disabled={files.length >= 5}
                  className="flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-outline-variant/30 px-3 py-2 text-xs font-medium text-on-surface-variant transition hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:py-1.5">
                  <Paperclip className="h-3.5 w-3.5" />Anexar
                </button>
                <input ref={fileRef} type="file" multiple
                  accept="image/*,application/pdf,video/mp4,video/webm,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const incoming = Array.from(e.target.files ?? [])
                    setFiles((p) => [...p, ...incoming.filter(f => f.size <= 10*1024*1024)].slice(0, 5))
                  }}
                />
                {files.map((f, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-0.5 text-[10px] text-on-surface-variant">
                    {f.name.slice(0, 14)}{f.name.length > 14 ? '…' : ''}
                    <button type="button" onClick={() => setFiles(p => p.filter((_, idx) => idx !== i))} className="cursor-pointer"><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
              <button type="submit" disabled={isPending || uploading}
                className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:w-auto sm:py-1.5">
                {(isPending || uploading) && <Loader2 className="w-3 h-3 animate-spin" />}
                Enviar resposta
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

// ─── Tickets Table ────────────────────────────────────────────────────────────

interface TableProps {
  tickets: AdminTicketItem[]
  adminUserId: string
}

export function TicketsTable({ tickets, adminUserId }: TableProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (tickets.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-3xl border border-dashed border-primary/25 bg-gradient-to-br from-surface-container-low via-surface-container-high/30 to-primary/5 px-6 py-16 text-center dark:from-surface-container dark:via-surface-container-high/20 dark:to-primary/10">
        <div
          className="pointer-events-none absolute -right-10 top-0 h-32 w-32 rounded-full bg-primary/10 blur-2xl"
          aria-hidden
        />
        <MessageSquareDot className="relative mx-auto mb-4 h-12 w-12 text-primary/50" strokeWidth={1.25} />
        <p className="relative text-base font-semibold text-on-surface">Nada por aqui</p>
        <p className="relative mx-auto mt-2 max-w-sm text-sm text-on-surface-variant">
          Nenhum chamado com esta combinação de filtros. Ajuste o pipeline ou a busca por assunto.
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-3">
        {tickets.map((t) => (
          <article
            key={t.id}
            className="group relative flex overflow-hidden rounded-3xl border border-outline-variant/25 bg-surface-container-low shadow-sm transition hover:border-primary/20 hover:shadow-md dark:bg-surface-container"
          >
            <div
              className={`absolute bottom-3 left-0 top-3 w-1 rounded-full ${TICKET_STATUS_BAR[t.status]}`}
              aria-hidden
            />
            <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 pl-5 sm:flex-row sm:items-stretch sm:gap-5 sm:p-5 sm:pl-6">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-surface-container-high px-2 py-0.5 font-mono text-[11px] font-bold text-outline ring-1 ring-outline-variant/20">
                    #{t.ticket_number}
                  </span>
                  <Badge cls={STATUS_COLORS[t.status]} label={STATUS_LABELS[t.status]} />
                  <Badge cls={PRIORITY_COLORS[t.priority]} label={PRIORITY_LABELS[t.priority]} />
                  <Badge
                    cls={t.sender_type === 'business' ? 'bg-secondary/15 text-secondary' : 'bg-tertiary/15 text-tertiary'}
                    label={t.sender_type === 'business' ? 'Empresa' : 'Cliente'}
                  />
                  {t.ticket_category === TAX_ID_OWNERSHIP_REVIEW_CATEGORY && (
                    <Badge cls="bg-warning/15 text-warning" label="Titularidade" />
                  )}
                </div>
                <p className="text-[15px] font-semibold leading-snug tracking-tight text-on-surface break-words sm:text-base">
                  {t.subject}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-on-surface-variant">
                  {t.businesses && (
                    <span className="flex min-w-0 max-w-full items-center gap-1.5 rounded-xl bg-surface-container-high/80 px-2 py-1 dark:bg-surface-container-high/40">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-secondary" />
                      <span className="truncate font-medium text-on-surface-variant">{t.businesses.name}</span>
                    </span>
                  )}
                  {t.related_business && (
                    <span className="flex min-w-0 max-w-full items-center gap-1.5 rounded-xl bg-warning/8 px-2 py-1">
                      <ShieldQuestion className="h-3.5 w-3.5 shrink-0 text-warning" />
                      <span className="truncate font-medium text-on-surface-variant">
                        Disputa: {t.related_business.name}
                      </span>
                    </span>
                  )}
                  <span className="flex items-center gap-1.5 text-outline">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    {fmtDate(t.created_at)}
                  </span>
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-3 border-t border-outline-variant/20 pt-3 sm:w-[min(100%,22rem)] sm:shrink-0 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                <div className="flex w-full flex-col gap-3 sm:flex-1">
                  <div className="space-y-1.5 sm:space-y-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-outline sm:sr-only">Status</p>
                    <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-high/35 p-2 dark:bg-surface-container-high/20">
                      <StatusPicker ticketId={t.id} current={t.status} />
                    </div>
                  </div>
                  <div className="space-y-1.5 sm:space-y-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-outline sm:sr-only">Prioridade</p>
                    <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-high/35 p-2 dark:bg-surface-container-high/20">
                      <PriorityPicker ticketId={t.id} current={t.priority} />
                    </div>
                  </div>
                </div>
                <div className="flex w-full gap-2 sm:mt-auto sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className="gradient-primary flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-bold text-on-primary shadow-md shadow-primary/20 transition hover:brightness-110 active:scale-[0.99] sm:min-h-9 sm:flex-initial sm:px-5"
                  >
                    Abrir
                    <ChevronDown className="h-3.5 w-3.5 -rotate-90 opacity-90" aria-hidden />
                  </button>
                  <div className="flex flex-1 justify-end sm:flex-initial">
                    <DeleteButton ticketId={t.id} />
                  </div>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {selectedId && (
        <TicketDetailPanel
          ticketId={selectedId}
          adminUserId={adminUserId}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  )
}


