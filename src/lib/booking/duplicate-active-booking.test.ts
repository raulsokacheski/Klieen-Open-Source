import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { normalizePatientNameForDuplicateCheck } from '@/lib/booking/duplicate-active-booking'

describe('normalizePatientNameForDuplicateCheck (guest duplicate key)', () => {
  it('mesmo telefone exige nome igual para considerar duplicata', () => {
    const nameA = normalizePatientNameForDuplicateCheck('João Silva')
    const nameB = normalizePatientNameForDuplicateCheck('Maria Souza')
    assert.notEqual(nameA, nameB)
    assert.equal(nameA, normalizePatientNameForDuplicateCheck('  JOAO   SILVA  '))
  })

  it('ignora acentos e caixa no nome', () => {
    assert.equal(
      normalizePatientNameForDuplicateCheck('José da Silva'),
      normalizePatientNameForDuplicateCheck('JOSE DA SILVA'),
    )
  })
})
