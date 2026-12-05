'use client'

import { BadgeCheck } from 'lucide-react'
import {
  getProfessionRegistryConfig,
  PROFESSIONAL_REGISTRY_MAX_LENGTH,
} from '@/lib/constants/profession-registry'
import { ProfessionalFieldError } from '@/app/(b-dashboard)/b/dashboard/professionals/ProfessionalFieldError'

type Props = {
  idPrefix: string
  profession: string
  defaultValue?: string | null
  inputClassName: string
  fieldLabelClass: string
  fieldHintClass: string
  error?: string | null
}

export function ProfessionalRegistryField({
  idPrefix,
  profession,
  defaultValue,
  inputClassName,
  fieldLabelClass,
  fieldHintClass,
  error,
}: Props) {
  const config = getProfessionRegistryConfig(profession)
  if (!config) return null

  const inputId = `${idPrefix}-professional-registry`

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <BadgeCheck className="h-4 w-4 shrink-0 text-primary/80" aria-hidden />
        <label htmlFor={inputId} className={fieldLabelClass + ' mb-0'}>
          {config.fieldLabel}
        </label>
        <span className="rounded-full border border-outline-variant/40 bg-surface-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
          {config.councilShort}
        </span>
        <span className="text-xs font-medium text-on-surface-variant/70">(opcional)</span>
      </div>
      <p className={`${fieldHintClass} mb-2`}>{config.hint}</p>
      <input
        id={inputId}
        name="professional_registry"
        type="text"
        defaultValue={defaultValue ?? ''}
        placeholder={config.placeholder}
        className={inputClassName}
        autoComplete="off"
        maxLength={PROFESSIONAL_REGISTRY_MAX_LENGTH}
        aria-invalid={error ? true : undefined}
      />
      <ProfessionalFieldError message={error} />
    </div>
  )
}
