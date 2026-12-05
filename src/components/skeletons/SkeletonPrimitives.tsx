import type { ReactNode, HTMLAttributes } from 'react'

/** Classe base para blocos de skeleton (respeita `prefers-reduced-motion` via Tailwind). */
export const skeletonPulseClass = 'motion-safe:animate-pulse'

export function SkeletonBone({
  className = '',
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={`rounded-lg bg-outline-variant/25 ${skeletonPulseClass} ${className}`.trim()}
      {...props}
    />
  )
}

export function SkeletonGroup({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`${skeletonPulseClass} ${className}`.trim()} aria-busy="true" aria-live="polite">
      {children}
    </div>
  )
}
