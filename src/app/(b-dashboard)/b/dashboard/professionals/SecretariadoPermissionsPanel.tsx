'use client'

import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import {
  TEMPLATE_PRESETS,
  SECRETARIADO_PERMISSION_SECTIONS,
  SECRETARIADO_MODULE_META_BY_KEY,
  resolveSecretariadoPermissions,
  computeSecretariadoOverridesDiff,
  configurableSecretariadoModuleKeys,
  type SecretariadoModuleKey,
  type SecretariadoModuleOverrides,
  type SecretariadoPermissions,
  type SecretariadoTemplate,
} from '@/lib/secretariado/permissions'
import { updateSecretariadoPermissions } from '@/lib/actions/professionals'
import { toast } from '@/lib/toast'
import { DashboardToggleSwitch } from '@/components/dashboard/shared/DashboardToggleSwitch'
import { CalendarClock, RotateCcw } from 'lucide-react'

const PERMISSIONS_AUTOSAVE_SCOPE = 'gestao-secretariado-permissions'

const TEMPLATE_OPTIONS: { value: SecretariadoTemplate; label: string; hint: string }[] = [
  {
    value: 'recepcao',
    label: 'Recepção',
    hint: 'Agenda, check-in e solicitações no painel secretariado.',
  },
  {
    value: 'master',
    label: 'Master',
    hint: 'Operação ampliada + gestão assistida de grades e serviços.',
  },
  {
    value: 'admin',
    label: 'Admin',
    hint: 'Quase dono: estrutura, integrações e prontuários (sem billing nem zona de perigo).',
  },
]

type Props = {
  professionalId: string
  initialTemplate: SecretariadoTemplate
  initialOverrides: SecretariadoModuleOverrides
  onSaved?: (template: SecretariadoTemplate, overrides: SecretariadoModuleOverrides) => void
  /** Dentro do passo 2 do formulário de gestão — sem card externo duplicado. */
  embedded?: boolean
}

