import type { ReactNode } from 'react'

export type DashboardCardVariant = 'primary' | 'secondary' | 'inline'

const VARIANT_CLASSES: Record<DashboardCardVariant, string> = {
  primary:
    'rounded-3xl bg-surface-container-lowest shadow-ambient p-5 sm:p-6',
  secondary:
    'rounded-2xl bg-surface-container-low p-4 sm:p-5',
  inline:
    'rounded-2xl border border-outline-variant/40 bg-transparent p-3 sm:p-4',
}

export function DashboardCard({
  variant = 'primary',
  className = '',
  children,
  as: Tag = 'section',
}: {
  variant?: DashboardCardVariant
  className?: string
  children: ReactNode
  as?: 'section' | 'div' | 'article'
}) {
  return <Tag className={`${VARIANT_CLASSES[variant]} ${className}`}>{children}</Tag>
}
