import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  professionalsForManualBookingLocation,
  resolveManualBookingLocationId,
} from '@/lib/booking/manual-schedule-location'

const norte = { id: 'loc-norte', is_main: true }
const sul = { id: 'loc-sul', is_main: false }
const locations = [norte, sul]

const ana = { id: 'prof-ana', name: 'Dra. Ana' }
const bruno = { id: 'prof-bruno', name: 'Bruno' }
const clara = { id: 'prof-clara', name: 'Clara' }
const professionals = [ana, bruno, clara]

/** Ana só na unidade Norte; a Sul tem outros profissionais — o snap-back antigo impedia selecionar a Sul. */
const locationProfessionals = {
  'loc-norte': ['prof-ana', 'prof-clara'],
  'loc-sul': ['prof-bruno', 'prof-clara'],
}

describe('resolveManualBookingLocationId', () => {
  it('abre na unidade principal quando o profissional atende lá', () => {
    assert.equal(
      resolveManualBookingLocationId({
        locations,
        locationProfessionals,
        professionalId: 'prof-ana',
      }),
      'loc-norte',
    )
  })

  it('abre na unidade do profissional quando ele não atende na principal', () => {
    assert.equal(
      resolveManualBookingLocationId({
        locations,
        locationProfessionals,
        professionalId: 'prof-bruno',
      }),
      'loc-sul',
    )
  })

  it('não impede escolher a unidade Sul depois — só define o default inicial', () => {
    const opened = resolveManualBookingLocationId({
      locations,
      locationProfessionals,
      professionalId: 'prof-ana',
    })
    assert.equal(opened, 'loc-norte')
    assert.equal(
      locationProfessionals['loc-sul']?.includes('prof-ana'),
      false,
      'mapa não inclui Ana na unidade Sul; o select do usuário deve prevalecer no modal',
    )
  })
})

describe('professionalsForManualBookingLocation', () => {
  it('mantém Ana na lista ao escolher a unidade Sul (agenda avulsa)', () => {
    const list = professionalsForManualBookingLocation({
      professionals,
      locationProfessionals,
      selectedLocationId: 'loc-sul',
      keepProfessionalIds: ['prof-ana'],
    })
    assert.deepEqual(
      list.map((p) => p.id),
      ['prof-ana', 'prof-bruno', 'prof-clara'],
    )
  })

  it('filtra pela unidade quando não há profissional a manter', () => {
    const list = professionalsForManualBookingLocation({
      professionals,
      locationProfessionals,
      selectedLocationId: 'loc-sul',
    })
    assert.deepEqual(
      list.map((p) => p.id),
      ['prof-bruno', 'prof-clara'],
    )
  })
})
