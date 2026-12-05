'use client'

import { Briefcase, Target, User } from 'lucide-react'
import { ProfessionPresetField } from '@/components/ProfessionPresetField'
import { ProfessionalRegistryField } from '@/components/ProfessionalRegistryField'
import { ProfessionalFieldError } from './ProfessionalFieldError'
import {
  fieldHintClass,
  fieldLabelClass,
  inputClass,
  sectionPrimaryClass,
} from './professional-form-shared'

type Props = {
  /** Prefixo estável para ids (`edit-abc`, `new`, etc.). */
  idPrefix: string
  nameDefault?: string
  professionDefault?: string | null
  professionalRegistryDefault?: string | null
  practiceAreasDefault?: string[]
  professionDraft: string
  onProfessionDraftChange: (resolved: string) => void
  fieldErrors?: Record<string, string>
  onNameInput?: () => void
}

export function ProfessionalFormIdentitySection({
  idPrefix,
  nameDefault = '',
  professionDefault,
  professionalRegistryDefault,
  practiceAreasDefault = [],
  professionDraft,
  onProfessionDraftChange,
  fieldErrors = {},
  onNameInput,
}: Props) {
  const nameId = `${idPrefix}-name`
  const registryId = `${idPrefix}-professional-registry`

  return (
    <section className={sectionPrimaryClass}>
      <div className="mb-5 flex items-start gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary"
          aria-hidden
        >
          <User className="h-5 w-5" />
        </span>
        <div>
          <h4 className="text-base font-bold text-on-surface">Identidade do profissional</h4>
          <p className="mt-0.5 text-sm leading-relaxed text-on-surface-variant">
            Nome e especialidade aparecem na agenda pública e nos cards da equipe.
          </p>
        </div>
      </div>

      <div className="space-y-5">
        <div>
          <label htmlFor={nameId} className={fieldLabelClass}>
            Nome completo
            <span className="ml-1 text-error" aria-hidden>
              *
            </span>
          </label>
          <p className={`${fieldHintClass} mb-2`}>
            Como o paciente verá na página de agendamento — ex.: Dr. Maria Silva ou Dra. Ana Costa.
          </p>
          <input
            id={nameId}
            name="name"
            type="text"
            required
            defaultValue={nameDefault}
            placeholder="Dr. João Silva"
            className={inputClass}
            autoComplete="name"
            maxLength={120}
            onInput={onNameInput}
            aria-invalid={fieldErrors[nameId] ? true : undefined}
          />
          <ProfessionalFieldError message={fieldErrors[nameId]} />
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2">
            <Briefcase className="h-4 w-4 shrink-0 text-primary/80" aria-hidden />
            <span className={fieldLabelClass + ' mb-0'}>Profissão</span>
            <span className="text-xs font-medium text-on-surface-variant/70">(opcional)</span>
          </div>
          <p className={`${fieldHintClass} mb-2`}>
            Selecione na lista ou escolha &quot;Outra&quot; para digitar.
          </p>
          <ProfessionPresetField
            defaultValue={professionDefault}
            label="Profissão"
            showLabel={false}
            labelClassName={fieldLabelClass}
            selectClassName={inputClass}
            otherInputClassName={inputClass}
            emptyOptionLabel="Selecione a profissão…"
            selectId={`${idPrefix}-profession`}
            otherPlaceholder="Digite a profissão"
            onResolvedProfessionChange={onProfessionDraftChange}
          />
        </div>

        <ProfessionalRegistryField
          key={`${idPrefix}-registry-${professionDraft}`}
          idPrefix={idPrefix}
          profession={professionDraft}
          defaultValue={professionalRegistryDefault}
          inputClassName={inputClass}
          fieldLabelClass={fieldLabelClass}
          fieldHintClass={fieldHintClass}
          error={fieldErrors[registryId]}
        />

        <div aria-disabled="true">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-primary/80" aria-hidden />
            <span className={fieldLabelClass + ' mb-0'}>Áreas de atuação</span>
            <span className="text-xs font-medium text-on-surface-variant/70">(opcional)</span>
            <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-surface-container text-outline border border-outline-variant/40">
              Em breve
            </span>
          </div>
          <p className={`${fieldHintClass} mb-3`}>
            Em breve você poderá informar as áreas que este profissional atende na agenda pública.
          </p>
          <div className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest/60 p-4 opacity-60 pointer-events-none select-none dark:bg-surface-container-lowest/30">
            {practiceAreasDefault.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {practiceAreasDefault.map((area) => (
                  <span
                    key={area}
                    className="inline-flex max-w-full items-center rounded-lg border border-outline-variant/60 bg-surface-container-high px-2 py-0.5 text-xs text-on-surface"
                  >
                    <span className="min-w-0 truncate">{area}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant">Indisponível no momento.</p>
            )}
          </div>
          {practiceAreasDefault.map((v, i) => (
            <input type="hidden" name="practice_areas" value={v} key={`${v}-${i}`} readOnly />
          ))}
        </div>
      </div>
    </section>
  )
}
