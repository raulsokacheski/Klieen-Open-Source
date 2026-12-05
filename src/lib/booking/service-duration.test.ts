import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  isAllowedServiceDuration,
  parseServiceDurationMinutes,
  serviceDurationChoices,
} from './service-duration'

describe('isAllowedServiceDuration', () => {
  it('aceita 5, 15, 20 e 25 minutos', () => {
    for (const minutes of [5, 15, 20, 25, 30, 120]) {
      assert.equal(isAllowedServiceDuration(minutes), true, String(minutes))
    }
  })

  it('recusa valores fora do passo de 5', () => {
    for (const minutes of [0, 1, 4, 7, 12, 22, 23, -5, 20.5]) {
      assert.equal(isAllowedServiceDuration(minutes), false, String(minutes))
    }
  })
})

describe('parseServiceDurationMinutes', () => {
  it('lê inteiros válidos', () => {
    assert.equal(parseServiceDurationMinutes('20'), 20)
    assert.equal(parseServiceDurationMinutes(' 5 '), 5)
  })

  it('recusa texto que não é um inteiro no passo', () => {
    assert.equal(parseServiceDurationMinutes(''), null)
    assert.equal(parseServiceDurationMinutes('20.5'), null)
    assert.equal(parseServiceDurationMinutes('20abc'), null)
    assert.equal(parseServiceDurationMinutes('7'), null)
  })
})

describe('serviceDurationChoices', () => {
  it('começa em 5 e inclui 15, 20 e 25', () => {
    const choices = serviceDurationChoices(30)
    assert.deepEqual(choices, [5, 10, 15, 20, 25, 30])
  })
})
