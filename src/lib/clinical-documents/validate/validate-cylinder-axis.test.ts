import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createEmptyClinicalRecord } from '@/lib/clinical-documents/types/clinical-record'
import { createEmptyPrescription } from '@/lib/clinical-documents/types/prescription'
import {
  findCylinderAxisIssuesInTable,
  getClinicalRecordCylinderAxisError,
  getPrescriptionCylinderAxisError,
  hasSignificantCylindrical,
} from '@/lib/clinical-documents/validate/validate-cylinder-axis'

describe('validate-cylinder-axis', () => {
  it('trata cilíndrico 0,00 como ausente de astigmatismo', () => {
    assert.equal(hasSignificantCylindrical('0.00'), false)
    assert.equal(hasSignificantCylindrical('-0.25'), true)
    assert.equal(hasSignificantCylindrical('?'), false)
  })

  it('detecta cilíndrico sem eixo na receita', () => {
    const rx = createEmptyPrescription()
    rx.far.od.cylindrical = '-1.00'
    assert.ok(getPrescriptionCylinderAxisError(rx))
  })

  it('aceita cilíndrico com eixo na receita', () => {
    const rx = createEmptyPrescription()
    rx.far.od.cylindrical = '-1.00'
    rx.far.od.axis = '90'
    assert.equal(getPrescriptionCylinderAxisError(rx), null)
  })

  it('detecta cilíndrico sem eixo na ficha clínica', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.finalRx.far.od.cylindrical = '-2.00'
    assert.ok(getClinicalRecordCylinderAxisError(ficha))
  })

  it('aceita ? no eixo quando há cilíndrico', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.refraction.far.od.cylindrical = '-1.00'
    ficha.refraction.far.od.axis = '?'
    assert.equal(getClinicalRecordCylinderAxisError(ficha), null)
  })

  it('valida grau de perto herdado na receita', () => {
    const rx = createEmptyPrescription()
    rx.far.od.cylindrical = '-1.00'
    rx.near.od.spherical = '-0.50'
    const issues = findCylinderAxisIssuesInTable(rx.near, rx.far)
    assert.equal(issues.length, 1)
    assert.equal(issues[0]?.eye, 'od')
  })
})
