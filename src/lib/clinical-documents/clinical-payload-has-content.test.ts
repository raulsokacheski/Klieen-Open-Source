import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { clinicalPayloadHasTypedContent } from '@/lib/clinical-documents/clinical-payload-has-content'
import { createEmptyClinicalRecord } from '@/lib/clinical-documents/types/clinical-record'
import { createEmptyOpticalResponsibilityTerm } from '@/lib/clinical-documents/types/declaration'
import { createEmptyPrescription } from '@/lib/clinical-documents/types/prescription'

describe('clinicalPayloadHasTypedContent', () => {
  it('ficha vazia / só prefill não conta', () => {
    const record = createEmptyClinicalRecord()
    record.patient.fullName = 'Maria Silva'
    record.footer.city = 'Curitiba'
    record.header.professionalName = 'Dr. Teste'
    assert.equal(clinicalPayloadHasTypedContent(record), false)
  })

  it('1 letra em campo clínico já conta', () => {
    const record = createEmptyClinicalRecord()
    record.conclusion.diagnosis = 'a'
    assert.equal(clinicalPayloadHasTypedContent(record), true)
  })

  it('1 caractere na RX conta', () => {
    const record = createEmptyClinicalRecord()
    record.finalRx.far.od.spherical = '-'
    assert.equal(clinicalPayloadHasTypedContent(record), true)
  })

  it('termo só com texto padrão não conta', () => {
    const term = createEmptyOpticalResponsibilityTerm()
    term.patient.fullName = 'Maria Silva'
    assert.equal(clinicalPayloadHasTypedContent(term), false)
  })

  it('1 letra no termo conta', () => {
    const term = createEmptyOpticalResponsibilityTerm()
    term.solicitanteDocument = '1'
    assert.equal(clinicalPayloadHasTypedContent(term), true)
  })

  it('receita vazia não conta; 1 grau conta', () => {
    const rx = createEmptyPrescription()
    rx.patient.fullName = 'Maria'
    assert.equal(clinicalPayloadHasTypedContent(rx), false)
    rx.far.od.spherical = '1'
    assert.equal(clinicalPayloadHasTypedContent(rx), true)
  })
})
