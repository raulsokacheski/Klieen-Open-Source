import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatServicePriceCents,
  formatServicePricePhrase,
  resolveServicePriceDisplay,
} from '@/lib/booking/service-price-display'

describe('resolveServicePriceDisplay', () => {
  it('esconde quando o link pede para não mostrar', () => {
    const display = resolveServicePriceDisplay({
      priceCents: 9900,
      isCampaignOnly: true,
      showPrice: false,
    })
    assert.equal(display.visible, false)
  })

  it('esconde quando o serviço não tem preço', () => {
    assert.equal(resolveServicePriceDisplay({ priceCents: null }).visible, false)
  })

  it('marca campanha com valor como por apenas', () => {
    const display = resolveServicePriceDisplay({
      priceCents: 8000,
      isCampaignOnly: true,
    })
    assert.equal(
      formatServicePricePhrase(display),
      `Por apenas ${formatServicePriceCents(8000)}`,
    )
  })

  it('mostra o valor sem destaque em serviço comum', () => {
    const display = resolveServicePriceDisplay({ priceCents: 15000, isCampaignOnly: false })
    assert.equal(display.visible, true)
    if (display.visible) {
      assert.equal(display.promotional, false)
      assert.equal(display.lead, null)
    }
  })

  it('trata preço zero como gratuito', () => {
    const display = resolveServicePriceDisplay({ priceCents: 0, isCampaignOnly: true })
    assert.equal(formatServicePricePhrase(display), 'Gratuito')
  })
})
