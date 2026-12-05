'use client'

import { useState, useTransition } from 'react'
import { CheckCircle2, FileText, Receipt } from 'lucide-react'
import { saveClinicalDocumentSettings } from '@/lib/actions/clinical-document-settings'
import type { ClinicalDocumentSettingsView } from '@/lib/actions/clinical-document-settings'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'
import type { ClinicalReceiptIssuerMode } from '@/lib/clinical-documents/types/specialty-context'
import type { SpecialtyDeclarationTexts } from '@/lib/clinical-documents/defaults/declaration-defaults'

function ToggleSwitch({
  enabled,
  onChange,
  isPending,
  label,
}: {
  enabled: boolean
  onChange: () => void
  isPending: boolean
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={isPending}
      aria-checked={enabled}
      role="switch"
      aria-label={label}
      className={[
        'relative inline-flex h-7 w-14 items-center rounded-full transition-colors shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        isPending ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
        enabled ? 'bg-primary' : 'bg-surface-container-highest',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
          enabled ? 'translate-x-8' : 'translate-x-1',
        ].join(' ')}
      />
    </button>
  )
}

function DeclarationTextsFields({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value: SpecialtyDeclarationTexts
  onChange: (next: SpecialtyDeclarationTexts) => void
  disabled: boolean
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low/40 p-4">
      <p className="text-sm font-bold text-on-surface">{label}</p>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-on-surface-variant">Título</span>
        <input
          type="text"
          value={value.title}
          disabled={disabled}
          onChange={e => onChange({ ...value, title: e.target.value })}
          className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 text-sm"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-on-surface-variant">Texto da declaração</span>
        <textarea
          value={value.declarationText}
          disabled={disabled}
          rows={4}
          onChange={e => onChange({ ...value, declarationText: e.target.value })}
          className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 text-sm resize-y min-h-[96px]"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-on-surface-variant">Texto de comparecimento</span>
        <textarea
          value={value.attendanceText}
          disabled={disabled}
          rows={3}
          onChange={e => onChange({ ...value, attendanceText: e.target.value })}
          className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 text-sm resize-y min-h-[80px]"
        />
      </label>
    </div>
  )
}

export function ClinicalDocumentSettingsForm({
  businessId,
  initial,
  readOnly,
}: {
  businessId: string
  initial: ClinicalDocumentSettingsView
  readOnly: boolean
}) {
  const [receiptIssuerMode, setReceiptIssuerMode] = useState<ClinicalReceiptIssuerMode>(
    initial.receiptIssuerMode,
  )
  const [defaultPaperSize, setDefaultPaperSize] = useState<PaperSize>(initial.defaultPaperSize)
  const [optometria, setOptometria] = useState(initial.optometria)
  const [oftalmologia, setOftalmologia] = useState(initial.oftalmologia)
  const [psicanalise, setPsicanalise] = useState(initial.psicanalise)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  const clinicIssuer = receiptIssuerMode === 'clinic'

  const onSave = () => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const res = await saveClinicalDocumentSettings(businessId, {
        receiptIssuerMode,
        defaultPaperSize,
        optometria,
        oftalmologia,
        psicanalise,
      })
      if (res.error) {
        setError(res.error)
        return
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    })
  }

  return (
    <div className="divide-y divide-outline-variant/20">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between px-4 py-4 sm:px-6 hover:bg-surface-container-low/40 transition-colors group">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-surface-container shrink-0 text-on-surface-variant group-hover:bg-surface-container-high transition-colors mt-0.5">
            <Receipt className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface leading-tight">Emissor do recibo</p>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Escolha se o recibo usa os dados do profissional ou da clínica (negócio).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-medium text-on-surface-variant">
            {clinicIssuer ? 'Clínica' : 'Profissional'}
          </span>
          <ToggleSwitch
            enabled={clinicIssuer}
            isPending={pending || readOnly}
            label="Emitir recibo em nome da clínica"
            onChange={() =>
              setReceiptIssuerMode(clinicIssuer ? 'professional' : 'clinic')
            }
          />
        </div>
      </div>

      <div className="px-4 py-4 sm:px-6 space-y-2">
        <label className="block space-y-1 max-w-xs">
          <span className="text-sm font-semibold text-on-surface">Tamanho padrão do papel</span>
          <select
            value={defaultPaperSize}
            disabled={pending || readOnly}
            onChange={e => setDefaultPaperSize(e.target.value as PaperSize)}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 text-sm cursor-pointer"
          >
            <option value="a4">A4</option>
            <option value="a5">A5</option>
          </select>
        </label>
      </div>

      <div className="px-4 py-4 sm:px-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-bold text-on-surface">Textos padrão de declaração</h3>
        </div>
        <DeclarationTextsFields
          label="Optometria"
          value={optometria}
          onChange={setOptometria}
          disabled={pending || readOnly}
        />
        <DeclarationTextsFields
          label="Oftalmologia"
          value={oftalmologia}
          onChange={setOftalmologia}
          disabled={pending || readOnly}
        />
        <DeclarationTextsFields
          label="Psicanálise"
          value={psicanalise}
          onChange={setPsicanalise}
          disabled={pending || readOnly}
        />
      </div>

      <div className="px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-[20px]">
          {error ? <p className="text-xs text-error">{error}</p> : null}
          {saved ? (
            <p className="text-xs text-primary flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Configurações salvas
            </p>
          ) : null}
        </div>
        <button
          type="button"
          disabled={pending || readOnly}
          onClick={onSave}
          className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {pending ? 'Salvando…' : 'Salvar configurações'}
        </button>
      </div>
    </div>
  )
}
