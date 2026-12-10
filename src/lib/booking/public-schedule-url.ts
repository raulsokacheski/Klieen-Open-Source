import type { ScheduleSlugRegistry } from '@/lib/booking/public-schedule-slug'
import { encodeSchedulePrefillToken } from '@/lib/booking/public-schedule-slug'

export type PublicSchedulePrefill = {
  professionalId?: string | null
  locationId?: string | null
  serviceId?: string | null
  preferredDate?: string | null
  /** Quando true, o paciente só pode agendar na data indicada em preferredDate. */
  lockPreferredDate?: boolean | null
  /**
   * `false` grava `preco=0` e esconde o valor na página.
   * Ausente ou `true`: mostra o preço quando o serviço já tem valor cadastrado.
   */
  showServicePrice?: boolean | null
}

const PARAM_PROFESSIONAL = ['profissional', 'professional'] as const
const PARAM_LOCATION = ['unidade', 'location'] as const
const PARAM_SERVICE = ['servico', 'service'] as const
const PARAM_DATE = ['data', 'date'] as const
const PARAM_LOCK_DATE = ['data_fixa', 'lock_date'] as const
const PARAM_SHOW_PRICE = ['preco', 'mostrar_preco'] as const

function parseTruthyQueryFlag(raw?: string | null): boolean {
  if (!raw?.trim()) return false
  const v = raw.trim().toLowerCase()
  return v === '1' || v === 'true' || v === 'sim' || v === 'yes'
}

/** `preco=0` esconde. Sem o parâmetro, o preço aparece se existir no cadastro. */
function parseShowServicePriceFlag(raw?: string | null): boolean | null {
  if (!raw?.trim()) return null
  const v = raw.trim().toLowerCase()
  if (v === '0' || v === 'false' || v === 'nao' || v === 'não' || v === 'no' || v === 'ocultar') {
    return false
  }
  if (v === '1' || v === 'true' || v === 'sim' || v === 'yes') return true
  return null
}

function firstParam(
  params: Record<string, string | string[] | undefined>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const raw = params[key]
    if (typeof raw === 'string' && raw.trim()) return raw.trim()
    if (Array.isArray(raw) && raw[0]?.trim()) return raw[0].trim()
  }
  return undefined
}

function todayIsoLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Valida YYYY-MM-DD — hoje ou futuro. */
export function parseValidPreferredDate(raw?: string | null): string | undefined {
  if (!raw?.trim()) return undefined
  const date = raw.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined
  const [y, m, day] = date.split('-').map(Number)
  const parsed = new Date(y, m - 1, day)
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== day
  ) {
    return undefined
  }
  if (date < todayIsoLocal()) return undefined
  return date
}

export function parsePublicScheduleSearchParams(
  params: Record<string, string | string[] | undefined>,
): PublicSchedulePrefill {
  const preferredDateRaw = firstParam(params, PARAM_DATE)
  const preferredDate = parseValidPreferredDate(preferredDateRaw) ?? null
  const lockPreferredDate =
    preferredDate && parseTruthyQueryFlag(firstParam(params, PARAM_LOCK_DATE))
  return {
    professionalId: firstParam(params, PARAM_PROFESSIONAL) ?? null,
    locationId: firstParam(params, PARAM_LOCATION) ?? null,
    serviceId: firstParam(params, PARAM_SERVICE) ?? null,
    preferredDate,
    lockPreferredDate: lockPreferredDate || null,
    showServicePrice: parseShowServicePriceFlag(firstParam(params, PARAM_SHOW_PRICE)),
  }
}

export function buildPublicSchedulePath(
  slug: string,
  prefill?: PublicSchedulePrefill,
  slugRegistry?: ScheduleSlugRegistry,
): string {
  const params = new URLSearchParams()
  if (prefill?.professionalId) {
    params.set(
      'profissional',
      encodeSchedulePrefillToken(prefill.professionalId, slugRegistry?.professionals.idToSlug ?? {}) ??
        prefill.professionalId,
    )
  }
  if (prefill?.locationId) {
    params.set(
      'unidade',
      encodeSchedulePrefillToken(prefill.locationId, slugRegistry?.locations.idToSlug ?? {}) ??
        prefill.locationId,
    )
  }
  if (prefill?.serviceId) {
    params.set(
      'servico',
      encodeSchedulePrefillToken(prefill.serviceId, slugRegistry?.services.idToSlug ?? {}) ??
        prefill.serviceId,
    )
  }
  if (prefill?.preferredDate) params.set('data', prefill.preferredDate)
  if (prefill?.preferredDate && prefill.lockPreferredDate) params.set('data_fixa', '1')
  if (prefill?.showServicePrice === false) params.set('preco', '0')
  const qs = params.toString()
  return `/${slug}/schedule${qs ? `?${qs}` : ''}`
}

function resolveScheduleOrigin(origin?: string): string {
  const trimmed = origin?.trim()
  if (trimmed) return trimmed.replace(/\/$/, '')
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/$/, '')
  }
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (fromEnv) return fromEnv.replace(/\/$/, '')
  return 'http://localhost:3000'
}

export function buildPublicScheduleUrl(
  slug: string,
  prefill?: PublicSchedulePrefill,
  origin?: string,
  slugRegistry?: ScheduleSlugRegistry,
): string {
  return `${resolveScheduleOrigin(origin)}${buildPublicSchedulePath(slug, prefill, slugRegistry)}`
}
