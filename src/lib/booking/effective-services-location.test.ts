import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeBaseServicesForBookingWithLinks,
  computeEffectiveServicesAtLocation,
  isProfessionalLinkedToServiceAtLocation,
  isServiceAvailableAtLocation,
  type ProfessionalServiceLinkRow,
} from './effective-services'

const catalog = [
  { id: 's-global', name: 'Consulta', location_id: null },
  { id: 's-multi', name: 'Exame', location_ids: ['loc-x', 'loc-y'] },
  { id: 's-x', name: 'Exame legado', location_id: 'loc-x' },
  { id: 's-y', name: 'Exame legado Y', location_id: 'loc-y' },
]

const prof = 'prof-1'

describe('isServiceAvailableAtLocation', () => {
  it('serviço global visível em qualquer unidade', () => {
    assert.equal(isServiceAvailableAtLocation(catalog[0], 'loc-x'), true)
    assert.equal(isServiceAvailableAtLocation(catalog[0], null), true)
  })

  it('serviço de unidade só na unidade correta', () => {
    assert.equal(isServiceAvailableAtLocation(catalog[2], 'loc-x'), true)
    assert.equal(isServiceAvailableAtLocation(catalog[2], 'loc-y'), false)
  })

  it('serviço com várias unidades via location_ids', () => {
    assert.equal(isServiceAvailableAtLocation(catalog[1], 'loc-x'), true)
    assert.equal(isServiceAvailableAtLocation(catalog[1], 'loc-y'), true)
    assert.equal(isServiceAvailableAtLocation(catalog[1], 'loc-z'), false)
  })
})

describe('isProfessionalLinkedToServiceAtLocation', () => {
  const links: ProfessionalServiceLinkRow[] = [
    { professional_id: prof, service_id: 's-global', location_id: null },
    { professional_id: prof, service_id: 's-x', location_id: 'loc-x' },
  ]

  it('link global vale em qualquer unidade', () => {
    assert.equal(isProfessionalLinkedToServiceAtLocation(prof, 's-global', 'loc-y', links), true)
  })

  it('link por unidade só na unidade configurada', () => {
    assert.equal(isProfessionalLinkedToServiceAtLocation(prof, 's-x', 'loc-x', links), true)
    assert.equal(isProfessionalLinkedToServiceAtLocation(prof, 's-x', 'loc-y', links), false)
  })

  it('sem locationId exige link global', () => {
    assert.equal(isProfessionalLinkedToServiceAtLocation(prof, 's-x', null, links), false)
    assert.equal(isProfessionalLinkedToServiceAtLocation(prof, 's-global', null, links), true)
  })
})

describe('computeBaseServicesForBookingWithLinks', () => {
  const links: ProfessionalServiceLinkRow[] = [
    { professional_id: prof, service_id: 's-x', location_id: 'loc-x' },
    { professional_id: prof, service_id: 's-y', location_id: 'loc-y' },
  ]

  it('filtra catálogo por unidade selecionada', () => {
    const atX = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-x')
    assert.deepEqual(
      atX.map(s => s.id),
      ['s-x']
    )

    const atY = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-y')
    assert.deepEqual(
      atY.map(s => s.id),
      ['s-y']
    )
  })

  it('serviço multi-unidade aparece em cada unidade vinculada', () => {
    const links: ProfessionalServiceLinkRow[] = [
      { professional_id: prof, service_id: 's-multi', location_id: null },
    ]
    const atX = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-x')
    assert.deepEqual(atX.map(s => s.id), ['s-multi'])
    const atZ = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-z')
    assert.equal(atZ.length, 0)
  })
})

describe('computeEffectiveServicesAtLocation', () => {
  it('duas variantes Exame em unidades diferentes', () => {
    const links: ProfessionalServiceLinkRow[] = [
      { professional_id: prof, service_id: 's-x', location_id: 'loc-x' },
      { professional_id: prof, service_id: 's-y', location_id: 'loc-y' },
    ]

    const baseX = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-x')
    const effX = computeEffectiveServicesAtLocation({ id: prof }, 'loc-x', baseX, links)
    assert.equal(effX.length, 1)
    assert.equal(effX[0].id, 's-x')

    const baseY = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-y')
    const effY = computeEffectiveServicesAtLocation({ id: prof }, 'loc-y', baseY, links)
    assert.equal(effY[0].id, 's-y')
  })

  it('unidade sem vínculo oculta serviço', () => {
    const links: ProfessionalServiceLinkRow[] = [
      { professional_id: prof, service_id: 's-x', location_id: 'loc-x' },
    ]
    const base = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-y')
    const eff = computeEffectiveServicesAtLocation({ id: prof }, 'loc-y', base, links)
    assert.equal(eff.length, 0)
  })

  it('retrocompat: link global funciona em qualquer unidade', () => {
    const links: ProfessionalServiceLinkRow[] = [
      { professional_id: prof, service_id: 's-global', location_id: null },
    ]
    const base = computeBaseServicesForBookingWithLinks(catalog, links, 'loc-x')
    const eff = computeEffectiveServicesAtLocation({ id: prof }, 'loc-x', base, links)
    assert.deepEqual(
      eff.map(s => s.id),
      ['s-global']
    )
  })
})
