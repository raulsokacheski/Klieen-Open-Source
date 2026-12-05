import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { clinicalRecordHasPrescribedRx } from '@/lib/clinical-documents/clinical-record-has-prescribed-rx'
import { createEmptyClinicalRecord } from '@/lib/clinical-documents/types/clinical-record'

describe('clinicalRecordHasPrescribedRx', () => {
  it('retorna false quando RX final está vazio', () => {
    const record = createEmptyClinicalRecord()
    assert.equal(clinicalRecordHasPrescribedRx(record), false)
  })

  it('detecta grau na tabela de longe', () => {
    const record = createEmptyClinicalRecord()
    record.finalRx.far.od.spherical = '-1.00'
    assert.equal(clinicalRecordHasPrescribedRx(record), true)
  })

  it('detecta ADD no modo perto por adição', () => {
    const record = createEmptyClinicalRecord()
    record.finalRx.nearMode = 'add'
    record.finalRx.nearAdd.ao = '+2.00'
    assert.equal(clinicalRecordHasPrescribedRx(record), true)
  })
})

/**
 * Checklist manual — /p/dashboard/patients?clientid=...
 * 1. Criar ficha avulsa → preview ao vivo no editor
 * 2. Finalizar ficha → modal → perguntar receita → sim/não
 * 3. Criar receita avulsa → Finalizar receita → adendo disponível
 * 4. Documentos de atendimento no grupo com data/hora corretas
 * 5. Declaração/recibo sem botão finalizar
 */
