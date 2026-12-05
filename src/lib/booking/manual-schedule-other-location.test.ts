import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  findOtherLocationsConfiguredOnDay,
  formatOtherLocationWarning,
  isNonWorkingConfiguredDay,
} from '@/lib/booking/manual-schedule-other-location'
import type { ScheduleOverrideDTO } from '@/lib/actions/schedule-overrides'

const locations = [
  { id: 'loc-a', name: 'Centro' },
  { id: 'loc-b', name: 'Shopping' },
]

const rotatingWednesdayRows = [
  {
    day_of_week: 3,
    fortnight_phase: 0,
    schedule_cycle_weeks: 4,
    location_id: null,
    start_time: '08:00:00',
    end_time: '18:00:00',
    segment_index: 0,
  },
  {
    day_of_week: 3,
    fortnight_phase: 2,
    schedule_cycle_weeks: 4,
    location_id: null,
    start_time: '08:00:00',
    end_time: '18:00:00',
    segment_index: 0,
  },
]

const anchorYmd = '2099-06-10'
const activePhaseDate = '2099-06-24'
const inactivePhaseDate = '2099-07-01'

describe('isNonWorkingConfiguredDay with rotation', () => {
  it('marca semana inativa do roteiro como dia não útil', () => {
    assert.equal(
      isNonWorkingConfiguredDay(inactivePhaseDate, [], [], {
        rows: rotatingWednesdayRows,
        anchorYmd,
        locationId: null,
      }),
      true,
    )
  })

  it('não marca semana ativa do roteiro', () => {
    assert.equal(
      isNonWorkingConfiguredDay(activePhaseDate, [], [], {
        rows: rotatingWednesdayRows,
        anchorYmd,
        locationId: null,
      }),
      false,
    )
  })
})

describe('isNonWorkingConfiguredDay with temporary override only', () => {
  const overrides: ScheduleOverrideDTO[] = [
    {
      id: '1',
      business_id: 'biz',
      professional_id: 'prof-1',
      location_id: 'loc-a',
      override_date: '2099-06-21',
      segment_index: 0,
      start_time: '09:00',
      end_time: '12:00',
      break_start: null,
      break_end: null,
      note: null,
    },
  ]

  it('não marca como dia não útil quando há temporário na data (sábado fechado)', () => {
    assert.equal(
      isNonWorkingConfiguredDay(
        '2099-06-21',
        [6],
        [],
        undefined,
        {
          professionalId: 'prof-1',
          locationId: 'loc-a',
          scheduleOverrides: overrides,
        },
      ),
      false,
    )
  })

  it('continua marcando dia não útil sem temporário na data', () => {
    const noOverrideDate = '2099-06-23'
    const dow = new Date(`${noOverrideDate}T12:00:00`).getDay()
    assert.equal(
      isNonWorkingConfiguredDay(
        noOverrideDate,
        [dow],
        [],
        undefined,
        {
          professionalId: 'prof-1',
          locationId: 'loc-a',
          scheduleOverrides: overrides,
        },
      ),
      true,
    )
  })
})

describe('findOtherLocationsConfiguredOnDay with rotation', () => {
  it('alerta outra unidade quando a selecionada está fora da fase ativa', () => {
    const rows = [
      {
        day_of_week: 3,
        fortnight_phase: 0,
        schedule_cycle_weeks: 4,
        location_id: 'loc-a',
        start_time: '08:00:00',
        end_time: '18:00:00',
        segment_index: 0,
      },
      {
        day_of_week: 3,
        fortnight_phase: 2,
        schedule_cycle_weeks: 4,
        location_id: 'loc-b',
        start_time: '08:00:00',
        end_time: '18:00:00',
        segment_index: 0,
      },
    ]

    const result = findOtherLocationsConfiguredOnDay({
      selectedDate: activePhaseDate,
      selectedLocationId: 'loc-a',
      professionalId: 'prof-1',
      locations,
      locationProfessionals: { 'loc-a': ['prof-1'], 'loc-b': ['prof-1'] },
      locationProfessionalClosedWeekdays: {},
      scheduleOverrides: [],
      scheduleRows: rows,
      anchorYmd,
    })

    assert.deepEqual(result, [
      { locationId: 'loc-b', locationName: 'Shopping', reason: 'recurring' },
    ])
  })
})

describe('findOtherLocationsConfiguredOnDay', () => {
  it('detecta override em outra unidade na mesma data', () => {
    const overrides: ScheduleOverrideDTO[] = [
      {
        id: '1',
        business_id: 'biz',
        professional_id: 'prof-1',
        location_id: 'loc-b',
        override_date: '2026-06-25',
        segment_index: 0,
        start_time: '09:00',
        end_time: '12:00',
        break_start: null,
        break_end: null,
        note: null,
      },
    ]

    const result = findOtherLocationsConfiguredOnDay({
      selectedDate: '2026-06-25',
      selectedLocationId: 'loc-a',
      professionalId: 'prof-1',
      locations,
      locationProfessionals: { 'loc-a': ['prof-1'], 'loc-b': ['prof-1'] },
      locationProfessionalClosedWeekdays: {},
      scheduleOverrides: overrides,
    })

    assert.deepEqual(result, [
      { locationId: 'loc-b', locationName: 'Shopping', reason: 'override' },
    ])
  })

  it('detecta agenda recorrente em outra unidade quando o dia não é habitual na unidade selecionada', () => {
    const result = findOtherLocationsConfiguredOnDay({
      selectedDate: '2026-06-22',
      selectedLocationId: 'loc-a',
      professionalId: 'prof-1',
      locations,
      locationProfessionals: { 'loc-a': ['prof-1'], 'loc-b': ['prof-1'] },
      locationProfessionalClosedWeekdays: {
        'loc-a': { 'prof-1': [1] },
        'loc-b': { 'prof-1': [0, 2, 3, 4, 5, 6] },
      },
      scheduleOverrides: [],
    })

    assert.deepEqual(result, [
      { locationId: 'loc-b', locationName: 'Shopping', reason: 'recurring' },
    ])
  })

  it('não alerta quando o profissional atende na unidade selecionada no dia da semana', () => {
    const result = findOtherLocationsConfiguredOnDay({
      selectedDate: '2026-06-22',
      selectedLocationId: 'loc-a',
      professionalId: 'prof-1',
      locations,
      locationProfessionals: { 'loc-a': ['prof-1'], 'loc-b': ['prof-1'] },
      locationProfessionalClosedWeekdays: {
        'loc-a': { 'prof-1': [0, 2, 3, 4, 5, 6] },
        'loc-b': { 'prof-1': [1] },
      },
      scheduleOverrides: [],
    })

    assert.deepEqual(result, [])
  })
})

describe('formatOtherLocationWarning', () => {
  it('formata uma unidade', () => {
    assert.equal(
      formatOtherLocationWarning([
        { locationId: 'loc-b', locationName: 'Shopping', reason: 'override' },
      ]),
      'neste dia você tem agenda configurada na unidade Shopping',
    )
  })
})
