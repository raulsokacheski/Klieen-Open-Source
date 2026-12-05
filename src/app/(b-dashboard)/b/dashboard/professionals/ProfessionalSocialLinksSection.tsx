'use client'

import type { ComponentType } from 'react'
import { Facebook, Instagram, Linkedin, Share2 } from 'lucide-react'
import {
  fieldHintClass,
  fieldLabelClass,
  inputClass,
  sectionSecondaryClass,
} from './professional-form-shared'
import { ProfessionalFieldError } from './ProfessionalFieldError'

type Props = {
  idPrefix: string
  instagramDefault?: string | null
  facebookDefault?: string | null
  linkedinDefault?: string | null
  fieldErrors?: Record<string, string>
}

function SocialInput({
  id,
  name,
  label,
  placeholder,
  defaultValue,
  icon: Icon,
  error,
}: {
  id: string
  name: 'instagram' | 'facebook' | 'linkedin'
  label: string
  placeholder: string
  defaultValue?: string | null
  icon: ComponentType<{ className?: string }>
  error?: string
}) {
  return (
    <div>
      <label htmlFor={id} className={fieldLabelClass}>
        {label}
        <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
      </label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/50" aria-hidden />
        <input
          id={id}
          name={name}
          type="text"
          defaultValue={defaultValue ?? ''}
          placeholder={placeholder}
          className={inputClass + ' pl-10'}
          autoComplete="off"
          inputMode="url"
          aria-invalid={error ? true : undefined}
        />
      </div>
      <ProfessionalFieldError message={error} />
    </div>
  )
}

export function ProfessionalSocialLinksSection({
  idPrefix,
  instagramDefault,
  facebookDefault,
  linkedinDefault,
  fieldErrors = {},
}: Props) {
  return (
    <section className={sectionSecondaryClass}>
      <fieldset className="min-w-0 space-y-5">
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary"
            aria-hidden
          >
            <Share2 className="h-5 w-5" />
          </span>
          <div>
            <h4 className="text-base font-bold text-on-surface">Redes sociais públicas</h4>
            <p className="mt-0.5 text-sm leading-relaxed text-on-surface-variant">
              Esses links aparecem na landing page, junto com a apresentação do profissional.
            </p>
          </div>
        </div>

        <p className={fieldHintClass}>
          Instagram aceita `@usuario`, `usuario` ou URL. Facebook e LinkedIn podem ser URL completa ou domínio,
          como `facebook.com/sua-pagina` e `linkedin.com/in/seu-nome`.
        </p>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SocialInput
            id={`${idPrefix}-instagram`}
            name="instagram"
            label="Instagram"
            placeholder="@drasilva"
            defaultValue={instagramDefault}
            icon={Instagram}
            error={fieldErrors[`${idPrefix}-instagram`]}
          />
          <SocialInput
            id={`${idPrefix}-facebook`}
            name="facebook"
            label="Facebook"
            placeholder="facebook.com/sua-pagina"
            defaultValue={facebookDefault}
            icon={Facebook}
            error={fieldErrors[`${idPrefix}-facebook`]}
          />
          <SocialInput
            id={`${idPrefix}-linkedin`}
            name="linkedin"
            label="LinkedIn"
            placeholder="linkedin.com/in/seu-nome"
            defaultValue={linkedinDefault}
            icon={Linkedin}
            error={fieldErrors[`${idPrefix}-linkedin`]}
          />
        </div>
      </fieldset>
    </section>
  )
}
