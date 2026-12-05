import { SkeletonBone } from './SkeletonPrimitives'

type CardGridColumns = '1-2' | '1-2-3'

type CardGridSkeletonProps = {
  count?: number
  columns?: CardGridColumns
  showToolbar?: boolean
  className?: string
}

const columnClass: Record<CardGridColumns, string> = {
  '1-2': 'grid-cols-1 md:grid-cols-2',
  '1-2-3': 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
}

export function CardGridSkeleton({
  count = 3,
  columns = '1-2-3',
  showToolbar = true,
  className = '',
}: CardGridSkeletonProps) {
  return (
    <div
      className={`w-full min-w-0 min-h-[28rem] space-y-4 ${className}`.trim()}
      aria-busy="true"
      aria-label="Carregando cards"
    >
      {showToolbar ? (
        <>
          <SkeletonBone className="h-10 w-56" />
          <SkeletonBone className="h-28 rounded-2xl" />
          <SkeletonBone className="h-24 rounded-2xl" />
        </>
      ) : null}
      <div className={`grid gap-4 ${columnClass[columns]}`}>
        {Array.from({ length: count }, (_, i) => (
          <SkeletonBone key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}