export function SecretariadoPermissionsPanel({
  professionalId,
  initialTemplate,
  initialOverrides,
  onSaved,
  embedded = false,
}: Props) {
  const [template, setTemplate] = useState<SecretariadoTemplate>(initialTemplate)
  const [overrides, setOverrides] = useState<SecretariadoModuleOverrides>(initialOverrides)
  const [pending, startTransition] = useTransition()
  const savedRef = useRef({ template: initialTemplate, overrides: initialOverrides })

  useEffect(() => {
    setTemplate(initialTemplate)
    setOverrides(initialOverrides)
    savedRef.current = { template: initialTemplate, overrides: initialOverrides }
  }, [initialTemplate, initialOverrides, professionalId])

  useEffect(() => {
    return () => {
      toast.dismissAutosave(PERMISSIONS_AUTOSAVE_SCOPE)
    }
  }, [])

  const effective = useMemo(
    () => resolveSecretariadoPermissions(template, overrides),
    [template, overrides],
  )

  const preset = TEMPLATE_PRESETS[template]

  const overrideCount = Object.keys(overrides).length
  const activeCount = useMemo(
    () => configurableSecretariadoModuleKeys().filter((key) => effective[key]).length,
    [effective],
  )

  function persist(nextTemplate: SecretariadoTemplate, nextOverrides: SecretariadoModuleOverrides) {
    toast.autosaveLoading(PERMISSIONS_AUTOSAVE_SCOPE)
    startTransition(async () => {
      const res = await updateSecretariadoPermissions(professionalId, nextTemplate, nextOverrides)
      if ('error' in res) {
        setTemplate(savedRef.current.template)
        setOverrides(savedRef.current.overrides)
        toast.autosaveError(res.error, PERMISSIONS_AUTOSAVE_SCOPE)
        return
      }
      savedRef.current = { template: nextTemplate, overrides: nextOverrides }
      toast.autosaved(undefined, PERMISSIONS_AUTOSAVE_SCOPE)
      onSaved?.(nextTemplate, nextOverrides)
    })
  }

  function toggleModule(key: SecretariadoModuleKey) {
    if (pending) return
    const nextEffective = { ...effective, [key]: !effective[key] }
    const nextOverrides = computeSecretariadoOverridesDiff(template, nextEffective)
    setOverrides(nextOverrides)
    persist(template, nextOverrides)
  }

  function handleTemplateChange(next: SecretariadoTemplate) {
    if (pending || next === template) return
    setTemplate(next)
    setOverrides({})
    persist(next, {})
  }

  function handleRestorePreset() {
    if (pending || overrideCount === 0) return
    setOverrides({})
    persist(template, {})
  }

  const content = (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80 mb-2">
          2.1 · Atalhos de perfil
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {TEMPLATE_OPTIONS.map((opt) => {
            const active = template === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                disabled={pending}
                onClick={() => handleTemplateChange(opt.value)}
                className={`cursor-pointer rounded-xl border px-3 py-3 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  active
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'border-outline-variant/30 hover:border-primary/40'
                }`}
              >
                <span className="block text-sm font-semibold text-on-surface">{opt.label}</span>
                <span className="mt-1 block text-[11px] leading-snug text-on-surface-variant">{opt.hint}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-[11px] text-on-surface-variant">
          Trocar o atalho restaura os padrões daquele perfil e salva na hora.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-outline-variant/20 py-3">
        <p className="text-xs text-on-surface-variant">
          <span className="font-semibold text-on-surface">{activeCount}</span> módulos ativos
          {overrideCount > 0 ? (
            <>
              {' '}
              ·{' '}
              <span className="font-semibold text-primary">{overrideCount}</span> personalizaç
              {overrideCount !== 1 ? 'ões' : 'ão'} em relação ao atalho{' '}
              {TEMPLATE_OPTIONS.find((t) => t.value === template)?.label}
            </>
          ) : null}
        </p>
        {overrideCount > 0 ? (
          <button
            type="button"
            disabled={pending}
            onClick={handleRestorePreset}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar padrão do atalho
          </button>
        ) : null}
      </div>

      <div className="space-y-5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80">
          2.2 · Módulos por área
        </p>

        {SECRETARIADO_PERMISSION_SECTIONS.map((section, sectionIndex) => (
          <section
            key={section.id}
            className={
              section.highlight
                ? 'rounded-2xl border border-primary/25 bg-primary/[0.04] p-3 sm:p-4 space-y-3'
                : 'rounded-xl border border-outline-variant/25 bg-surface-container-low/40 p-3 sm:p-4 space-y-3'
            }
          >
            <div className="flex items-start gap-3">
              {section.highlight ? (
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                  <CalendarClock className="h-4 w-4" aria-hidden />
                </span>
              ) : (
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-[11px] font-bold text-on-surface-variant">
                  {sectionIndex + 1}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-on-surface">{section.title}</h3>
                {section.description ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">{section.description}</p>
                ) : null}
              </div>
            </div>

            <ul className="space-y-2">
              {section.keys.map((key) => {
                const meta = SECRETARIADO_MODULE_META_BY_KEY[key]
                if (!meta) return null
                const enabled = effective[key]
                const presetOn = preset[key]
                const customized = overrides[key] !== undefined && overrides[key] !== presetOn
                const templateLabel = TEMPLATE_OPTIONS.find((t) => t.value === template)?.label ?? template

                return (
                  <li
                    key={key}
                    className={`rounded-xl border px-3 py-2.5 ${
                      section.highlight
                        ? 'border-primary/15 bg-surface-container-lowest/80'
                        : 'border-outline-variant/20 bg-surface-container-lowest/60'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-on-surface">{meta.label}</p>
                        <p className="text-[11px] leading-snug text-on-surface-variant">{meta.description}</p>
                        {customized ? (
                          <p className="mt-1 text-[10px] font-semibold text-primary">
                            {enabled
                              ? `Ligado manualmente (atalho ${templateLabel} desliga)`
                              : `Desligado manualmente (atalho ${templateLabel} liga)`}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-2">
                        <span
                          className={`text-[10px] font-bold ${enabled ? 'text-primary' : 'text-on-surface-variant'}`}
                        >
                          {enabled ? 'Ativo' : 'Inativo'}
                        </span>
                        <DashboardToggleSwitch
                          enabled={enabled}
                          onChange={() => toggleModule(key)}
                          isPending={pending}
                          label={`${meta.label} — ${enabled ? 'desativar' : 'ativar'}`}
                          size="sm"
                        />
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )

  if (embedded) return content

  return (
    <div className="mb-6 rounded-2xl border border-outline-variant/30 bg-surface-container-low/80 p-4 space-y-5 sm:p-5">
      <div>
        <p className="text-sm font-semibold text-on-surface">Perfil de permissões</p>
        <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
          Escolha um atalho e ajuste cada módulo manualmente. Cada alteração é salva automaticamente.
        </p>
      </div>
      {content}
    </div>
  )
}
