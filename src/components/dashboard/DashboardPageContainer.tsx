import type { ReactNode } from 'react'

/** Largura máxima alinhada ao `/p/dashboard/home` em telas grandes. */
export function DashboardPageContainer({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-8 ${className}`.trim()}>
      {children}
    </div>
  )
}
