import { resolveServicePriceDisplay } from '@/lib/booking/service-price-display'

type Props = {
  priceCents: number | null | undefined
  isCampaignOnly?: boolean
  showPrice?: boolean
  /** hero: topo do link. banner: faixa do resumo. inline: linha sob o nome. */
  variant: 'hero' | 'banner' | 'inline'
}

export function ServicePriceHighlight({
  priceCents,
  isCampaignOnly,
  showPrice = true,
  variant,
}: Props) {
  const price = resolveServicePriceDisplay({ priceCents, isCampaignOnly, showPrice })
  if (!price.visible) return null

  if (variant === 'banner') {
    if (!price.promotional || !price.lead) return null
    return (
      <div className="flex items-baseline justify-between gap-3 border-t border-primary/25 bg-primary/10 px-3 py-3 sm:px-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-primary">{price.lead}</p>
        <p className="text-xl font-black tabular-nums tracking-tight text-primary">{price.amount}</p>
      </div>
    )
  }

  if (variant === 'hero') {
    if (price.promotional && price.lead) {
      return (
        <p className="mt-3">
          <span className="inline-flex items-baseline gap-1.5 rounded-full bg-white px-3 py-1 text-[#003d4f] shadow-sm">
            <span className="text-[10px] font-bold uppercase tracking-wide">{price.lead}</span>
            <span className="text-sm font-black tabular-nums">{price.amount}</span>
          </span>
        </p>
      )
    }
    return (
      <span className="inline-flex max-w-full items-center rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white sm:text-xs">
        {price.amount}
      </span>
    )
  }

  if (price.promotional) return null

  return (
    <p className="mt-0.5 text-sm font-semibold tabular-nums text-primary">{price.amount}</p>
  )
}
