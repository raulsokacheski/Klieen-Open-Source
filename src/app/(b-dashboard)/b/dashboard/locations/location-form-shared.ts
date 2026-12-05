import type { FormFields } from './location-form-fields'

export const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-surface-container-high dark:bg-surface-container-high text-on-surface dark:text-on-surface placeholder-on-surface-variant/40 dark:placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-surface-container-lowest dark:focus:bg-surface-container-lowest transition text-sm'

export const labelClass =
  'mb-1.5 block text-xs font-semibold text-on-surface-variant dark:text-on-surface-variant uppercase tracking-wide'

export const sectionPrimaryClass =
  'rounded-2xl border border-outline-variant/40 dark:border-outline-variant/25 bg-surface-container-low/95 dark:bg-surface-container-low/45 p-5 sm:p-6 shadow-[0_2px_12px_rgba(0,80,97,0.06)]'

export const sectionSecondaryClass =
  'rounded-2xl border border-outline-variant/25 dark:border-outline-variant/15 bg-surface-container-lowest/90 dark:bg-surface-container-lowest/35 p-4 sm:p-5'

/** Gradiente de marca; em dark mode o `globals.css` ajusta tons e contraste. */
export const primaryGradientClass = 'gradient-primary'

/** Respiro após a barra de ações in-flow (acima da bottom nav fixa). */
export const mobileFormScrollPaddingClass = 'pb-2 md:pb-10'

export const primarySaveButtonClass =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer shadow-md gradient-primary'

export const MOBILE_FORM_STEPS = [
  { key: 'essencial', label: 'Essencial' },
  { key: 'endereco', label: 'Endereço' },
  { key: 'publica', label: 'Página pública' },
] as const

export type MobileFormStepIndex = 0 | 1 | 2

export function formAddressSnippet(form: FormFields): string {
  const street = form.street.trim()
  const number = form.number.trim()
  const comp = form.complement.trim()
  let line: string | null = null
  if (street) line = number ? `${street}, ${number}` : street
  else if (number) line = number
  if (line && comp) line = `${line} — ${comp}`
  else if (comp) line = comp
  const district = form.district.trim()
  const cityLine =
    form.city.trim() && form.state.trim()
      ? `${form.city.trim()}/${form.state.trim()}`
      : form.city.trim() || form.state.trim()
  const parts = [line, district, cityLine].filter(Boolean)
  return parts.join(' · ')
}

type CompletenessItem = { label: string; done: boolean }

export function formCompletenessItems(form: FormFields): CompletenessItem[] {
  return [
    { label: 'Nome', done: !!form.name.trim() },
    { label: 'Telefone / WhatsApp', done: !!form.phone.replace(/\D/g, '') },
    { label: 'Endereço', done: !!(form.street.trim() && form.city.trim()) },
    { label: 'Mapa', done: !!form.googleMapsUrl.trim() },
    { label: 'Capa', done: !!form.coverUrl },
  ]
}

export function formCompletenessPercent(form: FormFields): number {
  const items = formCompletenessItems(form)
  const done = items.filter(i => i.done).length
  return Math.round((done / items.length) * 100)
}

export function mobileStepDone(form: FormFields, step: MobileFormStepIndex): boolean {
  if (step === 0) return !!form.name.trim()
  if (step === 1) return !!(form.street.trim() && form.city.trim())
  return !!(form.coverUrl || form.instagram.trim() || form.facebook.trim() || form.website.trim())
}
