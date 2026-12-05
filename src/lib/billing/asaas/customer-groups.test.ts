import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  ASAAS_CUSTOMER_GROUP_NAME,
  resolveAsaasCustomerGroupNames,
  resolveAsaasPlanCustomerGroupName,
} from '@/lib/billing/asaas/constants'

describe('resolveAsaasPlanCustomerGroupName', () => {
  it('mapeia slugs cobráveis para nomes exatos do painel Asaas', () => {
    assert.equal(resolveAsaasPlanCustomerGroupName('basico'), 'Klieen - Basico')
    assert.equal(resolveAsaasPlanCustomerGroupName('pro'), 'Klieen - Pro')
    assert.equal(resolveAsaasPlanCustomerGroupName('clinica'), 'Klieen - Clínica')
    assert.equal(resolveAsaasPlanCustomerGroupName('apoiador'), 'Klieen - Apoiador')
    assert.equal(resolveAsaasPlanCustomerGroupName('enterprise'), 'Klieen - Enterprise')
  })

  it('retorna null para plano grátis', () => {
    assert.equal(resolveAsaasPlanCustomerGroupName('gratis'), null)
  })
})

describe('resolveAsaasCustomerGroupNames', () => {
  it('inclui sempre o grupo base Klieen', () => {
    assert.deepEqual(resolveAsaasCustomerGroupNames(null), [ASAAS_CUSTOMER_GROUP_NAME])
    assert.deepEqual(resolveAsaasCustomerGroupNames(undefined), [ASAAS_CUSTOMER_GROUP_NAME])
    assert.deepEqual(resolveAsaasCustomerGroupNames('gratis'), [ASAAS_CUSTOMER_GROUP_NAME])
  })

  it('inclui grupo do plano após o grupo base', () => {
    assert.deepEqual(resolveAsaasCustomerGroupNames('pro'), ['Klieen', 'Klieen - Pro'])
    assert.deepEqual(resolveAsaasCustomerGroupNames('clinica'), ['Klieen', 'Klieen - Clínica'])
  })
})
