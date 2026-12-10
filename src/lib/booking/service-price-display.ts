export function formatServicePriceCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export type ServicePriceDisplay =
  | { visible: false }
  | {
      visible: true
      amount: string
      /** Serviço de campanha com valor acima de zero — “Por apenas”. */
      promotional: boolean
      lead: 'Por apenas' | null
    }

/** Preço informativo do serviço. `showPrice: false` esconde mesmo com valor cadastrado. */
export function resolveServicePriceDisplay(input: {
  priceCents: number | null | undefined
  isCampaignOnly?: boolean
  showPrice?: boolean
}): ServicePriceDisplay {
  if (input.showPrice === false) return { visible: false }
  if (input.priceCents == null) return { visible: false }
  const cents = Number(input.priceCents)
  if (!Number.isFinite(cents) || cents < 0) return { visible: false }

  if (cents === 0) {
    return { visible: true, amount: 'Gratuito', promotional: false, lead: null }
  }

  const promotional = input.isCampaignOnly === true
  return {
    visible: true,
    amount: formatServicePriceCents(cents),
    promotional,
    lead: promotional ? 'Por apenas' : null,
  }
}

export function formatServicePricePhrase(display: ServicePriceDisplay): string | null {
  if (!display.visible) return null
  return display.lead ? `${display.lead} ${display.amount}` : display.amount
}
