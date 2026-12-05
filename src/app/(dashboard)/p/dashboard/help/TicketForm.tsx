'use client'

import { useActionState, useRef, useState, useTransition } from 'react'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import { createTicket, recordTicketAttachment, type TicketPriority } from '@/lib/actions/tickets'
import { X, Paperclip, Loader2, CheckCircle2, AlertCircle, Plus, FileText, ImageIcon } from 'lucide-react'

interface Props {
  userId: string
}

const MAX_FILES  = 5
const MAX_SIZE   = 10 * 1024 * 1024 // 10 MB

function fileIcon(mime: string) {
  if (mime.startsWith('image/')) return <ImageIcon className="w-3.5 h-3.5 text-primary" />
  return <FileText className="w-3.5 h-3.5 text-on-surface-variant" />
}

export function TicketForm({ userId }: Props) {
  const [open, setOpen]       = useState(false)
  const [files, setFiles]     = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [done, setDone]       = useState(false)
  const [, startTransition]   = useTransition()
  const formRef               = useRef<HTMLFormElement>(null)
  const fileRef               = useRef<HTMLInputElement>(null)

  const [state, action, isPending] = useActionState(
    async (prev: typeof import('@/lib/actions/tickets').createTicket extends (...a: infer _) => Promise<infer R> ? R : never, formData: FormData) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await (createTicket as any)(prev, formData)
      if (result && 'success' in result && result.ticketId && files.length > 0) {
        setUploading(true)
        for (const file of files) {
          const path = `${userId}/${result.ticketId}/${Date.now()}_${file.name}`
          const uploadResult = await getSignedUploadUrl('support-attachments', path)
          if ('error' in uploadResult) continue
          const res = await fetch(uploadResult.signedUrl, {
            method: 'PUT',
            body: file,
            headers: { 'Content-Type': file.type },
          })
          if (res.ok) {
            await recordTicketAttachment(
              result.ticketId, null, file.name, path, file.type, file.size
            )
          }
        }
        setUploading(false)
        setFiles([])
        formRef.current?.reset()
        setDone(true)
        setTimeout(() => { setOpen(false); setDone(false) }, 1800)
      } else if (result && 'success' in result) {
        formRef.current?.reset()
        setFiles([])
        setDone(true)
        setTimeout(() => { setOpen(false); setDone(false) }, 1800)
      }
      return result
    },
    undefined
  )

  function handleFiles(incoming: FileList | null) {
    if (!incoming) return
    setFileError(null)
    const accepted: File[] = []
    for (const f of Array.from(incoming)) {
      if (f.size > MAX_SIZE) { setFileError(`"${f.name}" excede 10 MB.`); continue }
      accepted.push(f)
    }
    const combined = [...files, ...accepted].slice(0, MAX_FILES)
    setFiles(combined)
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 shrink-0 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition hover:opacity-90 active:scale-95 cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        Abrir chamado
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-3xl bg-surface-container-lowest shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/30">
          <h2 className="text-sm font-bold text-on-surface">Novo Chamado de Suporte</h2>
          <button
            onClick={() => { setOpen(false); setFiles([]); setFileError(null) }}
            className="rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col items-center gap-3 py-12 px-6 text-center">
            <CheckCircle2 className="w-10 h-10 text-tertiary" />
            <p className="text-sm font-semibold text-on-surface">Chamado aberto com sucesso!</p>
            <p className="text-xs text-on-surface-variant">Nossa equipe entrará em contato em breve.</p>
          </div>
        ) : (
          <form ref={formRef} action={(fd) => startTransition(() => action(fd))} className="p-5 space-y-4">
            <input type="hidden" name="sender_type" value="business" />

            {/* Subject */}
            <div>
              <label htmlFor="subject" className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                Assunto <span className="text-error">*</span>
              </label>
              <input
                id="subject"
                name="subject"
                required
                minLength={5}
                maxLength={120}
                placeholder="Resumo do problema ou dúvida"
                className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-high px-3.5 py-2.5 text-sm text-on-surface placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
              />
            </div>

            {/* Priority */}
            <div>
              <label htmlFor="priority" className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                Prioridade
              </label>
              <select
                id="priority"
                name="priority"
                defaultValue="normal"
                className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-high px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
              >
                {([
                  ['low',    'Baixa'],
                  ['normal', 'Normal'],
                  ['high',   'Alta'],
                  ['urgent', 'Urgente'],
                ] as [TicketPriority, string][]).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>

            {/* Message */}
            <div>
              <label htmlFor="message" className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                Descrição <span className="text-error">*</span>
              </label>
              <textarea
                id="message"
                name="message"
                required
                minLength={10}
                maxLength={5000}
                rows={5}
                placeholder="Descreva com detalhes o problema ou a dúvida..."
                className="w-full resize-none rounded-xl border border-outline-variant/40 bg-surface-container-high px-3.5 py-2.5 text-sm text-on-surface placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
              />
            </div>

            {/* Attachments */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-on-surface-variant">
                  Anexos <span className="text-outline font-normal">(máx. {MAX_FILES} arquivos, 10 MB cada)</span>
                </span>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={files.length >= MAX_FILES}
                  className="flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  Adicionar
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/*,application/pdf,video/mp4,video/webm,text/plain"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              {fileError && (
                <p className="mb-1.5 text-xs text-error flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {fileError}
                </p>
              )}
              {files.length > 0 && (
                <ul className="space-y-1">
                  {files.map((f, i) => (
                    <li key={i} className="flex items-center gap-2 rounded-xl bg-surface-container-high px-3 py-2">
                      {fileIcon(f.type)}
                      <span className="flex-1 text-xs text-on-surface truncate">{f.name}</span>
                      <span className="text-[10px] text-outline shrink-0">{(f.size / 1024).toFixed(0)} KB</span>
                      <button
                        type="button"
                        onClick={() => setFiles(files.filter((_, idx) => idx !== i))}
                        className="text-outline hover:text-error transition cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {state && 'error' in state && (
              <p className="flex items-center gap-1.5 rounded-xl bg-error-container/30 px-3 py-2 text-xs text-error">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {state.error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => { setOpen(false); setFiles([]); setFileError(null) }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isPending || uploading}
                className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {(isPending || uploading) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {uploading ? 'Enviando arquivos…' : 'Enviar chamado'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
