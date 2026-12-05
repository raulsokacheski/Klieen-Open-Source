import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { SkeletonBone } from './SkeletonPrimitives'

type PageLoadingSkeletonProps = {
  className?: string
  /** Inclui faixa de KPIs abaixo do título (home, relatórios). */
  showStats?: boolean
  statCount?: number
}

export function PageLoadingSkeleton({
  className = '',
  showStats = true,
  statCount = 3,
}: PageLoadingSkeletonProps) {
  return (
    <DashboardPageContainer className={`py-6 sm:py-8 ${className}`.trim()}>
      <div className="space-y-8" aria-busy="true" aria-label="Carregando página">
        <div className="space-y-2">
          <SkeletonBone className="h-8 w-44 max-w-[70%] sm:h-9 sm:w-56" />
          <SkeletonBone className="h-4 w-64 max-w-full bg-outline-variant/15" />
        </div>

        {showStats ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {Array.from({ length: statCount }, (_, i) => (
              <SkeletonBone
                key={i}
                className={`h-20 rounded-2xl sm:h-24 ${i === statCount - 1 && statCount % 2 === 1 ? 'col-span-2 sm:col-span-1' : ''}`}
              />
            ))}
          </div>
        ) : null}

        <div className="space-y-4">
          <SkeletonBone className="h-48 rounded-2xl sm:h-56" />
          <SkeletonBone className="h-32 rounded-2xl" />
        </div>
      </div>
    </DashboardPageContainer>
  )
}
