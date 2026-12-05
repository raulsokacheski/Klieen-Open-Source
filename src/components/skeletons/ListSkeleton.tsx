import { SkeletonBone } from './SkeletonPrimitives'

type ListSkeletonProps = {
  rows?: number
  showHeader?: boolean
  className?: string
}

export function ListSkeleton({
  rows = 5,
  showHeader = true,
  className = '',
}: ListSkeletonProps) {
  return (
    <div
      className={`w-full min-w-0 space-y-3 ${className}`.trim()}
      aria-busy="true"
      aria-label="Carregando lista"
    >
      {showHeader ? (
        <div className="flex items-center justify-between gap-3 pb-1">
          <SkeletonBone className="h-5 w-36" />
          <SkeletonBone className="h-9 w-24 rounded-xl" />
        </div>
      ) : null}
      <div className="space-y-2">
        {Array.from({ length: rows }, (_, i) => (
          <SkeletonBone key={i} className="h-12 rounded-2xl sm:h-14" />
        ))}
      </div>
    </div>
  )
}
