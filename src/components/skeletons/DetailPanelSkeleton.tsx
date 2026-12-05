import type { ReactNode } from 'react'
import { SkeletonBone } from './SkeletonPrimitives'

type DetailPanelSkeletonProps = {
  backAction?: ReactNode
  showHistory?: boolean
  historyRows?: number
  className?: string
}

export function DetailPanelSkeleton({
  backAction,
  showHistory = true,
  historyRows = 3,
  className = '',
}: DetailPanelSkeletonProps) {
  return (
    <div
      className={`flex flex-col gap-5 ${className}`.trim()}
      aria-busy="true"
      aria-label="Carregando detalhes"
    >
      {backAction ?? <SkeletonBone className="h-5 w-36" />}

      <div className="flex items-center gap-4 rounded-3xl border border-outline-variant/50 bg-surface-container-low px-6 py-5">
        <SkeletonBone className="h-14 w-14 shrink-0 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <SkeletonBone className="h-5 w-48 max-w-full" />
          <SkeletonBone className="h-3.5 w-32 max-w-[80%] bg-outline-variant/15" />
          <SkeletonBone className="h-3 w-24 max-w-[60%] bg-outline-variant/15" />
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-outline-variant/40 bg-surface-container-low p-5">
        <SkeletonBone className="h-4 w-28" />
        <SkeletonBone className="h-3 w-full bg-outline-variant/15" />
        <SkeletonBone className="h-3 w-3/4 bg-outline-variant/15" />
        <SkeletonBone className="h-3 w-5/6 bg-outline-variant/15" />
      </div>

      {showHistory ? (
        <div className="overflow-hidden rounded-3xl border border-outline-variant/40 bg-surface-container-lowest">
          <div className="border-b border-outline-variant/30 px-6 py-4">
            <SkeletonBone className="h-3 w-40" />
          </div>
          <div className="space-y-3 px-6 py-4">
            {Array.from({ length: historyRows }, (_, i) => (
              <SkeletonBone key={i} className="h-10 rounded-2xl" />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
