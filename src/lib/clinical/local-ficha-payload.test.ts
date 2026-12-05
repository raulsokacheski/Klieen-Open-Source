import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { localClinicalPayloadIsEmpty, parseLocalClinicalPayload } from './local-ficha-payload'

describe('parseLocalClinicalPayload', () => {
  it('ignora lixo e corta em 2000 caracteres', () => {
    const parsed = parseLocalClinicalPayload({ queixa: 'x'.repeat(2001), extra: 1, refracao: 2 })
    assert.equal(parsed.queixa.length, 2000)
    assert.equal(parsed.refracao, '')
    assert.equal(parsed.conduta, '')
  })

  it('trata payload vazio', () => {
    assert.equal(localClinicalPayloadIsEmpty(parseLocalClinicalPayload(null)), true)
    assert.equal(localClinicalPayloadIsEmpty(parseLocalClinicalPayload({ queixa: '  ' })), true)
    assert.equal(localClinicalPayloadIsEmpty(parseLocalClinicalPayload({ conduta: 'retorno' })), false)
  })
})
