import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { amountDigitsForBillingSplit } from './consultation-billing'

describe('amountDigitsForBillingSplit', () => {
  it('usa o total quando há uma forma e a linha está vazia', () => {
    assert.equal(amountDigitsForBillingSplit('', '15000', 1), '15000')
  })

  it('preserva o valor da linha quando preenchido', () => {
    assert.equal(amountDigitsForBillingSplit('8000', '15000', 1), '8000')
  })

  it('não inventa valor se há várias formas', () => {
    assert.equal(amountDigitsForBillingSplit('', '15000', 2), '')
  })
})
