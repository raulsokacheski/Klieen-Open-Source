export interface ProfileBusiness {
  id: string
  user_id: string
  name: string
  phone: string
  whatsapp: string | null
  email: string | null
  profession?: string | null
  practice_areas?: unknown
  specialty?: string | null
  description: string | null
  website: string | null
  instagram: string | null
  facebook: string | null
  banner_url: string | null
  avatar_url: string | null
  /** square = foto/marca compacta; horizontal = arte retangular. */
  avatar_layout?: 'square' | 'horizontal' | null
  public_page_template?: string | null
}

export const inputClass =
  'w-full px-3 py-2.5 rounded-xl border-0 bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all text-sm'

export function formatBrazilPhone(value: string) {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2)
  digits = digits.slice(0, 11)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ''
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}
