'use client'

import { AlertCircle, Check, Loader2, Save } from 'lucide-react'
import { FORM_FIELD_INPUT_CLASS, FORM_FIELD_LABEL_CLASS } from '@/lib/prontuario/form-fields'

export function ModuleInstructionsBanner({ text }: { text: string }) {
  if (!text) return null
  return (
    <p className="rounded-xl border border-primary/15 bg-primary/5 px-3 py-2.5 text-sm leading-relaxed text-on-surface-variant">
      {text}
    </p>
  )
}

export function ProntuarioErrorAlert({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-1.5 rounded-xl border border-error/25 bg-error-container/15 px-3 py-2 text-xs text-error">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      {message}
    </div>
  )
}

export function ProntuarioSaveBar({
  label = 'Salvar',
  savedLabel = 'Salvo',
  savingLabel = 'Salvando…',
  isSaving,
  saved,
  disabled,
  onSave,
}: {
  label?: string
  savedLabel?: string
  savingLabel?: string
  isSaving: boolean
  saved: boolean
  disabled?: boolean
  onSave: () => void
}) {
  return (
    <div className="flex justify-end border-t border-outline-variant/15 pt-3">
      <button
        type="button"
        disabled={disabled || isSaving}
        onClick={onSave}
        className="flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {saved ? (
          <>
            <Check className="h-3.5 w-3.5" /> {savedLabel}
          </>
        ) : isSaving ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> {savingLabel}
          </>
        ) : (
          <>
            <Save className="h-3.5 w-3.5" /> {label}
          </>
        )}
      </button>
    </div>
  )
}

export const prontuarioInputClass = FORM_FIELD_INPUT_CLASS
export const prontuarioLabelClass = FORM_FIELD_LABEL_CLASS
