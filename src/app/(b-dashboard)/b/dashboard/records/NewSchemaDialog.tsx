'use client'

import { useState, useTransition } from 'react'
import { Loader2, X } from 'lucide-react'
import { createClinicalSchema, createPsicanaliseClinicalSchema, createSchema } from '@/lib/actions/prontuario'
import { toast } from '@/lib/toast'
import { RecordFieldError } from './RecordFieldError'
import {
  RECORD_FIELD_IDS,
  useRecordFormErrorFeedback,
} from './record-form-error-feedback'
import { SCHEMA_COLORS, inputClass, labelClass } from './builder/constants'

export type NewSchemaTemplate = 'modular' | 'clinical_saude_ocular' | 'clinical_psicanalise'

export type CreatedSchemaDraft = {
  id: string
  name: string
  description: string | null
  color: string
  template: NewSchemaTemplate
}

interface Props {
  template: NewSchemaTemplate
  onClose: () => void
  onCreated: (draft: CreatedSchemaDraft) => void
  /** Volta ao catálogo de modelos de profissionais (Optometrista, etc.). */
  onBack?: () => void
}

const DIALOG_COPY: Record<
  NewSchemaTemplate,
  { title: string; subtitle: string; namePlaceholder: string; descriptionPlaceholder: string }
> = {
  modular: {
    title: 'Nova ficha customizada',
    subtitle: 'Monte módulos e campos livres no construtor visual.',
    namePlaceholder: 'Ex: Avaliação geral',
    descriptionPlaceholder: 'Quando usar esta ficha?',
  },
  clinical_saude_ocular: {
    title: 'Nova ficha — Optometrista',
    subtitle: 'Defina um nome para esta ficha. As seções são configuradas na próxima etapa.',
    namePlaceholder: 'Ex: Consulta optométrica — adulto',
    descriptionPlaceholder: 'Ex: para optometristas da clínica.',
  },
  clinical_psicanalise: {
    title: 'Nova ficha — Psicanálise',
    subtitle: 'Defina um nome para esta ficha psicanalítica.',
    namePlaceholder: 'Ex: Anamnese psicanalítica — adulto',
    descriptionPlaceholder: 'Ex: para psicanalistas da clínica.',
  },
}

export function NewSchemaDialog({ template, onClose, onCreated, onBack }: Props) {
  const copy = DIALOG_COPY[template]
  const isClinicalSaudeOcular = template === 'clinical_saude_ocular'
  const isClinicalPsicanalise = template === 'clinical_psicanalise'
  const isClinical = isClinicalSaudeOcular || isClinicalPsicanalise
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(
    isClinicalPsicanalise ? '#5B4B8A' : isClinicalSaudeOcular ? '#006B7D' : '#005061',
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const { fieldErrors, generalError, clearFieldError, clearFormErrors } = useRecordFormErrorFeedback(
    { formError },
    { nameFieldId: RECORD_FIELD_IDS.newName },
  )

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    clearFormErrors()
    if (!name.trim()) {
      setFormError('Nome da ficha é obrigatório.')
      return
    }
    setFormError(null)
    startTransition(async () => {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        color,
      }
      const res = isClinicalSaudeOcular
        ? await createClinicalSchema(payload)
        : isClinicalPsicanalise
          ? await createPsicanaliseClinicalSchema(payload)
          : await createSchema(payload)
      if ('error' in res) {
        setFormError(res.error)
        return
      }
      toast.success('Ficha criada!', { description: name.trim() })
      onCreated({
        id: res.id,
        name: name.trim(),
        description: description.trim() || null,
        color,
        template,
      })
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-schema-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-outline-variant/20 p-5">
          <div>
            <h2 id="new-schema-title" className="text-base font-bold text-on-surface">
              {copy.title}
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">{copy.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          {generalError ? (
            <div
              data-ficha-form-error-banner
              className="rounded-xl border border-error/30 bg-error-container/20 px-3 py-2 text-xs text-error"
            >
              {generalError}
            </div>
          ) : null}

          <div>
            <label className={labelClass} htmlFor={RECORD_FIELD_IDS.newName}>
              Nome *
            </label>
            <input
              id={RECORD_FIELD_IDS.newName}
              type="text"
              value={name}
              onChange={e => {
                setName(e.target.value)
                clearFieldError(RECORD_FIELD_IDS.newName)
                setFormError(null)
              }}
              placeholder={copy.namePlaceholder}
              className={inputClass}
              maxLength={120}
              autoFocus
              aria-invalid={!!fieldErrors[RECORD_FIELD_IDS.newName]}
            />
            <RecordFieldError message={fieldErrors[RECORD_FIELD_IDS.newName]} />
          </div>
          <div>
            <label className={labelClass}>Descrição</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder={copy.descriptionPlaceholder}
              className={`${inputClass} h-16 resize-none`}
              maxLength={500}
            />
          </div>
          <div>
            <label className={labelClass}>Cor</label>
            <div className="flex flex-wrap gap-2">
              {SCHEMA_COLORS.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className="h-7 w-7 shrink-0 cursor-pointer rounded-lg border-2"
                  style={{
                    backgroundColor: c,
                    borderColor: color === c ? 'white' : 'transparent',
                    boxShadow: color === c ? `0 0 0 2.5px ${c}` : 'none',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-3 border-t border-outline-variant/20 p-5 sm:flex-row sm:justify-end">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              disabled={pending}
              className="w-full cursor-pointer rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50 sm:mr-auto sm:w-auto"
            >
              Voltar aos modelos
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="w-full cursor-pointer rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50 sm:w-auto"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pending || !name.trim()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-50 sm:w-auto"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {pending ? 'Criando…' : 'Criar e editar'}
          </button>
        </div>
      </form>
    </div>
  )
}
