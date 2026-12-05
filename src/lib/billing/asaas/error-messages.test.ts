import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mapAsaasBillingError, toAsaasUserFacingError } from '@/lib/billing/asaas/error-messages'

describe('mapAsaasBillingError', () => {
  it('prioriza descrição específica do Asaas em vez de fallback genérico de cartão', () => {
    const raw = JSON.stringify([
      { code: 'invalid_creditCard', description: 'Nome do portador inválido' },
    ])

    const mapped = mapAsaasBillingError(raw, 'Dados do cartão recusados. Verifique número, validade e CVV.')

    assert.equal(
      mapped.message,
      'Nome do titular do cartão inválido. Informe o nome completo como está impresso no cartão.',
    )
    assert.equal(mapped.checkoutStep, 3)
  })

  it('mantém mensagem específica por código quando o mapeamento não é genérico', () => {
    const raw = JSON.stringify([{ code: 'invalid_ccv', description: 'Código de segurança inválido' }])

    const mapped = mapAsaasBillingError(raw, 'fallback')

    assert.equal(mapped.message, 'CVV inválido. Verifique os 3 ou 4 dígitos no verso do cartão.')
    assert.equal(mapped.checkoutStep, 3)
  })

  it('repassa descrição desconhecida de cartão com ajuste de portador → titular', () => {
    const raw = JSON.stringify([
      { code: 'invalid_creditCard', description: 'Transação não autorizada pelo emissor' },
    ])

    const mapped = mapAsaasBillingError(raw, 'fallback')

    assert.equal(mapped.message, 'Transação não autorizada pelo emissor.')
    assert.equal(mapped.checkoutStep, 3)
  })
})

describe('toAsaasUserFacingError', () => {
  it('expõe errorStep para o checkout transparente', () => {
    const raw = JSON.stringify([
      { code: 'invalid_creditCard', description: 'Nome do portador inválido' },
    ])

    const result = toAsaasUserFacingError(400, raw, 'fallback')

    assert.equal(result.errorStep, 3)
    assert.match(result.error, /titular do cartão/i)
  })
})
