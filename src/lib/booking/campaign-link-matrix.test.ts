import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildWorkingWeekdaysFromScheduleRows,
  filterCampaignOnlyServices,
  filterCampaignProfessionals,
  filterCampaignSelectableDates,
  isCampaignSelectionBookable,
  type CampaignLinkMatrix,
} from '@/lib/booking/campaign-link-matrix'
import { buildScheduleSlugRegistry } from '@/lib/booking/public-schedule-slug'
import { validatePublicSchedulePrefill } from '@/lib/booking/validate-schedule-prefill'

const baseScheduleAvailability: CampaignLinkMatrix['scheduleAvailability'] = {
  professionalClosedWeekdays: { p1: [] },
  locationProfessionalClosedWeekdays: {
    'loc-a': { p1: [0, 2, 3, 4, 5, 6] },
  },
  professionalWorkingWeekdays: {},
  locationProfessionalWorkingWeekdays: {
    'loc-a': { p1: [1] },
  },
  professionalOverrideDates: {},
  professionalOverrideDatesByLocation: {},
  professionalOverrideOnlyAtLocation: {},
  professionalRotationContext: {},
}

function buildTestMatrix(
  overrides: Partial<CampaignLinkMatrix> = {},
): CampaignLinkMatrix {
  return {
    locations: [{ id: 'loc-a', name: 'Centro', address_city: null, address_state: null }],
    professionals: [{ id: 'p1', name: 'Dr. Teste' }],
    services: [],
    campaignServices: [],
    locationProfessionals: { 'loc-a': ['p1'] },
    links: [],
    scheduleAvailability: baseScheduleAvailability,
    slugRegistry: buildScheduleSlugRegistry({
      professionals: [{ id: 'p1', name: 'Dr. Teste' }],
      locations: [{ id: 'loc-a', name: 'Centro' }],
    }),
    redirectOnlyLocations: [],
    ...overrides,
  }
}

describe('campaign link schedule availability', () => {
  it('buildWorkingWeekdaysFromScheduleRows separa global e por unidade', () => {
    const { global, byLocation } = buildWorkingWeekdaysFromScheduleRows([
      { professional_id: 'p1', location_id: null, day_of_week: 1 },
      { professional_id: 'p1', location_id: 'loc-a', day_of_week: 2 },
    ])

    assert.deepEqual(global.p1, [1])
    assert.deepEqual(byLocation['loc-a']?.p1, [2])
  })

  it('filterCampaignSelectableDates respeita agenda só na unidade (ex.: segundas)', () => {
    const matrix = buildTestMatrix()

    const dates = filterCampaignSelectableDates(matrix, 'p1', null)
    assert.ok(dates.length > 0)
    for (const iso of dates) {
      const day = new Date(`${iso}T12:00:00`).getDay()
      assert.equal(day, 1, `${iso} deveria ser segunda-feira`)
    }
  })
})

describe('campaign-only services', () => {
  const campaignSvc = {
    id: 'svc-camp',
    name: 'Promo Consulta',
    location_id: null,
    location_ids: ['loc-a'],
    duration_min: 30,
    price_cents: 9900,
  }

  it('filterCampaignOnlyServices lista serviço sem vínculo profissional', () => {
    const matrix = buildTestMatrix({ campaignServices: [campaignSvc] })
    const list = filterCampaignOnlyServices(matrix, 'p1', 'loc-a')
    assert.equal(list.length, 1)
    assert.equal(list[0]!.id, 'svc-camp')
  })

  it('filterCampaignProfessionals não exclui profissional quando serviço é de campanha', () => {
    const matrix = buildTestMatrix({ campaignServices: [campaignSvc] })
    const profs = filterCampaignProfessionals(matrix, 'loc-a', 'svc-camp')
    assert.deepEqual(
      profs.map((p) => p.id),
      ['p1'],
    )
  })

  it('isCampaignSelectionBookable exige profissional selecionado', () => {
    const matrix = buildTestMatrix()
    assert.equal(
      isCampaignSelectionBookable(matrix, {
        locationId: 'loc-a',
      }),
      false,
    )
  })

  it('isCampaignSelectionBookable aceita prof + serviço campanha sem link', () => {
    const matrix = buildTestMatrix({ campaignServices: [campaignSvc] })
    assert.equal(
      isCampaignSelectionBookable(matrix, {
        professionalId: 'p1',
        locationId: 'loc-a',
        serviceId: 'svc-camp',
      }),
      true,
    )
  })

  it('validatePublicSchedulePrefill aceita combinação campanha sem link', () => {
    const result = validatePublicSchedulePrefill({
      raw: {
        professionalId: 'p1',
        locationId: 'loc-a',
        serviceId: 'svc-camp',
      },
      professionalIds: new Set(['p1']),
      locationIds: new Set(['loc-a']),
      serviceIds: new Set(['svc-camp']),
      campaignServiceIds: new Set(['svc-camp']),
      locationProfessionals: { 'loc-a': ['p1'] },
      links: [],
      services: [
        {
          id: 'svc-camp',
          location_ids: ['loc-a'],
        },
      ],
    })

    assert.equal(result.professionalId, 'p1')
    assert.equal(result.locationId, 'loc-a')
    assert.equal(result.serviceId, 'svc-camp')
  })

  it('validatePublicSchedulePrefill mantém serviço promocional do link sem vínculo profissional', () => {
    const result = validatePublicSchedulePrefill({
      raw: {
        professionalId: 'p1',
        locationId: 'loc-a',
        serviceId: 'svc-promo',
      },
      professionalIds: new Set(['p1']),
      locationIds: new Set(['loc-a']),
      serviceIds: new Set(['svc-x', 'svc-promo']),
      campaignServiceIds: new Set<string>(),
      locationProfessionals: { 'loc-a': ['p1'] },
      links: [{ professional_id: 'p1', service_id: 'svc-x', location_id: 'loc-a' }],
      services: [
        { id: 'svc-x', location_ids: ['loc-a'] },
        { id: 'svc-promo', location_ids: ['loc-a'] },
      ],
    })

    assert.equal(result.professionalId, 'p1')
    assert.equal(result.locationId, 'loc-a')
    assert.equal(result.serviceId, 'svc-promo')
  })
})
