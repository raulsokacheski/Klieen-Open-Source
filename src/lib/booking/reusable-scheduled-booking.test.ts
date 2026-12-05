import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  matchesWalkInPatient,
  pickClosestScheduledBookingId,
} from './reusable-scheduled-booking'

describe('matchesWalkInPatient', () => {
  const jair = {
    id: 'a',
    patient_name: 'JAIR APARECIDO DE LIMA',
    patient_phone: '554399366972',
    business_patient_id: 'bp-1',
    preferred_time: '10:00:00',
  }

  it('casa por telefone mesmo com formatação diferente', () => {
    assert.equal(
      matchesWalkInPatient(jair, { name: 'Outro', phone: '4399366972' }),
      true,
    )
  })

  it('casa por nome normalizado', () => {
    assert.equal(
      matchesWalkInPatient(jair, { name: 'Jair Aparecido de Lima', phone: '' }),
      true,
    )
  })

  it('casa por business_patient_id', () => {
    assert.equal(
      matchesWalkInPatient(jair, {
        name: 'X',
        phone: '',
        businessPatientId: 'bp-1',
      }),
      true,
    )
  })

  it('não casa paciente diferente', () => {
    assert.equal(
      matchesWalkInPatient(jair, { name: 'RAISSA MELLO', phone: '5543991822098' }),
      false,
    )
  })
})

describe('pickClosestScheduledBookingId', () => {
  it('devolve o único candidato', () => {
    assert.equal(
      pickClosestScheduledBookingId([{ id: 'only', preferred_time: '10:00' }], '10:12'),
      'only',
    )
  })

  it('escolhe o horário mais próximo de agora', () => {
    const rows = [
      { id: 'ten', preferred_time: '10:00:00' },
      { id: 'eleven', preferred_time: '11:00:00' },
    ]
    assert.equal(pickClosestScheduledBookingId(rows, '10:12'), 'ten')
    assert.equal(pickClosestScheduledBookingId(rows, '10:50'), 'eleven')
  })

  it('lista vazia → null', () => {
    assert.equal(pickClosestScheduledBookingId([], '10:00'), null)
  })
})
