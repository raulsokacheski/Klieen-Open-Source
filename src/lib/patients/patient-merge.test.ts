import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  PATIENT_MERGE_CASCADE_TABLES,
  PATIENT_MERGE_STEPS,
  countProntuariosForPatient,
  mergeModulePayload,
  runPatientMergeSim,
  type PatientMergeSimStore,
} from '@/lib/patients/patient-merge'

function freshStore(): PatientMergeSimStore {
  return {
    patients: new Set(['src', 'tgt']),
    aliases: [
      { patientId: 'src', phone: '11999990001', name: 'joao a' },
      { patientId: 'tgt', phone: '11999990002', name: 'joao b' },
    ],
    bookings: [
      { id: 'b1', patientId: 'src' },
      { id: 'b2', patientId: 'tgt' },
    ],
    manuals: [{ id: 'm1', patientId: 'src' }],
    prontuarios: [
      {
        id: 'pp-src',
        patientId: 'src',
        schemaId: 'schema-opt',
        modules: {
          personal: { cpf: '111', notes: 'origem' },
          av: { od: '20/20' },
        },
        notes: ['note-src'],
        files: ['file-src'],
        evolucao: ['evo-src'],
        snapshots: ['snap-src'],
      },
      {
        id: 'pp-tgt',
        patientId: 'tgt',
        schemaId: 'schema-opt',
        modules: {
          personal: { cpf: '222', notes: '' },
        },
        notes: ['note-tgt'],
        files: [],
        evolucao: [],
        snapshots: [],
      },
    ],
    clinicalFichas: [{ id: 'ficha-src', patientId: 'src' }],
    clinicalDocs: [{ id: 'doc-src', patientId: 'src' }],
    archives: [{ id: 'arch-src', patientId: 'src' }],
    cpfByPatient: new Map([
      ['src', '52998224725'],
      ['tgt', null],
    ]),
    personProfileByPatient: new Map([
      ['src', 'profile-1'],
      ['tgt', null],
    ]),
  }
}

describe('PATIENT_MERGE_STEPS / CASCADE inventory', () => {
  it('inclui tabelas clínicas CASCADE antes do delete', () => {
    assert.ok(PATIENT_MERGE_STEPS.includes('reassign_clinical_cascade'))
    assert.ok(PATIENT_MERGE_STEPS.includes('merge_prontuarios'))
    assert.equal(
      PATIENT_MERGE_STEPS.indexOf('merge_prontuarios') <
        PATIENT_MERGE_STEPS.indexOf('delete_source'),
      true,
    )
    assert.equal(
      PATIENT_MERGE_STEPS.indexOf('reassign_clinical_cascade') <
        PATIENT_MERGE_STEPS.indexOf('delete_source'),
      true,
    )
    assert.equal(
      PATIENT_MERGE_STEPS.indexOf('delete_source') <
        PATIENT_MERGE_STEPS.indexOf('copy_cpf_if_needed'),
      true,
    )
    assert.deepEqual([...PATIENT_MERGE_CASCADE_TABLES], [
      'clinical_ficha_records',
      'clinical_documents',
      'external_clinical_archives',
    ])
  })
})

describe('mergeModulePayload', () => {
  it('destino prevalece; origem preenche vazios', () => {
    assert.deepEqual(
      mergeModulePayload({ cpf: '222', notes: '' }, { cpf: '111', notes: 'origem', extra: 1 }),
      { cpf: '222', notes: 'origem', extra: 1 },
    )
  })
})

describe('runPatientMergeSim — regressão do bug legado', () => {
  it('legado: apaga fichas/documentos/arquivos no CASCADE do delete', () => {
    const store = freshStore()
    const res = runPatientMergeSim(store, {
      sourceId: 'src',
      targetId: 'tgt',
      legacyBuggy: true,
    })
    assert.equal(res.ok, true)
    assert.equal(store.patients.has('src'), false)
    assert.equal(store.clinicalFichas.length, 0)
    assert.equal(store.clinicalDocs.length, 0)
    assert.equal(store.archives.length, 0)
  })

  it('legado: deixa prontuários duplicados do mesmo schema (merge vira no-op)', () => {
    const store = freshStore()
    runPatientMergeSim(store, {
      sourceId: 'src',
      targetId: 'tgt',
      legacyBuggy: true,
    })
    assert.equal(countProntuariosForPatient(store, 'tgt', 'schema-opt'), 2)
    const notes = store.prontuarios.flatMap(p => p.notes)
    // notes da origem ficam num prontuário separado, sem fusão
    assert.ok(notes.includes('note-src'))
    assert.ok(notes.includes('note-tgt'))
  })
})

describe('runPatientMergeSim — caminho corrigido', () => {
  it('preserva fichas, documentos e arquivos externos no destino', () => {
    const store = freshStore()
    const res = runPatientMergeSim(store, { sourceId: 'src', targetId: 'tgt' })
    assert.equal(res.ok, true)
    assert.equal(store.patients.has('src'), false)
    assert.equal(store.patients.has('tgt'), true)
    assert.equal(store.clinicalFichas.length, 1)
    assert.equal(store.clinicalFichas[0]?.patientId, 'tgt')
    assert.equal(store.clinicalDocs[0]?.patientId, 'tgt')
    assert.equal(store.archives[0]?.patientId, 'tgt')
  })

  it('funde um único prontuário por schema e agrega notas/módulos', () => {
    const store = freshStore()
    runPatientMergeSim(store, { sourceId: 'src', targetId: 'tgt' })
    assert.equal(countProntuariosForPatient(store, 'tgt', 'schema-opt'), 1)
    const pp = store.prontuarios.find(p => p.patientId === 'tgt')
    assert.ok(pp)
    assert.deepEqual(pp!.notes.sort(), ['note-src', 'note-tgt'].sort())
    assert.ok(pp!.files.includes('file-src'))
    assert.ok(pp!.evolucao.includes('evo-src'))
    assert.ok(pp!.snapshots.includes('snap-src'))
    assert.equal(pp!.modules.personal?.cpf, '222')
    assert.equal(pp!.modules.personal?.notes, 'origem')
    assert.equal(pp!.modules.av?.od, '20/20')
  })

  it('reaponta bookings/manuals e copia CPF + person_profile se destino vazio', () => {
    const store = freshStore()
    runPatientMergeSim(store, { sourceId: 'src', targetId: 'tgt' })
    assert.equal(store.bookings.every(b => b.patientId === 'tgt'), true)
    assert.equal(store.manuals[0]?.patientId, 'tgt')
    assert.equal(store.cpfByPatient.get('tgt'), '52998224725')
    assert.equal(store.personProfileByPatient.get('tgt'), 'profile-1')
    assert.equal(store.aliases.every(a => a.patientId === 'tgt'), true)
  })

  it('não apaga destino nem cria paciente fantasma', () => {
    const store = freshStore()
    runPatientMergeSim(store, { sourceId: 'src', targetId: 'tgt' })
    assert.deepEqual([...store.patients], ['tgt'])
  })
})
