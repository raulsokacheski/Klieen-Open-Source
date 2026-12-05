import type { ClinicalSpecialtyContext, ClinicalReceiptIssuerMode } from './specialty-context'
import {
  defaultPsicanaliseRecordSections,
  normalizePsicanaliseRecordSections,
  type PsicanaliseRecordPayload,
  type PsicanaliseRecordSectionId,
  type PsicanaliseRecordSections,
  PSICANALISE_SECTION_IDS,
} from './psicanalise-record'
import {
  CLINICAL_RECORD_SECTION_IDS,
  defaultClinicalRecordSections,
  normalizeClinicalRecordSections,
  type ClinicalRecordPayload,
  type ClinicalRecordSectionId,
  type ClinicalRecordSections,
} from './clinical-record'
import {
  OPHTHALMIC_EXAM_SECTION_IDS,
  defaultOphthalmicExamSections,
  normalizeOphthalmicExamSections,
  type OphthalmicExamSectionId,
  type OphthalmicExamSections,
} from './ophthalmic-exam'

export const MAX_SECTION_ACTIVATION_COUNT = 5

export type ProntuarioSchemaKind =
  | 'modular'
  | 'clinical_saude_ocular'
  | 'clinical_psicanalise'
  | 'clinical_optometria'
  | 'clinical_oftalmologia'

export type PsicanaliseSchemaConfig = {
  sections: PsicanaliseRecordSections
  /** Marca nos documentos gerados a partir deste modelo. */
  documentIssuerMode?: ClinicalReceiptIssuerMode
}

export type ClinicalSchemaConfigUnion =
  | ClinicalSchemaConfig
  | PsicanaliseSchemaConfig

export type ClinicalSectionCounts = Partial<Record<ClinicalRecordSectionId, number>>
export type OphthalmicExamSectionCounts = Partial<Record<OphthalmicExamSectionId, number>>

export type ClinicalSchemaConfig = {
  sections: ClinicalRecordSections
  ophthalmicExamSections: OphthalmicExamSections
  /** Marca nos documentos gerados a partir deste modelo. */
  documentIssuerMode?: ClinicalReceiptIssuerMode
  /** 0 = oculta; 1–5 = instâncias na pré-visualização (≥1 habilita na consulta). */
  sectionCounts?: ClinicalSectionCounts
  ophthalmicExamSectionCounts?: OphthalmicExamSectionCounts
}

export function isProntuarioSchemaKind(value: unknown): value is ProntuarioSchemaKind {
  return (
    value === 'modular' ||
    value === 'clinical_saude_ocular' ||
    value === 'clinical_psicanalise' ||
    value === 'clinical_optometria' ||
    value === 'clinical_oftalmologia'
  )
}

export function normalizeProntuarioSchemaKind(value: unknown): ProntuarioSchemaKind {
  return isProntuarioSchemaKind(value) ? value : 'modular'
}

export function isLegacyClinicalSchemaKind(
  kind: ProntuarioSchemaKind,
): kind is 'clinical_optometria' | 'clinical_oftalmologia' {
  return kind === 'clinical_optometria' || kind === 'clinical_oftalmologia'
}

export function isClinicalSchemaKind(
  kind: ProntuarioSchemaKind,
): kind is
  | 'clinical_saude_ocular'
  | 'clinical_psicanalise'
  | 'clinical_optometria'
  | 'clinical_oftalmologia' {
  return (
    kind === 'clinical_saude_ocular' ||
    kind === 'clinical_psicanalise' ||
    kind === 'clinical_optometria' ||
    kind === 'clinical_oftalmologia'
  )
}

/** Ficha clínica canônica exibida em Records / gestão (legado fica oculto). */
export function isVisibleRecordsClinicalSchemaKind(
  kind: ProntuarioSchemaKind,
): kind is 'clinical_saude_ocular' | 'clinical_psicanalise' {
  return kind === 'clinical_saude_ocular' || kind === 'clinical_psicanalise'
}

export function isPsicanaliseSchemaKind(
  kind: ProntuarioSchemaKind,
): kind is 'clinical_psicanalise' {
  return kind === 'clinical_psicanalise'
}

export function supportsClinicalPrescription(kind: ProntuarioSchemaKind): boolean {
  return (
    kind === 'clinical_saude_ocular' ||
    kind === 'clinical_optometria' ||
    kind === 'clinical_oftalmologia'
  )
}

export function defaultPsicanaliseSchemaConfig(): PsicanaliseSchemaConfig {
  return {
    sections: defaultPsicanaliseRecordSections(),
    documentIssuerMode: 'professional',
  }
}

