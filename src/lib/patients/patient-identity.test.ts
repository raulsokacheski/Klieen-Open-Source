import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildPatientClientKey,
  buildPatientUniqueKey,
  parsePatientClientKey,
  patientNamesMatch,
} from '@/lib/patients/patient-identity'
import {
  normalizePatientDisplayName,
  normalizePatientNameForKey,
  normalizePatientNameInput,
} from '@/lib/patients/normalize-patient-name'

describe('normalizePatientDisplayName', () => {
  it('converte para maiúsculas e remove acentos', () => {
    assert.equal(normalizePatientDisplayName('José da Silva'), 'JOSE DA SILVA')
  })

  it('colapsa espaços e faz trim', () => {
    assert.equal(normalizePatientDisplayName('  maria   souza  '), 'MARIA SOUZA')
  })
})

describe('normalizePatientNameInput', () => {
  it('remove acentos e maiúsculas sem trim', () => {
    assert.equal(normalizePatientNameInput('José '), 'JOSE ')
  })

  it('não trunca nome composto completo', () => {
    assert.equal(
      normalizePatientNameInput('maria clara oliveira de arruda'),
      'MARIA CLARA OLIVEIRA DE ARRUDA',
    )
  })
})

describe('normalizePatientNameForKey', () => {
  it('gera chave minúscula sem acentos', () => {
    assert.equal(normalizePatientNameForKey('José da Silva'), 'jose da silva')
  })
})

describe('patientNamesMatch', () => {
  it('ignora maiúsculas, acentos e espaços extras', () => {
    assert.equal(patientNamesMatch('João  Silva', 'joao silva'), true)
    assert.equal(patientNamesMatch('José', 'JOSE'), true)
  })

  it('distingue nomes diferentes', () => {
    assert.equal(patientNamesMatch('João Silva', 'Maria Souza'), false)
  })
})

describe('buildPatientClientKey', () => {
  it('combina telefone e nome normalizado sem acentos', () => {
    assert.equal(
      buildPatientClientKey('5511999887766', 'Maria Souza'),
      '5511999887766:maria souza',
    )
  })

  it('mesmo telefone e nomes diferentes geram chaves diferentes', () => {
    const a = buildPatientClientKey('11999887766', 'João Silva')
    const b = buildPatientClientKey('11999887766', 'Maria Souza')
    assert.notEqual(a, b)
  })

  it('mesmo par telefone+nome gera mesma chave com ou sem acento', () => {
    const a = buildPatientClientKey('5511999887766', 'João Silva')
    const b = buildPatientClientKey('(11) 99988-7766', '  JOAO   SILVA  ')
    assert.equal(a, b)
    assert.equal(a, '5511999887766:joao silva')
  })
})

describe('parsePatientClientKey', () => {
  it('parseia chave composta', () => {
    assert.deepEqual(parsePatientClientKey('5511999887766:maria souza'), {
      kind: 'identity',
      phoneDigits: '5511999887766',
      normalizedName: 'maria souza',
    })
  })

  it('parseia manual:{uuid}', () => {
    assert.deepEqual(parsePatientClientKey('manual:abc-123'), {
      kind: 'manual',
      manualId: 'abc-123',
    })
  })

  it('parseia chave legada só telefone', () => {
    assert.deepEqual(parsePatientClientKey('5511999887766'), {
      kind: 'legacy-phone',
      phoneDigits: '5511999887766',
    })
  })
})

describe('buildPatientUniqueKey', () => {
  it('usa mesmo formato da chave de cliente', () => {
    assert.equal(
      buildPatientUniqueKey('11999887766', 'Ana Costa'),
      buildPatientClientKey('11999887766', 'Ana Costa'),
    )
  })
})
