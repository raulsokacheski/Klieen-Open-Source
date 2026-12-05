import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  nearAddHasValue,
  prescriptionHasNearSection,
  prescriptionTableHasDegree,
} from '@/lib/clinical-documents/format/prescription-near'
import { emptyNearAdd, emptyPrescriptionTable } from '@/lib/clinical-documents/types/prescription'

describe('prescriptionHasNearSection', () => {
  it('some quando modo ADD sem valor escrito', () => {
    assert.equal(
      prescriptionHasNearSection({
        nearMode: 'add',
        near: emptyPrescriptionTable(),
        nearAdd: emptyNearAdd(),
      }),
      false,
    )
  })

  it('mostra ADD quando há valor AO', () => {
    assert.equal(
      prescriptionHasNearSection({
        nearMode: 'add',
        near: emptyPrescriptionTable(),
        nearAdd: { ...emptyNearAdd(), ao: '+2.00', od: '+2.00', oe: '+2.00' },
      }),
      true,
    )
  })

  it('some quando modo tabela sem grau', () => {
    assert.equal(
      prescriptionHasNearSection({
        nearMode: 'table',
        near: emptyPrescriptionTable(),
        nearAdd: emptyNearAdd(),
      }),
      false,
    )
  })

  it('mostra tabela quando há esférico de perto', () => {
    const near = emptyPrescriptionTable()
    near.od.spherical = '+1.50'
    assert.equal(
      prescriptionHasNearSection({
        nearMode: 'table',
        near,
        nearAdd: emptyNearAdd(),
      }),
      true,
    )
  })

  it('óculos só perto sem grau some a seção', () => {
    assert.equal(
      prescriptionHasNearSection({
        nearMode: 'add',
        glassesOnlyForNear: true,
        near: emptyPrescriptionTable(),
        nearAdd: { ...emptyNearAdd(), ao: '+2.00' },
      }),
      false,
    )
  })
})

describe('nearAddHasValue / prescriptionTableHasDegree', () => {
  it('detecta ADD por olho separado', () => {
    assert.equal(nearAddHasValue({ separateEyes: true, ao: '', od: '', oe: '+1.00' }), true)
    assert.equal(nearAddHasValue({ separateEyes: true, ao: '', od: '', oe: '' }), false)
  })

  it('ignora DNP sozinho na tabela de grau', () => {
    const near = emptyPrescriptionTable()
    near.od.dnp = '32'
    assert.equal(prescriptionTableHasDegree(near), false)
  })
})
