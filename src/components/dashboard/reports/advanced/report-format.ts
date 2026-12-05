const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const BRL_COMPACT = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const INT = new Intl.NumberFormat('pt-BR')

export function formatCents(cents: number | null | undefined): string {
  if (cents == null) return '—'
  return BRL.format(cents / 100)
}

export function formatCentsCompact(cents: number): string {
  if (Math.abs(cents) < 1_000_000) return BRL.format(Math.round(cents / 100))
  return BRL_COMPACT.format(cents / 100)
}

export function formatInt(n: number): string {
  return INT.format(n)
}

export function formatPct(value: number | null, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })}%`
}

export function ratioPct(part: number, total: number): number | null {
  if (total <= 0) return null
  return (part / total) * 100
}

export function formatHours(minutes: number): string {
  if (minutes <= 0) return '0 h'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${formatInt(h)} h` : `${formatInt(h)} h ${m} min`
}

/** Variação % entre atual e anterior; null quando não comparável. */
export function deltaPct(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null) return null
  if (prev === 0) return cur === 0 ? 0 : null
  return ((cur - prev) / Math.abs(prev)) * 100
}

/** Diferença em pontos percentuais. */
export function deltaPts(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null) return null
  return cur - prev
}

export const WEEKDAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
export const WEEKDAY_LONG = [
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
  'domingo',
]