export function normalizePsicanaliseSchemaConfig(
  stored?: Partial<PsicanaliseSchemaConfig> | Record<string, unknown> | null,
): PsicanaliseSchemaConfig {
  const defaults = defaultPsicanaliseSchemaConfig()
  if (!stored || typeof stored !== 'object') return defaults
  return {
    sections: normalizePsicanaliseRecordSections(
      stored.sections as Partial<PsicanaliseRecordSections> | undefined,
    ),
    documentIssuerMode:
      stored.documentIssuerMode === 'clinic' || stored.documentIssuerMode === 'professional'
        ? stored.documentIssuerMode
        : defaults.documentIssuerMode,
  }
}

export function applyPsicanaliseSchemaConfig(
  base: PsicanaliseRecordPayload,
  config: PsicanaliseSchemaConfig,
): PsicanaliseRecordPayload {
  const normalized = normalizePsicanaliseSchemaConfig(config)
  return {
    ...base,
    sections: normalized.sections,
  }
}

export function countActivePsicanaliseSections(config: PsicanaliseSchemaConfig): {
  active: number
  total: number
} {
  const normalized = normalizePsicanaliseSchemaConfig(config)
  const active = PSICANALISE_SECTION_IDS.filter(id => normalized.sections[id]).length
  return { active, total: PSICANALISE_SECTION_IDS.length }
}

export type { PsicanaliseRecordSectionId, PsicanaliseRecordSections }

function clampSectionCount(value: unknown): number {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? '0'), 10)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.min(MAX_SECTION_ACTIVATION_COUNT, Math.floor(n))
}

export function normalizeClinicalSectionCounts(
  stored: ClinicalSectionCounts | Record<string, unknown> | null | undefined,
  sections?: ClinicalRecordSections,
): Record<ClinicalRecordSectionId, number> {
  const result = CLINICAL_RECORD_SECTION_IDS.reduce(
    (acc, id) => {
      acc[id] = 0
      return acc
    },
    {} as Record<ClinicalRecordSectionId, number>,
  )

  for (const id of CLINICAL_RECORD_SECTION_IDS) {
    const raw = stored?.[id]
    if (raw !== undefined && raw !== null) {
      result[id] = clampSectionCount(raw)
    } else if (sections?.[id]) {
      result[id] = 1
    }
  }

  return result
}

export function normalizeOphthalmicExamSectionCounts(
  stored: OphthalmicExamSectionCounts | Record<string, unknown> | null | undefined,
  sections?: OphthalmicExamSections,
  parentEnabled = true,
): Record<OphthalmicExamSectionId, number> {
  const result = OPHTHALMIC_EXAM_SECTION_IDS.reduce(
    (acc, id) => {
      acc[id] = 0
      return acc
    },
    {} as Record<OphthalmicExamSectionId, number>,
  )

  if (!parentEnabled) return result

  for (const id of OPHTHALMIC_EXAM_SECTION_IDS) {
    const raw = stored?.[id]
    if (raw !== undefined && raw !== null) {
      result[id] = clampSectionCount(raw)
    } else if (sections?.[id]) {
      result[id] = 1
    }
  }

  return result
}

export function sectionCountsToBooleans(
  counts: Record<ClinicalRecordSectionId, number>,
): ClinicalRecordSections {
  return CLINICAL_RECORD_SECTION_IDS.reduce((acc, id) => {
    acc[id] = counts[id] > 0
    return acc
  }, {} as ClinicalRecordSections)
}

export function examSectionCountsToBooleans(
  counts: Record<OphthalmicExamSectionId, number>,
): OphthalmicExamSections {
  return OPHTHALMIC_EXAM_SECTION_IDS.reduce((acc, id) => {
    acc[id] = counts[id] > 0
    return acc
  }, {} as OphthalmicExamSections)
}

export function defaultClinicalSchemaConfig(): ClinicalSchemaConfig {
  const sections = defaultClinicalRecordSections()
  const ophthalmicExamSections = defaultOphthalmicExamSections()
  return {
    sections,
    ophthalmicExamSections,
    documentIssuerMode: 'professional' as const,
    sectionCounts: normalizeClinicalSectionCounts(null, sections),
    ophthalmicExamSectionCounts: normalizeOphthalmicExamSectionCounts(
      null,
      ophthalmicExamSections,
      sections.ophthalmicExam,
    ),
  }
}

