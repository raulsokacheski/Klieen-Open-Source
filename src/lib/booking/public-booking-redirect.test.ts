import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  canShowPublicBookingForm,
  hasPickablePublicBookingLocation,
  isPublicBookingRedirectLocation,
  normalizePublicBookingRedirectUrl,
  resolvePublicBookingRedirectUrl,
  shouldAutoSkipLocationStep,
  splitLocationsForPublicBooking,
} from './public-booking-redirect'

type Loc = {
  id: string
  name: string
  public_booking_redirect_enabled?: boolean | null
  public_booking_redirect_url?: string | null
}

describe('normalizePublicBookingRedirectUrl', () => {
  it('aceita https e remove barra final', () => {
    assert.equal(
      normalizePublicBookingRedirectUrl('https://app.klieen.com/clinica-y/schedule/', {
        allowLocalHttp: false,
      }),
      'https://app.klieen.com/clinica-y/schedule',
    )
  })

  it('adiciona https quando ausente', () => {
    assert.equal(
      normalizePublicBookingRedirectUrl('app.klieen.com/foo/schedule', { allowLocalHttp: false }),
      'https://app.klieen.com/foo/schedule',
    )
  })

  it('rejeita http fora de localhost', () => {
    assert.equal(
      normalizePublicBookingRedirectUrl('http://evil.example/schedule', { allowLocalHttp: true }),
      null,
    )
  })

  it('aceita http localhost em dev', () => {
    assert.equal(
      normalizePublicBookingRedirectUrl('http://localhost:3000/foo/schedule', {
        allowLocalHttp: true,
      }),
      'http://localhost:3000/foo/schedule',
    )
  })
})

describe('isPublicBookingRedirectLocation', () => {
  it('exige toggle e url valida', () => {
    assert.equal(
      isPublicBookingRedirectLocation({
        public_booking_redirect_enabled: true,
        public_booking_redirect_url: 'https://app.klieen.com/x/schedule',
      }),
      true,
    )
    assert.equal(
      isPublicBookingRedirectLocation({
        public_booking_redirect_enabled: true,
        public_booking_redirect_url: '',
      }),
      false,
    )
    assert.equal(
      isPublicBookingRedirectLocation({
        public_booking_redirect_enabled: false,
        public_booking_redirect_url: 'https://app.klieen.com/x/schedule',
      }),
      false,
    )
  })
})

describe('splitLocationsForPublicBooking', () => {
  const locA: Loc = { id: 'a', name: 'Cidade A' }
  const locB: Loc = {
    id: 'b',
    name: 'Clinica Y',
    public_booking_redirect_enabled: true,
    public_booking_redirect_url: 'https://app.klieen.com/y/schedule',
  }
  const locC: Loc = { id: 'c', name: 'Cidade C' }

  it('separa internas e redirect', () => {
    const map = { a: ['p1'], c: ['p1'] }
    const { internal, redirect } = splitLocationsForPublicBooking([locA, locB, locC], map)
    assert.deepEqual(internal.map((l) => l.id), ['a', 'c'])
    assert.deepEqual(redirect.map((l) => l.id), ['b'])
  })

  it('redirect tem prioridade no passo publico mesmo com agenda interna', () => {
    const map = { b: ['p1'] }
    const { internal, redirect } = splitLocationsForPublicBooking([locB], map)
    assert.deepEqual(internal, [])
    assert.deepEqual(redirect.map((l) => l.id), ['b'])
  })
})

describe('shouldAutoSkipLocationStep', () => {
  const locA: Loc = { id: 'a', name: 'A' }
  const locB: Loc = {
    id: 'b',
    name: 'B',
    public_booking_redirect_enabled: true,
    public_booking_redirect_url: 'https://app.klieen.com/y/schedule',
  }

  it('auto-skip so com 1 interna e zero redirect', () => {
    assert.equal(shouldAutoSkipLocationStep([locA], { a: ['p1'] }), true)
    assert.equal(shouldAutoSkipLocationStep([locA, locB], { a: ['p1'] }), false)
    assert.equal(shouldAutoSkipLocationStep([locB], {}), false)
    assert.equal(shouldAutoSkipLocationStep([locA], {}), false)
  })
})

describe('hasPickablePublicBookingLocation', () => {
  it('true se ha interna ou redirect', () => {
    const redirectOnly: Loc = {
      id: 'b',
      name: 'B',
      public_booking_redirect_enabled: true,
      public_booking_redirect_url: 'https://app.klieen.com/y/schedule',
    }
    assert.equal(hasPickablePublicBookingLocation([redirectOnly], {}), true)
    assert.equal(hasPickablePublicBookingLocation([], {}), false)
  })

  it('unidade interna sem profissional com horário não é escolhível', () => {
    const locA: Loc = { id: 'a', name: 'A' }
    assert.equal(hasPickablePublicBookingLocation([locA], {}), false)
  })
})

describe('canShowPublicBookingForm', () => {
  const locA: Loc = { id: 'a', name: 'A' }
  const redirectOnly: Loc = {
    id: 'b',
    name: 'B',
    public_booking_redirect_enabled: true,
    public_booking_redirect_url: 'https://app.klieen.com/y/schedule',
  }

  it('recusa conta nova: tem unidade, mas ninguém com horário', () => {
    assert.equal(
      canShowPublicBookingForm({
        bookableProfessionalCount: 0,
        locations: [locA],
        locationProfessionals: {},
      }),
      false,
    )
  })

  it('abre quando há profissional com horário', () => {
    assert.equal(
      canShowPublicBookingForm({
        bookableProfessionalCount: 1,
        locations: [locA],
        locationProfessionals: { a: ['p1'] },
      }),
      true,
    )
  })

  it('abre só-redirect mesmo sem agenda interna', () => {
    assert.equal(
      canShowPublicBookingForm({
        bookableProfessionalCount: 0,
        locations: [redirectOnly],
        locationProfessionals: {},
      }),
      true,
    )
  })
})

describe('resolvePublicBookingRedirectUrl', () => {
  it('retorna url normalizada quando ativo', () => {
    assert.equal(
      resolvePublicBookingRedirectUrl({
        public_booking_redirect_enabled: true,
        public_booking_redirect_url: 'app.klieen.com/x/',
      }),
      'https://app.klieen.com/x',
    )
  })
})
