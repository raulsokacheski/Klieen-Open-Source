'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Loader2, Upload, X } from 'lucide-react'
import { DOC_KIND_LABELS } from '@/lib/business/verification-doc-kinds'
import {
  SAFE_DOCUMENT_ACCEPT,
  SAFE_DOCUMENT_FORMATS_LABEL,
  SAFE_DOCUMENT_MAX_BYTES_DEFAULT,
  validateSafeDocumentUpload,
} from '@/lib/security/safe-document-upload'

type Props = {
  personKind: 'pf' | 'pj'
  pending: boolean
  error: string | null
  variant: 'primary' | 'secondary'
  onCancel?: () => void
  submitLabel?: string
}

export function BusinessVerificationUploadForm({
  personKind,
  pending,
  error,
  variant,
  onCancel,
  submitLabel,
}: Props) {
  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) {
      setFileName('')
      setFileError(null)
      return
    }

    setFileName(file.name)
    const buffer = new Uint8Array(await file.arrayBuffer())
    const validation = validateSafeDocumentUpload({
      fileName: file.name,
      declaredMime: file.type || 'application/octet-stream',
      buffer,
      maxBytes: SAFE_DOCUMENT_MAX_BYTES_DEFAULT,
    })

    if (!validation.ok) {
      setFileError(validation.error)
      event.target.value = ''
      setFileName('')
      return
    }

    setFileError(null)
  }

  return (
    <div
      className={
        variant === 'secondary'
          ? 'rounded-2xl border border-outline-variant/30 bg-surface-container-high/40 p-4 sm:p-5'
          : 'space-y-5'
      }
    >
      {variant === 'secondary' ? (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-on-surface">Enviar documento adicional</h3>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Opcional — use se a equipe solicitou outro comprovante.
            </p>
          </div>
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
              aria-label="Cancelar envio adicional"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      {error || fileError ? (
        <p
          role="alert"
          className="rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error"
        >
          {fileError ?? error}
        </p>
      ) : null}

      <div>
        <label htmlFor="doc_kind" className="mb-1.5 block text-sm font-medium text-on-surface">
          Tipo de documento
        </label>
        <select
          id="doc_kind"
          name="doc_kind"
          required
          disabled={pending}
          className="w-full rounded-xl border border-outline-variant bg-surface-container-high px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
          defaultValue={personKind === 'pj' ? 'company_registration' : 'id_document'}
        >
          {Object.entries(DOC_KIND_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="verification_document" className="mb-1.5 block text-sm font-medium text-on-surface">
          Arquivo
        </label>
        <label
          htmlFor="verification_document"
          className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-high/50 px-4 py-8 text-center transition-colors hover:border-primary/40 hover:bg-surface-container-high has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
            <Upload className="h-5 w-5" aria-hidden />
          </span>
          <span className="text-sm font-semibold text-on-surface">
            {fileName || 'Toque para escolher um arquivo'}
          </span>
          <span className="text-xs text-on-surface-variant">
            {SAFE_DOCUMENT_FORMATS_LABEL} · máximo 8 MB
          </span>
          <input
            id="verification_document"
            name="document"
            type="file"
            required
            disabled={pending}
            accept={SAFE_DOCUMENT_ACCEPT}
            className="sr-only"
            onChange={handleFileChange}
          />
        </label>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-high/40 px-4 py-3">
        <input
          id="verification_data_consent"
          name="verification_data_consent"
          type="checkbox"
          value="yes"
          required
          disabled={pending}
          className="mt-0.5 h-5 w-5 min-w-5 shrink-0 cursor-pointer rounded-md border-outline-variant text-primary focus:ring-primary disabled:cursor-not-allowed"
        />
        <label
          htmlFor="verification_data_consent"
          className="cursor-pointer text-sm leading-relaxed text-on-surface-variant"
        >
          Autorizo o KLIEEN a tratar os documentos enviados{' '}
          <strong className="font-medium text-on-surface">somente para verificar minha titularidade</strong>{' '}
          ou representação do estabelecimento, conforme a{' '}
          <Link href="/politica-de-privacidade" className="font-medium text-primary hover:underline">
            Política de Privacidade
          </Link>
          .
        </label>
      </div>

      <button
        type="submit"
        disabled={pending || Boolean(fileError)}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {pending ? 'Enviando…' : submitLabel ?? (variant === 'secondary' ? 'Enviar documento adicional' : 'Enviar documento')}
      </button>
    </div>
  )
}
