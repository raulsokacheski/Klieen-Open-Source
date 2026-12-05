import {
  DEFAULT_DECLARATION_TITLE,
  DEFAULT_OPTOMETRIA_DECLARATION_TEXT,
  DEFAULT_OPTOMETRIA_ATTENDANCE_TEXT,
  DEFAULT_OFTALMOLOGIA_DECLARATION_TEXT,
  DEFAULT_OFTALMOLOGIA_ATTENDANCE_TEXT,
  DEFAULT_PSICANALISE_DECLARATION_TEXT,
  DEFAULT_PSICANALISE_ATTENDANCE_TEXT,
  DEFAULT_OPTICAL_RESPONSIBILITY_TITLE,
  DEFAULT_OPTICAL_RESPONSIBILITY_TEXT,
} from '@/lib/clinical-documents/defaults/declaration-defaults'

const SKIP_KEYS = new Set([
  'paperSize',
  'variant',
  'nearMode',
  'optotype',
  'farNotation',
  'nearNotation',
  'notation',
  'logoUrl',
  'professionalName',
  'professionalTitle',
  'registration',
  'header',
  'addendumMeta',
  'sections',
  'ophthalmicExamSections',
])

const SKIP_PATIENT_KEYS = new Set([
  'fullName',
  'birthDate',
  'phone',
  'cpf',
  'occupation',
  'city',
])

const SKIP_FOOTER_KEYS = new Set(['city', 'date'])

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const IGNORED_DEFAULT_TEXTS = new Set(
  [
    DEFAULT_DECLARATION_TITLE,
    DEFAULT_OPTOMETRIA_DECLARATION_TEXT,
    DEFAULT_OPTOMETRIA_ATTENDANCE_TEXT,
    DEFAULT_OFTALMOLOGIA_DECLARATION_TEXT,
    DEFAULT_OFTALMOLOGIA_ATTENDANCE_TEXT,
    DEFAULT_PSICANALISE_DECLARATION_TEXT,
    DEFAULT_PSICANALISE_ATTENDANCE_TEXT,
    DEFAULT_OPTICAL_RESPONSIBILITY_TITLE,
    DEFAULT_OPTICAL_RESPONSIBILITY_TEXT,
  ].map((text) => text.trim()),
)

function walkHasTypedContent(
  value: unknown,
  key: string | undefined,
  parentKey: string | undefined,
): boolean {
  if (key && SKIP_KEYS.has(key)) return false
  if (parentKey === 'patient' && key && SKIP_PATIENT_KEYS.has(key)) return false
  if (parentKey === 'footer' && key && SKIP_FOOTER_KEYS.has(key)) return false

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return false
    if (ISO_DATE.test(trimmed)) return false
    if (IGNORED_DEFAULT_TEXTS.has(trimmed)) return false
    return true
  }

  if (Array.isArray(value)) {
    return value.some((item) => walkHasTypedContent(item, undefined, key))
  }

  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).some(([childKey, child]) =>
      walkHasTypedContent(child, childKey, key),
    )
  }

  return false
}

/**
 * Há conteúdo digitado (1 letra já conta).
 * Prefill (nome, cabeçalho, cidade, textos padrão de termo/declaração) não conta.
 */
export function clinicalPayloadHasTypedContent(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false
  return walkHasTypedContent(payload, undefined, undefined)
}
