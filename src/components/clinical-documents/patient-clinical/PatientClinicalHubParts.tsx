'use client'

import { FilePenLine, Pill, Plus, Receipt, ScrollText, ShieldCheck } from 'lucide-react'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import {
  canCreateClinicalDocumentType,
  canEditClinicalFicha,
  type ClinicalDocumentAccessMode,
  type ClinicalDocumentAccessOptions,
} from '@/lib/clinical-documents/clinical-document-access'
import {
  isPsicanaliseSchemaKind,
  specialtyFromSchemaKind,
  supportsClinicalPrescription,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  normalizeClinicalSchemaConfig,
  normalizePsicanaliseSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import type { DeclarationVariant } from '@/lib/clinical-documents/types/declaration'
import type { ClinicalDocumentType, ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'

/**
 * A listagem de documentos por consulta (accordion) vive em
 * `ClinicalTimelineAccordion.tsx`. Este arquivo mantém só a barra de ações
 * de novo documento/ficha.
 */
type PatientClinicalActionBarProps = {
  accessMode: ClinicalDocumentAccessMode
  prescriptionAccess: ClinicalDocumentAccessOptions
  schemas: ProntuarioSchema[]
  onNewFicha: (input: {
    schemaId: string
    specialty: ClinicalSpecialtyContext
    schemaClinicalConfig: ProntuarioSchema['clinical_config']
    documentIssuerMode: 'professional' | 'clinic'
  }) => void
  onNewDocument: (
    type: ClinicalDocumentType,
    specialty?: ClinicalSpecialtyContext,
    options?: { declarationVariant?: DeclarationVariant },
  ) => void
}

const DOC_BTN =
  'inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/50 bg-surface px-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container active:scale-[0.98] sm:h-10 sm:w-auto sm:justify-start sm:rounded-lg sm:active:scale-100'

export function PatientClinicalActionBar({
  accessMode,
  prescriptionAccess,
  schemas,
  onNewFicha,
  onNewDocument,
}: PatientClinicalActionBarProps) {
  const canAddFicha = canEditClinicalFicha(accessMode) && schemas.length > 0
  const primarySchema = schemas[0] ?? null

  const startNewFicha = (schema: ProntuarioSchema) => {
    const specialty = specialtyFromSchemaKind(schema.schema_kind)
    if (!specialty) return
    const issuerMode = isPsicanaliseSchemaKind(schema.schema_kind)
      ? normalizePsicanaliseSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
        'professional'
      : normalizeClinicalSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
        'professional'
    onNewFicha({
      schemaId: schema.id,
      specialty,
      schemaClinicalConfig: schema.clinical_config,
      documentIssuerMode: issuerMode,
    })
  }

  if (!canAddFicha && schemas.length === 0) {
    return (
      <p className="text-xs text-on-surface-variant">
        Nenhuma ficha clínica ativa para este profissional. Ative em Fichas e libere na gestão.
      </p>
    )
  }

  if (!primarySchema) return null

  const specialty = specialtyFromSchemaKind(primarySchema.schema_kind)
  if (!specialty) return null

  const isPsicanalise = isPsicanaliseSchemaKind(primarySchema.schema_kind)
  const showPrescription = supportsClinicalPrescription(primarySchema.schema_kind)
  const canAddPrescription =
    showPrescription &&
    canCreateClinicalDocumentType(accessMode, 'prescription', prescriptionAccess)
  const canAddDeclaration = canCreateClinicalDocumentType(accessMode, 'declaration')
  const canAddTermo = canAddDeclaration && !isPsicanalise
  const canAddReceipt = canCreateClinicalDocumentType(accessMode, 'receipt')
  const modelLabel = isPsicanalise ? 'Psicanálise' : 'Optometria'

  const extraFichas =
    canAddFicha && schemas.length > 1
      ? schemas.slice(1).filter((schema) => specialtyFromSchemaKind(schema.schema_kind))
      : []

  return (
    <div className="rounded-xl border border-primary/25 bg-primary/[0.06] px-3 py-3 sm:px-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary/70">
            Criar documento
          </p>
          <p className="text-sm font-semibold text-on-surface sm:font-semibold">
            <span className="sm:hidden">
              Documento avulso
              <span className="text-on-surface-variant"> · {modelLabel}</span>
            </span>
            <span className="hidden sm:inline">
              Gerar Documento Avulso · {modelLabel}
            </span>
          </p>
        </div>
        <span
          className="inline-flex max-w-[9rem] items-center gap-1.5 rounded-full border border-outline-variant/40 bg-surface px-2 py-0.5 text-[11px] font-medium text-on-surface-variant sm:max-w-none"
          title={primarySchema.name}
        >
          <span
            className="inline-block h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: primarySchema.color }}
            aria-hidden
          />
          <span className="truncate">{primarySchema.name}</span>
        </span>
      </div>

      {/* Mobile: Nova ficha full-width + grade 2 cols */}
      <div className="flex flex-col gap-2 sm:hidden">
        {canAddFicha ? (
          <button
            type="button"
            onClick={() => startNewFicha(primarySchema)}
            className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-on-primary shadow-sm shadow-primary/20 transition-colors hover:bg-primary/90 active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Nova ficha
          </button>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          {canAddPrescription ? (
            <button
              type="button"
              onClick={() => onNewDocument('prescription')}
              className={DOC_BTN}
            >
              <Pill className="h-4 w-4 shrink-0 text-sky-600" aria-hidden />
              Receita
            </button>
          ) : null}

          {canAddDeclaration ? (
            <button
              type="button"
              onClick={() =>
                onNewDocument('declaration', specialty, { declarationVariant: 'attendance' })
              }
              className={DOC_BTN}
            >
              <ScrollText className="h-4 w-4 shrink-0 text-slate-600" aria-hidden />
              Declaração
            </button>
          ) : null}

          {canAddTermo ? (
            <button
              type="button"
              onClick={() =>
                onNewDocument('declaration', specialty, {
                  declarationVariant: 'optical_responsibility',
                })
              }
              className={DOC_BTN}
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" aria-hidden />
              Termo
            </button>
          ) : null}

          {canAddReceipt ? (
            <button
              type="button"
              onClick={() => onNewDocument('receipt')}
              className={DOC_BTN}
            >
              <Receipt className="h-4 w-4 shrink-0 text-orange-600" aria-hidden />
              Recibo
            </button>
          ) : null}

          {extraFichas.map((schema) => (
            <button
              key={schema.id}
              type="button"
              onClick={() => startNewFicha(schema)}
              className={`${DOC_BTN} col-span-2`}
              title={schema.name}
            >
              <FilePenLine className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden />
              <span className="truncate">Ficha · {schema.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Desktop: layout original em linha */}
      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        {canAddFicha ? (
          <button
            type="button"
            onClick={() => startNewFicha(primarySchema)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Nova ficha
          </button>
        ) : null}

        {canAddPrescription ? (
          <button
            type="button"
            onClick={() => onNewDocument('prescription')}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline-variant/50 bg-surface px-3 text-sm font-semibold text-on-surface hover:bg-surface-container"
          >
            <Pill className="h-4 w-4 text-primary" aria-hidden />
            Receita
          </button>
        ) : null}

        {canAddDeclaration ? (
          <button
            type="button"
            onClick={() =>
              onNewDocument('declaration', specialty, { declarationVariant: 'attendance' })
            }
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline-variant/50 bg-surface px-3 text-sm font-semibold text-on-surface hover:bg-surface-container"
          >
            <ScrollText className="h-4 w-4 text-on-surface-variant" aria-hidden />
            Declaração
          </button>
        ) : null}

        {canAddTermo ? (
          <button
            type="button"
            onClick={() =>
              onNewDocument('declaration', specialty, {
                declarationVariant: 'optical_responsibility',
              })
            }
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline-variant/50 bg-surface px-3 text-sm font-semibold text-on-surface hover:bg-surface-container"
          >
            <ShieldCheck className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden />
            Termo
          </button>
        ) : null}

        {canAddReceipt ? (
          <button
            type="button"
            onClick={() => onNewDocument('receipt')}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline-variant/50 bg-surface px-3 text-sm font-semibold text-on-surface hover:bg-surface-container"
          >
            <Receipt className="h-4 w-4 text-on-surface-variant" aria-hidden />
            Recibo
          </button>
        ) : null}

        {extraFichas.map((schema) => (
          <button
            key={schema.id}
            type="button"
            onClick={() => startNewFicha(schema)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline-variant/50 bg-surface px-3 text-sm font-semibold text-on-surface hover:bg-surface-container"
            title={schema.name}
          >
            <FilePenLine className="h-4 w-4 text-on-surface-variant" aria-hidden />
            Ficha · {schema.name}
          </button>
        ))}
      </div>
    </div>
  )
}
