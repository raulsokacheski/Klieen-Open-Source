'use client'

import { useState } from 'react'
import { useActionState, useRef, useTransition } from 'react'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import {
  addTicketReply,
  recordTicketAttachment,
  type SupportTicket,
  type TicketMessage,
  type TicketAttachment,
} from '@/lib/actions/tickets'
import {
  MessageSquareText,
  Clock,
  ChevronDown,
  X,
  Loader2,
  Paperclip,
  FileText,
  ImageIcon,
  Download,
  Video,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react'

// ─── Utilities ────────────────────────────────────────────────────────────────

function statusLabel(s: SupportTicket['status']): React.ReactNode {
  const map: Record<SupportTicket['status'], { label: string; cls: string }> = {
    open:        { label: 'Aberto',       cls: 'bg-warning-container/40 text-warning' },
    in_progress: { label: 'Em andamento', cls: 'bg-primary/10 text-primary' },
    resolved:    { label: 'Resolvido',    cls: 'bg-tertiary/10 text-tertiary' },
    closed:      { label: 'Fechado',      cls: 'bg-outline/10 text-outline' },
  }
  const { label, cls } = map[s]
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}>
      {label}
    </span>
  )
}

function priorityLabel(p: SupportTicket['priority']): React.ReactNode {
  const map: Record<SupportTicket['priority'], { label: string; cls: string }> = {
    low:    { label: 'Baixa',   cls: 'bg-tertiary/10 text-tertiary' },
    normal: { label: 'Normal',  cls: 'bg-primary/10 text-primary' },
    high:   { label: 'Alta',    cls: 'bg-warning-container/40 text-warning' },
    urgent: { label: 'Urgente', cls: 'bg-error-container/30 text-error' },
  }
  const { label, cls } = map[p]
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}>
      {label}
    </span>
  )
}

