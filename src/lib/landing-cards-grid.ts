/**
 * Grid de cards da landing page que centraliza o bloco quando há poucos itens.
 */
export function landingCardsGridClass(
  count: number,
  fullLayout: string,
  options?: {
    gap?: string
    oneMax?: string
    twoMax?: string
    threeMax?: string
    threeCols?: string
    /** Flex + justify-center: última linha incompleta fica centralizada (ex.: 2 ou 5 profissionais). */
    flexCenter?: string
  },
): string {
  const gap = options?.gap ?? 'gap-5'
  const oneMax = options?.oneMax ?? 'max-w-md'
  const twoMax = options?.twoMax ?? 'max-w-3xl'
  const threeMax = options?.threeMax ?? 'max-w-5xl'
  const threeCols = options?.threeCols ?? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
  const flexCenter = options?.flexCenter

  if (count <= 0) return fullLayout
  if (count === 1) {
    return `grid grid-cols-1 ${gap} mx-auto w-full ${oneMax}`
  }

  if (flexCenter) {
    return `lp-cards-grid--flex ${flexCenter} ${gap} mx-auto w-full ${threeMax}`
  }

  if (count === 2) {
    return `grid grid-cols-1 md:grid-cols-2 ${gap} mx-auto w-full ${twoMax}`
  }
  if (count === 3) {
    const orphanCenter =
      threeCols.includes('grid-cols-2') || threeCols.includes('lg:grid-cols-2')
        ? ' lp-cards-grid--orphan-center'
        : ''
    return `grid ${threeCols} ${gap} mx-auto w-full ${threeMax}${orphanCenter}`
  }
  return fullLayout
}

export type LandingUnitCardLayoutMetrics = {
  actionCount: number
  hasMapsEmbed: boolean
}

/** Unidades com mapa ou quantidade de ações muito diferente ficam empilhadas (1 coluna). */
export function shouldStackLandingUnitCards(
  metrics: LandingUnitCardLayoutMetrics[],
): boolean {
  if (metrics.length < 2) return false

  const mapsFlags = metrics.map((m) => m.hasMapsEmbed)
  if (mapsFlags.some(Boolean) && !mapsFlags.every(Boolean)) return true

  const counts = metrics.map((m) => m.actionCount)
  const min = Math.min(...counts)
  const max = Math.max(...counts)
  return max - min >= 2
}
