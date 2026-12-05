import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  canCreateClinicalDocumentType,
  canEditClinicalDocumentType,
  canEditClinicalFicha,
  canEndAttendanceSession,
  resolveClinicalDocumentAccessMode,
} from '@/lib/clinical-documents/clinical-document-access'

describe('clinical-document-access', () => {
  it('secretariado edita ficha e docs (sem receita); não encerra', () => {
    const mode = resolveClinicalDocumentAccessMode(true, false)
    assert.equal(mode, 'secretariado')
    assert.equal(canEditClinicalFicha(mode), true)
    assert.equal(canCreateClinicalDocumentType(mode, 'prescription'), false)
    assert.equal(canCreateClinicalDocumentType(mode, 'declaration'), true)
    assert.equal(canCreateClinicalDocumentType(mode, 'receipt'), true)
    assert.equal(canEditClinicalDocumentType(mode, 'declaration'), true)
    assert.equal(canEditClinicalDocumentType(mode, 'prescription'), false)
    assert.equal(canEndAttendanceSession(mode), false)
  })

  it('readOnly bloqueia criação e edição', () => {
    const mode = resolveClinicalDocumentAccessMode(false, true)
    assert.equal(canCreateClinicalDocumentType(mode, 'receipt'), false)
    assert.equal(canEditClinicalDocumentType(mode, 'receipt'), false)
    assert.equal(canEditClinicalFicha(mode), false)
    assert.equal(canEndAttendanceSession(mode), false)
  })

  it('profissional/owner tem acesso full e pode encerrar', () => {
    const mode = resolveClinicalDocumentAccessMode(false, false)
    assert.equal(mode, 'full')
    assert.equal(canEditClinicalFicha(mode), true)
    assert.equal(canCreateClinicalDocumentType(mode, 'declaration'), true)
    assert.equal(canCreateClinicalDocumentType(mode, 'receipt'), true)
    assert.equal(canEndAttendanceSession(mode), true)
  })

  it('receita exige ficha clínica ativa/liberada (flag explícito)', () => {
    const mode = resolveClinicalDocumentAccessMode(false, false)
    assert.equal(canCreateClinicalDocumentType(mode, 'prescription'), false)
    assert.equal(
      canCreateClinicalDocumentType(mode, 'prescription', { canUseClinicalPrescription: true }),
      true,
    )
    assert.equal(
      canEditClinicalDocumentType(mode, 'prescription', { canUseClinicalPrescription: false }),
      false,
    )
    assert.equal(
      canEditClinicalDocumentType(mode, 'prescription', { canUseClinicalPrescription: true }),
      true,
    )
  })
})