function AttachmentIcon({ mime }: { mime: string | null }) {
  if (!mime) return <FileText className="w-4 h-4" />
  if (mime.startsWith('image/')) return <ImageIcon className="w-4 h-4 text-primary" />
  if (mime.startsWith('video/')) return <Video className="w-4 h-4 text-secondary" />
  return <FileText className="w-4 h-4 text-on-surface-variant" />
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

// ─── Ticket Detail Modal ──────────────────────────────────────────────────────

interface DetailProps {
  ticket: SupportTicket
  messages: TicketMessage[]
  attachments: TicketAttachment[]
  userId: string
  onClose: () => void
  onReload: () => Promise<void>
}

function TicketDetailModal({ ticket, messages, attachments, userId, onClose, onReload }: DetailProps) {
  const [files, setFiles]       = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [, startTransition]     = useTransition()
  const fileRef                 = useRef<HTMLInputElement>(null)
  const formRef                 = useRef<HTMLFormElement>(null)

  const [replyState, replyAction, isPending] = useActionState(
    async (prev: Parameters<typeof addTicketReply>[0], formData: FormData) => {
      const result = await addTicketReply(prev, formData)
      if (result && 'success' in result && files.length > 0) {
        setUploading(true)
        for (const file of files) {
          const path = `${userId}/${ticket.id}/${Date.now()}_${file.name}`
          const uploadResult = await getSignedUploadUrl('support-attachments', path)
          if ('error' in uploadResult) continue
          const res = await fetch(uploadResult.signedUrl, {
            method: 'PUT',
            body: file,
            headers: { 'Content-Type': file.type },
          })
          if (res.ok) {
            await recordTicketAttachment(ticket.id, null, file.name, path, file.type, file.size)
          }
        }
        setUploading(false)
        setFiles([])
        formRef.current?.reset()
        await onReload()
      } else if (result && 'success' in result) {
        formRef.current?.reset()
        await onReload()
      }
      return result
    },
    undefined
  )

  const isClosedOrResolved = ticket.status === 'closed' || ticket.status === 'resolved'

  // Attachments indexed by message_id for display alongside message
  const attachsByMsg: Record<string, TicketAttachment[]> = {}
  const orphanAttachs: TicketAttachment[] = []
  for (const a of attachments) {
    if (a.message_id) {
      attachsByMsg[a.message_id] = [...(attachsByMsg[a.message_id] ?? []), a]
    } else {
      orphanAttachs.push(a)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-2xl sm:rounded-3xl bg-surface-container-lowest shadow-2xl flex flex-col max-h-[95dvh] sm:max-h-[85dvh] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-outline-variant/30 shrink-0">
          <div className="min-w-0">
            <p className="text-xs text-outline mb-0.5">#{ticket.ticket_number}</p>
            <h2 className="text-sm font-bold text-on-surface leading-snug">{ticket.subject}</h2>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {statusLabel(ticket.status)}
              {priorityLabel(ticket.priority)}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high transition shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Messages thread */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => {
            const isAdmin = msg.sender_role === 'admin'
            const msgAttachs = attachsByMsg[msg.id] ?? []
            return (
              <div key={msg.id} className={`flex gap-3 ${isAdmin ? 'flex-row-reverse' : ''}`}>
                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold ${
                  isAdmin ? 'bg-primary/15 text-primary' : 'bg-surface-container-high text-on-surface-variant'
                }`}>
                  {isAdmin ? 'SP' : 'EU'}
                </div>
                <div className={`flex-1 min-w-0 ${isAdmin ? 'items-end' : ''} flex flex-col`}>
                  <div className={`rounded-2xl px-4 py-3 text-sm text-on-surface whitespace-pre-wrap break-words ${
                    isAdmin
                      ? 'bg-primary/10 rounded-tr-sm'
                      : 'bg-surface-container-high rounded-tl-sm'
                  }`}>
                    {msg.message}
                  </div>
                  {msgAttachs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {msgAttachs.map((a) => (
                        <a
                          key={a.id}
                          href={a.signed_url ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 rounded-xl bg-surface-container-high px-2.5 py-1.5 text-xs text-on-surface-variant hover:text-primary transition"
                        >
                          <AttachmentIcon mime={a.mime_type} />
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
              <p className="text-[10px] font-semibold uppercase tracking-wide text-outline mb-2">Anexos do chamado</p>
              <div className="flex flex-wrap gap-2">
                {orphanAttachs.map((a) => (
                  <a
                    key={a.id}
                    href={a.signed_url ?? '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 rounded-xl bg-surface-container-high px-2.5 py-1.5 text-xs text-on-surface-variant hover:text-primary transition"
                  >
                    <AttachmentIcon mime={a.mime_type} />
                    <span className="max-w-[140px] truncate">{a.file_name}</span>
                    <Download className="w-3 h-3 shrink-0 opacity-50" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Reply form */}
        {!isClosedOrResolved ? (
          <form
            ref={formRef}
            action={(fd) => startTransition(() => replyAction(fd))}
            className="border-t border-outline-variant/30 p-4 space-y-3 shrink-0"
          >
            <input type="hidden" name="ticket_id" value={ticket.id} />
            <textarea
              name="message"
              required
              rows={3}
              placeholder="Escreva uma resposta…"
              className="w-full resize-none rounded-xl border border-outline-variant/40 bg-surface-container-high px-3.5 py-2.5 text-sm text-on-surface placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
            />

            {replyState && 'error' in replyState && (
              <p className="flex items-center gap-1 text-xs text-error">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {replyState.error}
              </p>
            )}
            {replyState && 'success' in replyState && (
              <p className="flex items-center gap-1 text-xs text-tertiary">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Resposta enviada!
              </p>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={files.length >= 5}
                  className="flex items-center gap-1 rounded-xl border border-outline-variant/30 px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:text-primary hover:border-primary/40 transition disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  Anexar
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept="image/*,application/pdf,video/mp4,video/webm,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    setFileError(null)
                    const incoming = Array.from(e.target.files ?? [])
                    const filtered = incoming.filter((f) => {
                      if (f.size > 10 * 1024 * 1024) { setFileError(`"${f.name}" excede 10 MB`); return false }
                      return true
                    })
                    setFiles((prev) => [...prev, ...filtered].slice(0, 5))
                  }}
                />
                {files.map((f, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-0.5 text-[10px] text-on-surface-variant">
                    {f.name.slice(0, 12)}{f.name.length > 12 ? '…' : ''}
                    <button type="button" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))} className="cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {fileError && <span className="text-xs text-error">{fileError}</span>}
              </div>
              <button
                type="submit"
                disabled={isPending || uploading}
                className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 transition cursor-pointer disabled:cursor-not-allowed"
              >
                {(isPending || uploading) && <Loader2 className="w-3 h-3 animate-spin" />}
                Enviar
              </button>
            </div>
          </form>
        ) : (
          <div className="border-t border-outline-variant/30 px-5 py-3 shrink-0 flex items-center gap-2 text-xs text-outline">
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            {ticket.status === 'resolved'
              ? 'Este chamado foi resolvido. Responda para reabrir.'
              : 'Este chamado está fechado.'}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Ticket List ──────────────────────────────────────────────────────────────

interface ListProps {
  tickets: SupportTicket[]
  userId: string
}

export function TicketList({ tickets, userId }: ListProps) {
  const [selectedId, setSelectedId]   = useState<string | null>(null)
  const [detail, setDetail]           = useState<{
    ticket: SupportTicket
    messages: TicketMessage[]
    attachments: TicketAttachment[]
  } | null>(null)
  const [loadingId, setLoadingId]     = useState<string | null>(null)
  const [expanded, setExpanded]       = useState(false)

  const PREVIEW_COUNT = 3
  const visible = expanded ? tickets : tickets.slice(0, PREVIEW_COUNT)

  async function openDetail(ticketId: string) {
    setLoadingId(ticketId)
    const response = await fetch(`/api/tickets/${ticketId}`)
    if (response.ok) {
      const data = await response.json()
      setDetail(data)
      setSelectedId(ticketId)
    }
    setLoadingId(null)
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-8 text-center">
        <MessageSquareText className="w-8 h-8 text-outline mx-auto mb-2" />
        <p className="text-sm font-medium text-on-surface-variant">Nenhum chamado aberto</p>
        <p className="text-xs text-outline mt-1">Abra um chamado para falar com nossa equipe de suporte.</p>
      </div>
    )
  }

  const selectedTicket = tickets.find((t) => t.id === selectedId)

  return (
    <>
      <div className="space-y-2">
        {visible.map((t) => (
          <button
            key={t.id}
            onClick={() => openDetail(t.id)}
            className="w-full flex items-center gap-4 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-3.5 text-left hover:border-primary/30 hover:shadow-sm transition group cursor-pointer"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-xs font-bold text-outline">#{t.ticket_number}</span>
                {statusLabel(t.status)}
                {priorityLabel(t.priority)}
              </div>
              <p className="text-sm font-medium text-on-surface truncate">{t.subject}</p>
              <p className="text-xs text-outline mt-0.5 flex items-center gap-1">
                <Clock className="w-3 h-3 shrink-0" />
                {fmtDate(t.created_at)}
              </p>
            </div>
            {loadingId === t.id
              ? <Loader2 className="w-4 h-4 text-outline animate-spin shrink-0" />
              : <ChevronDown className="w-4 h-4 text-outline group-hover:text-primary transition -rotate-90" />
            }
          </button>
        ))}

        {tickets.length > PREVIEW_COUNT && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full text-xs font-medium text-on-surface-variant hover:text-primary transition py-1 cursor-pointer"
          >
            {expanded
              ? 'Mostrar menos'
              : `Ver mais ${tickets.length - PREVIEW_COUNT} chamado${tickets.length - PREVIEW_COUNT > 1 ? 's' : ''}`}
          </button>
        )}
      </div>

      {selectedId && detail && (
        <TicketDetailModal
          ticket={detail.ticket}
          messages={detail.messages}
          attachments={detail.attachments}
          userId={userId}
          onClose={() => { setSelectedId(null); setDetail(null) }}
          onReload={() => openDetail(selectedId)}
        />
      )}
    </>
  )
}
