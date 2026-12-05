'use client'

import { ChevronDown, Quote, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  PUBLIC_DESCRIPTION_MAX_LENGTH,
  publicDescriptionToParagraphs,
} from '@/lib/public-description-paragraphs'
import { ProfessionalFieldError } from './ProfessionalFieldError'

const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-surface-container-high dark:bg-surface-container-high text-on-surface dark:text-on-surface placeholder-on-surface-variant/40 dark:placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-surface-container-lowest dark:focus:bg-surface-container-lowest transition text-sm'

interface Props {
  id: string
  value: string
  onChange: (next: string) => void
  name?: string
  error?: string | null
}

export function PublicDescriptionPatientField({
  id,
  value,
  onChange,
  name = 'public_description',
  error,
}: Props) {
  const [previewOpen, setPreviewOpen] = useState(true)
  const paragraphs = useMemo(() => publicDescriptionToParagraphs(value), [value])
  const len = value.length
  const softWarn = len > 3500

  return (
    <div className="rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/[0.06] via-transparent to-secondary/[0.04] p-4 shadow-sm dark:from-primary/10 dark:to-secondary/5 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <Quote className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <label htmlFor={id} className="block text-sm font-bold text-on-surface dark:text-on-surface">
              Descrição para o paciente
              <span className="ml-1.5 text-xs font-semibold normal-case text-on-surface-variant">(opcional)</span>
            </label>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-on-surface-variant/85 dark:text-on-surface-variant/85">
              <Sparkles className="h-3 w-3 shrink-0 text-primary/80" aria-hidden />
              Exibida no botão «Ver perfil» na página de agendamento.
            </p>
          </div>
        </div>
        <span
          className={`tabular-nums text-xs font-semibold ${softWarn ? 'text-amber-700 dark:text-amber-300' : 'text-on-surface-variant'}`}
          aria-live="polite"
        >
          {len.toLocaleString('pt-BR')} / {PUBLIC_DESCRIPTION_MAX_LENGTH.toLocaleString('pt-BR')}
        </span>
      </div>

      <textarea
        id={id}
        name={name}
        rows={5}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={
          'Ex.: Olá! Sou focado em conforto e explicação clara em cada etapa.\n\n' +
          'Atendo adultos e crianças; agende com tranquilidade.'
        }
        className={`${inputClass} min-h-[7.5rem] resize-y leading-relaxed shadow-inner ring-1 ring-inset ring-outline-variant/15`}
        maxLength={PUBLIC_DESCRIPTION_MAX_LENGTH}
        aria-describedby={`${id}-hints`}
        aria-invalid={error ? true : undefined}
      />
      <ProfessionalFieldError message={error} />

      <div id={`${id}-hints`} className="mt-2 space-y-1 text-[11px] leading-snug text-on-surface-variant/80 dark:text-on-surface-variant/80">
        <p>
          <strong className="font-semibold text-on-surface-variant">Dica:</strong> pule uma linha entre blocos para
          separar parágrafos (como no exemplo do placeholder). O paciente vê o mesmo formato no perfil.
        </p>
      </div>

      <button
        type="button"
        onClick={() => setPreviewOpen((o) => !o)}
        className="mt-4 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-outline-variant/25 bg-surface-container-lowest/80 px-3 py-2.5 text-left text-xs font-semibold text-on-surface transition hover:bg-surface-container-high/80 dark:bg-surface-container-lowest/60 dark:hover:bg-surface-container-high/50"
        aria-expanded={previewOpen}
        aria-controls={`${id}-preview`}
      >
        <span className="flex items-center gap-2">
          <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
            Prévia ao vivo
          </span>
          <span className="text-on-surface-variant">Como aparece no perfil público</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform ${previewOpen ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      {previewOpen ? (
        <div
          id={`${id}-preview`}
          className="mt-2 rounded-xl border border-outline-variant/20 bg-surface-container-high/35 p-4 dark:bg-surface-container-high/20"
        >
          {paragraphs.length > 0 ? (
            <div className="space-y-2.5 border-l-2 border-primary/35 pl-3">
              {paragraphs.map((p, i) => (
                <p key={i} className="text-[13px] leading-relaxed text-on-surface [text-wrap:pretty]">
                  {p}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-center text-[13px] italic text-on-surface-variant/70">
              Digite acima para ver a prévia dos parágrafos aqui.
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
