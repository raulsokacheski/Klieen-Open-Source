import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatPatientContactPhone,
  parseContactPhoneAvailableFlag,
  PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL,
} from '@/lib/patients/contact-phone'

describe('parseContactPhoneAvailableFlag', () => {
  it('interpreta no/false/0 como indisponível', () => {
    assert.equal(parseContactPhoneAvailableFlag('no'), false)
    assert.equal(parseContactPhoneAvailableFlag('false'), false)
    assert.equal(parseContactPhoneAvailableFlag('0'), false)
  })

  it('default true para valores ausentes ou yes', () => {
    assert.equal(parseContactPhoneAvailableFlag('yes'), true)
    assert.equal(parseContactPhoneAvailableFlag(null), true)
    assert.equal(parseContactPhoneAvailableFlag(undefined), true)
  })
})

describe('formatPatientContactPhone', () => {
  it('mostra label quando sem telefone', () => {
    assert.equal(
      formatPatientContactPhone('', false),
      PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL,
    )
  })

  it('mostra telefone quando disponível', () => {
    assert.equal(formatPatientContactPhone('5511999887766', true), '5511999887766')
  })
})
