import test from 'node:test'
import assert from 'node:assert/strict'

import { uppercaseTypedValue } from './uppercase-typed-input'

test('uppercaseTypedValue converte texto pt-BR para caixa alta', () => {
  assert.equal(uppercaseTypedValue('João da Silva'), 'JOÃO DA SILVA')
  assert.equal(uppercaseTypedValue('ação'), 'AÇÃO')
  assert.equal(uppercaseTypedValue(''), '')
})
