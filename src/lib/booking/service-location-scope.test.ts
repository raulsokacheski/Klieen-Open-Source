import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { formatServiceLocationBadge } from './service-location-scope'

describe('formatServiceLocationBadge', () => {
  const names = new Map([
    ['a', 'Centro'],
    ['b', 'Filial Sul'],
    ['c', 'Promo Norte'],
  ])

  it('retorna null para serviço global', () => {
    assert.equal(formatServiceLocationBadge([], names), null)
  })

  it('usa tag compacta para uma unidade', () => {
    const badge = formatServiceLocationBadge(['a'], names)
    assert.equal(badge?.label, 'Por unidade')
    assert.match(badge?.title ?? '', /Centro/)
  })

  it('usa contagem para várias unidades sem listar nomes no label', () => {
    const badge = formatServiceLocationBadge(['a', 'b', 'c'], names)
    assert.equal(badge?.label, '3 unidades')
    assert.match(badge?.title ?? '', /Centro/)
    assert.match(badge?.title ?? '', /Promo Norte/)
    assert.doesNotMatch(badge?.label ?? '', /Centro/)
  })
})
