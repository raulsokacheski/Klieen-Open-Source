'use client'

import { useRef, useState } from 'react'
import { Loader2, Upload } from 'lucide-react'
import {
  PRONTUARIO_FILE_ACCEPT,
  PRONTUARIO_FILE_FORMATS_LABEL,
} from '@/lib/prontuario/file-upload'

type ProntuarioFilesDropzoneProps = {
  fileCount?: number
  uploading?: boolean
  disabled?: boolean
  /** Preview estático (builder) — sem clique nem drop. */
  preview?: boolean
  accept?: string
  formatsLabel?: string
  maxSizeLabel?: string
  multiple?: boolean
  onFilesSelected?: (files: File[]) => void
}

function dropzoneTitle(opts: {
  preview: boolean
  isDragging: boolean
  uploading: boolean
  hasFiles: boolean
}) {
  if (opts.preview) return 'Enviar arquivo'
  if (opts.isDragging) return 'Solte para enviar'
  if (opts.uploading) return 'Enviando…'
  if (opts.hasFiles) return 'Adicionar arquivo'
  return 'Enviar arquivo'
}

export function ProntuarioFilesDropzone({
  fileCount = 0,
  uploading = false,
  disabled = false,
  preview = false,
  accept = PRONTUARIO_FILE_ACCEPT,
  formatsLabel = PRONTUARIO_FILE_FORMATS_LABEL,
  maxSizeLabel = 'até 5 MB',
  multiple = true,
  onFilesSelected,
}: ProntuarioFilesDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const hasFiles = fileCount > 0
  const idle = !preview && !disabled && !uploading
  const compact = preview || hasFiles

  function emitFiles(files: File[]) {
    if (!files.length || !idle) return
    onFilesSelected?.(files)
    if (inputRef.current) inputRef.current.value = ''
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    if (!idle) return
    setIsDragging(true)
  }

  function handleDragLeave(e: React.DragEvent) {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragging(false)
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    if (!idle) return
    emitFiles(Array.from(e.dataTransfer.files ?? []))
  }

  const iconBoxClass = `flex items-center justify-center rounded-full ${
    compact ? 'h-12 w-12' : 'h-14 w-14'
  } ${isDragging ? 'bg-primary text-on-primary' : 'bg-primary/15 text-primary'}`
  const iconClass = compact ? 'h-5 w-5' : 'h-6 w-6'
  const surfaceClass = `flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 text-center transition-colors ${
    compact ? 'py-6 sm:py-8' : 'py-9 sm:py-10'
  } ${
    isDragging
      ? 'border-primary bg-primary/12'
      : 'border-primary/40 bg-primary/5 hover:border-primary hover:bg-primary/10'
  }`

  const body = (
    <>
      <span className={iconBoxClass}>
        {uploading && !preview ? (
          <Loader2 className={`${iconClass} animate-spin`} />
        ) : (
          <Upload className={iconClass} strokeWidth={2.25} />
        )}
      </span>
      <span className="text-sm font-bold text-on-surface">
        {dropzoneTitle({ preview, isDragging, uploading, hasFiles })}
      </span>
      <span className={preview ? 'text-[11px] text-on-surface-variant' : 'text-xs text-on-surface-variant'}>
        Arraste e solte ou clique para escolher
      </span>
      <span className="text-[11px] text-on-surface-variant/80">
        {formatsLabel} · {maxSizeLabel}
        {hasFiles && !preview
          ? ` · ${fileCount} arquivo${fileCount !== 1 ? 's' : ''}`
          : ''}
      </span>
      <span
        className={`mt-1 inline-flex items-center gap-1.5 rounded-xl bg-primary font-semibold text-on-primary shadow-sm ${
          preview ? 'px-3 py-1.5 text-[10px]' : 'px-4 py-2 text-xs'
        }`}
      >
        <Upload className={preview ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        Escolher arquivo
      </span>
    </>
  )

  if (preview) {
    return (
      <div className={`${surfaceClass} pointer-events-none`} aria-hidden>
        {body}
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-label="Enviar arquivo. Arraste e solte ou clique para escolher."
        className={`${surfaceClass} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {body}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept={accept}
        className="hidden"
        onChange={e => emitFiles(Array.from(e.target.files ?? []))}
        disabled={disabled || uploading}
      />
    </>
  )
}
