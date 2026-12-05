'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { adminDeleteBusinessVerificationDocument } from '@/lib/actions/business-verification'
import type { AdminVerificationDocument } from '@/lib/business/business-verification-types'
import { formatVerificationDocKind } from '@/lib/business/verification-doc-kinds'
import { AlertTriangle, Download, FileText, Loader2, Shield, Trash2, X } from 'lucide-react'

function formatBytes(bytes: number | null): string {
  if (bytes == null || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

type Props = {
  businessId: string
  documents: AdminVerificationDocument[]
}

export function AdminVerificationDocumentsList({ businessId, documents }: Props) {
  const router = useRouter()
  const [pendingDocId, setPendingDocId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const docToDelete = pendingDocId ? documents.find((doc) => doc.id === pendingDocId) : null

  function openDeleteConfirm(doc: AdminVerificationDocument) {
    setError(null)
    setPendingDocId(doc.id)
  }

  function closeDeleteConfirm() {
    if (isPending) return
    setPendingDocId(null)
    setError(null)
  }

  function handleConfirmDelete() {
    if (!docToDelete) return
    setError(null)
    startTransition(async () => {
      const result = await adminDeleteBusinessVerificationDocument(docToDelete.id, businessId)
      if ('error' in result) {
        setError(result.error)
        return
      }
      setPendingDocId(null)
      router.refresh()
    })
  }

  if (documents.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-outline-variant/30 px-3 py-4 text-center text-xs text-outline">
        Nenhum documento enviado ainda.
      </p>
    )
  }

  return (
    <>
      <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
        <div className="flex items-start gap-2.5">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden />
          <p className="text-xs leading-relaxed text-on-surface-variant">
            <span className="font-semibold text-on-surface">Dados sensíveis (LGPD).</span> Acesso
            restrito; exclua apenas após conclusão da análise.
          </p>
        </div>

        <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-outline">
          Documentos ({documents.length})
        </p>

        <ul className="mt-2 space-y-2">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="rounded-xl border border-outline-variant/20 bg-surface-container-low p-3"
            >
              <div className="flex gap-3">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-on-surface" title={doc.file_name}>
                    {doc.file_name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-outline">
                    {formatVerificationDocKind(doc.doc_kind)} · {formatBytes(doc.file_size)} ·{' '}
                    {new Date(doc.created_at).toLocaleString('pt-BR')}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
                {doc.signed_url ? (
                  <a
                    href={doc.signed_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={doc.file_name}
                    className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition hover:opacity-90 sm:flex-initial"
                  >
                    <Download className="h-4 w-4" aria-hidden />
                    Baixar
                  </a>
                ) : (
                  <span className="inline-flex min-h-10 flex-1 items-center justify-center text-xs text-error sm:flex-initial">
                    Link indisponível
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => openDeleteConfirm(doc)}
                  disabled={isPending}
                  className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-error/30 bg-error/5 px-4 text-sm font-semibold text-error transition hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Excluir
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {docToDelete ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-verification-doc-title"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl">
            <button
              type="button"
              onClick={closeDeleteConfirm}
              className="absolute right-4 top-4 cursor-pointer rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="px-5 py-5 sm:px-6">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-error/10 text-error">
                  <AlertTriangle className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 id="delete-verification-doc-title" className="pr-8 text-base font-bold text-on-surface">
                    Excluir documento de verificação?
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                    O arquivo{' '}
                    <span className="font-semibold text-on-surface">{docToDelete.file_name}</span> será
                    removido permanentemente do armazenamento e não poderá ser recuperado.
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-outline">
                    {formatVerificationDocKind(docToDelete.doc_kind)} · enviado em{' '}
                    {new Date(docToDelete.created_at).toLocaleString('pt-BR')}
                  </p>
                </div>
              </div>

              {error ? (
                <div className="mt-4 rounded-2xl border border-error/20 bg-error/10 px-3 py-3 text-xs text-error">
                  {error}
                </div>
              ) : null}

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeDeleteConfirm}
                  disabled={isPending}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isPending}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-error px-4 py-2 text-sm font-semibold text-on-error transition hover:bg-error/90 disabled:opacity-50"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Excluindo…
                    </>
                  ) : (
                    'Sim, excluir'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