export function normalizeClinicalSchemaConfig(
  stored?: Partial<ClinicalSchemaConfig> | Record<string, unknown> | null,
): ClinicalSchemaConfig {
  const defaults = defaultClinicalSchemaConfig()
  if (!stored || typeof stored !== 'object') return defaults

  const raw = stored as Partial<ClinicalSchemaConfig>
  const legacySections = normalizeClinicalRecordSections(
    raw.sections ?? defaults.sections,
  )

  const sectionCounts: Record<ClinicalRecordSectionId, number> =
    raw.sections !== undefined
      ? CLINICAL_RECORD_SECTION_IDS.reduce(
          (acc, id) => {
            acc[id] = legacySections[id] ? 1 : 0
            return acc
          },
          {} as Record<ClinicalRecordSectionId, number>,
        )
      : normalizeClinicalSectionCounts(raw.sectionCounts, legacySections)

  const sections = sectionCountsToBooleans(sectionCounts)

  const legacyExamSections = normalizeOphthalmicExamSections(
    raw.ophthalmicExamSections ?? defaults.ophthalmicExamSections,
  )

  const ophthalmicExamSectionCounts: Record<OphthalmicExamSectionId, number> =
    raw.ophthalmicExamSections !== undefined
      ? OPHTHALMIC_EXAM_SECTION_IDS.reduce(
          (acc, id) => {
            acc[id] = sections.ophthalmicExam && legacyExamSections[id] ? 1 : 0
            return acc
          },
          {} as Record<OphthalmicExamSectionId, number>,
        )
      : normalizeOphthalmicExamSectionCounts(
          raw.ophthalmicExamSectionCounts,
          legacyExamSections,
          sections.ophthalmicExam,
        )
  const ophthalmicExamSections = examSectionCountsToBooleans(ophthalmicExamSectionCounts)

  return {
    sections,
    ophthalmicExamSections,
    documentIssuerMode:
      raw.documentIssuerMode === 'clinic' || raw.documentIssuerMode === 'professional'
        ? raw.documentIssuerMode
        : defaults.documentIssuerMode,
    sectionCounts,
    ophthalmicExamSectionCounts,
  }
}

export function applyClinicalSchemaConfig(
  base: ClinicalRecordPayload,
  config: ClinicalSchemaConfig,
): ClinicalRecordPayload {
  const normalized = normalizeClinicalSchemaConfig(config)
  return {
    ...base,
    sections: normalized.sections,
    ophthalmicExam: {
      ...base.ophthalmicExam,
      sections: normalized.ophthalmicExamSections,
    },
  }
}

export function specialtyFromSchemaKind(
  kind: ProntuarioSchemaKind,
): ClinicalSpecialtyContext | null {
  if (kind === 'clinical_psicanalise') return 'psicanalise'
  if (kind === 'clinical_oftalmologia') return 'oftalmologia'
  if (
    kind === 'clinical_optometria' ||
    kind === 'clinical_saude_ocular'
  ) {
    return 'optometria'
  }
  return null
}

export function schemaKindFromSpecialty(
  specialty: ClinicalSpecialtyContext,
): 'clinical_optometria' | 'clinical_oftalmologia' | 'clinical_saude_ocular' | 'clinical_psicanalise' {
  if (specialty === 'psicanalise') return 'clinical_psicanalise'
  if (specialty === 'oftalmologia') return 'clinical_oftalmologia'
  return 'clinical_saude_ocular'
}

export function countActiveClinicalSections(config: ClinicalSchemaConfig): {
  main: number
  mainTotal: number
  mainInstances: number
  exam: number
  examTotal: number
  examInstances: number
} {
  const normalized = normalizeClinicalSchemaConfig(config)
  const mainTotal = CLINICAL_RECORD_SECTION_IDS.length
  const examTotal = OPHTHALMIC_EXAM_SECTION_IDS.length
  const mainCounts = normalized.sectionCounts ?? normalizeClinicalSectionCounts(null, normalized.sections)
  const examCounts =
    normalized.ophthalmicExamSectionCounts ??
    normalizeOphthalmicExamSectionCounts(
      null,
      normalized.ophthalmicExamSections,
      normalized.sections.ophthalmicExam,
    )

  const main = CLINICAL_RECORD_SECTION_IDS.filter(id => (mainCounts[id] ?? 0) > 0).length
  const mainInstances = CLINICAL_RECORD_SECTION_IDS.reduce(
    (sum, id) => sum + (mainCounts[id] ?? 0),
    0,
  )
  const exam = OPHTHALMIC_EXAM_SECTION_IDS.filter(id => (examCounts[id] ?? 0) > 0).length
  const examInstances = OPHTHALMIC_EXAM_SECTION_IDS.reduce(
    (sum, id) => sum + (examCounts[id] ?? 0),
    0,
  )

  return { main, mainTotal, mainInstances, exam, examTotal, examInstances }
}
