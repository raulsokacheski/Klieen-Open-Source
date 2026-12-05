'use client'

import { useMemo, useState, useTransition } from 'react'
import { ArrowLeft, Loader2, Save } from 'lucide-react'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { saveClinicalSchemaConfig } from '@/lib/actions/prontuario'
import { inputClass, labelClass, SCHEMA_COLORS } from './builder/constants'
import { ClinicalSchemaConfigPreview } from '@/app/(b-dashboard)/b/dashboard/records/ClinicalSchemaConfigPreview'
import { CLINICAL_RECORD_SECTION_IDS } from '@/lib/clinical-documents/types/clinical-record'
import { defaultOphthalmicExamSections } from '@/lib/clinical-documents/types/ophthalmic-exam'
import { CLINICAL_SECTION_LABELS } from '@/lib/clinical-documents/clinical-section-labels'
import {
  countActiveClinicalSections,
  defaultClinicalSchemaConfig,
  normalizeClinicalSchemaConfig,
  type ClinicalSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'
import { toast } from '@/lib/toast'

type Props = {
  schema: ProntuarioSchema
  defaultPaperSize: PaperSize
  onSaved: () => void
  onCancel: () => void
}

function SectionToggle({
  label,
  enabled,
  onChange,
}: {
  label: string
  enabled: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_4.75rem_3rem] items-center gap-x-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 py-2.5">
      <span className="min-w-0 text-sm leading-snug text-on-surface">{label}</span>
      <span className="text-right text-xs font-medium text-on-surface-variant">
        {enabled ? 'Ativado' : 'Desativado'}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={`${enabled ? 'Desativar' : 'Ativar'} ${label}`}
        onClick={() => onChange(!enabled)}
        className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          enabled ? 'bg-primary' : 'bg-surface-container-highest'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
            enabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </label>
  )
}

export function ClinicalSchemaConfigPanel({
  schema,
  defaultPaperSize,
  onSaved,
  onCancel,
}: Props) {
  const initial = schema.clinical_config ?? defaultClinicalSchemaConfig()
  const [config, setConfig] = useState<ClinicalSchemaConfig>(() =>
    normalizeClinicalSchemaConfig(initial),
  )
  const [name, setName] = useState(schema.name)
  const [description, setDescription] = useState(schema.description ?? '')
  const [color, setColor] = useState(schema.color || '#006B7D')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const stats = useMemo(() => countActiveClinicalSections(config), [config])

  const setMainSection = (id: (typeof CLINICAL_RECORD_SECTION_IDS)[number], enabled: boolean) => {
    setConfig(prev => {
      const sections = { ...prev.sections, [id]: enabled }
      let ophthalmicExamSections = prev.ophthalmicExamSections
      if (id === 'ophthalmicExam') {
        ophthalmicExamSections = enabled
          ? defaultOphthalmicExamSections()
          : Object.fromEntries(
              Object.keys(defaultOphthalmicExamSections()).map(k => [k, false]),
            ) as typeof ophthalmicExamSections
      }
      return normalizeClinicalSchemaConfig({
        sections,
        ophthalmicExamSections,
      })
    })
  }

  const handleSave = () => {
    setError(null)
    if (!name.trim()) {
      setError('Nome da ficha é obrigatório.')
      return
    }
    const normalized = normalizeClinicalSchemaConfig(config)
    startTransition(async () => {
      const res = await saveClinicalSchemaConfig(schema.id, normalized, {
        name: name.trim(),
        description: description.trim() || null,
        color,
      })
      if (res.error) {
        setError(res.error)
        return
      }
      toast.success('Configuração salva', { description: name.trim() })
      onSaved()
    })
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-on-surface"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar à lista
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={pending}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar configuração
        </button>
      </div>

      <header className="rounded-2xl border border-primary/15 bg-primary/[0.04] p-5 space-y-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary/70">
            Ficha de profissionais — Optometrista
          </p>
          <p className="mt-2 text-sm text-on-surface-variant">
            Defina o nome e quais seções aparecem na consulta. O profissional preenche apenas o
            que estiver ativado — não pode alterar na sessão.
          </p>
          <p className="mt-2 text-xs font-medium text-on-surface-variant">
            {stats.main} de {stats.mainTotal} seções ativas
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="clinical-schema-name">
              Nome da ficha *
            </label>
            <input
              id="clinical-schema-name"
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ex: Consulta optométrica — infantil"
              className={inputClass}
              maxLength={120}
            />
          </div>
          <div className="sm:col-span-2">
            <p className={labelClass}>Marca nos documentos</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  { value: 'professional' as const, label: 'Profissional (logo e identidade)' },
                  { value: 'clinic' as const, label: 'Clínica (logo da clínica + nome/registro do prof.)' },
                ] as const
              ).map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() =>
                    setConfig(prev =>
                      normalizeClinicalSchemaConfig({
                        ...prev,
                        documentIssuerMode: option.value,
                      }),
                    )
                  }
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    (config.documentIssuerMode ?? 'professional') === option.value
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-outline-variant/40 text-on-surface-variant hover:border-primary/30'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="clinical-schema-description">
              Descrição
            </label>
            <textarea
              id="clinical-schema-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Quando usar esta ficha? Ex: para ortoptistas."
              className={`${inputClass} h-16 resize-none`}
              maxLength={500}
            />
          </div>
          <div>
            <label className={labelClass}>Cor na lista</label>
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
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      {error ? (
        <p className="rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-sm text-error">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start">
        <section className="flex w-full flex-col gap-2 xl:w-[22rem]">
          <h2 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Seções da ficha
          </h2>
          {CLINICAL_RECORD_SECTION_IDS.map(id => (
            <SectionToggle
              key={id}
              label={CLINICAL_SECTION_LABELS[id]}
              enabled={config.sections[id]}
              onChange={enabled => setMainSection(id, enabled)}
            />
          ))}
        </section>

        <ClinicalSchemaConfigPreview config={config} defaultPaperSize={defaultPaperSize} />
      </div>
    </div>
  )
}
