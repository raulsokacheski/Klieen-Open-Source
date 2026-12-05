import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeGestaoReadyForSetup,
  computeGestaoReadyFromServices,
  computeGestaoReadyWithSchedule,
  professionalHasFutureWorkOverrides,
  professionalHasWorkOverrideOnDate,
  professionalIsBookableOnline,
  professionalScheduleState,
  professionalScheduleStateFromFlags,
} from '@/lib/scheduling/professional-schedule-readiness'

const today = '2099-06-15'

describe('professionalScheduleState', () => {
  it('recurring quando tem professional_schedules', () => {
    assert.equal(
      professionalScheduleState('p1', [{ professional_id: 'p1' }], {
        overrideDatesByProfessional: {},
        locationProfessionals: {},
      }),
      'recurring',
    )
  })

  it('temporary_only quando só tem overrides futuros', () => {
    assert.equal(
      professionalScheduleState('p1', [], {
        overrideDatesByProfessional: { p1: ['2099-07-01'] },
        locationProfessionals: { loc: ['p1'] },
      }),
      'temporary_only',
    )
  })

  it('none quando override expirou', () => {
    assert.equal(
      professionalScheduleState('p1', [], {
        overrideDatesByProfessional: { p1: ['2020-01-01'] },
        locationProfessionals: {},
      }),
      'none',
    )
  })
})

describe('professionalHasWorkOverrideOnDate', () => {
  it('conta override de trabalho na unidade', () => {
    assert.equal(
      professionalHasWorkOverrideOnDate(
        'p1',
        '2099-06-20',
        [
          {
            professional_id: 'p1',
            override_date: '2099-06-20',
            location_id: 'loc-a',
            is_day_block: false,
          },
        ],
        'loc-a',
      ),
      true,
    )
  })

  it('ignora day_block', () => {
    assert.equal(
      professionalHasWorkOverrideOnDate(
        'p1',
        '2099-06-20',
        [
          {
            professional_id: 'p1',
            override_date: '2099-06-20',
            location_id: 'loc-a',
            is_day_block: true,
          },
        ],
        'loc-a',
      ),
      false,
    )
  })
})

describe('computeGestaoReadyForSetup', () => {
  it('true com horário recorrente sem serviços', () => {
    assert.equal(
      computeGestaoReadyForSetup({
        professionalIds: ['p1'],
        serviceRows: [],
        scheduleRows: [{ professional_id: 'p1' }],
        overrideRows: [],
      }),
      true,
    )
  })

  it('true com temporário futuro sem recorrente', () => {
    assert.equal(
      computeGestaoReadyForSetup({
        professionalIds: ['p1'],
        serviceRows: [],
        scheduleRows: [],
        overrideRows: [
          { professional_id: 'p1', override_date: '2099-08-01', is_day_block: false },
        ],
      }),
      true,
    )
  })

  it('false sem serviços nem horário', () => {
    assert.equal(
      computeGestaoReadyForSetup({
        professionalIds: ['p1'],
        serviceRows: [],
        scheduleRows: [],
        overrideRows: [],
      }),
      false,
    )
  })
})

describe('computeGestaoReadyFromServices', () => {
  it('true com qualquer serviço vinculado', () => {
    assert.equal(
      computeGestaoReadyFromServices([{ professional_id: 'p1' }]),
      true,
    )
    assert.equal(computeGestaoReadyFromServices([]), false)
  })
})

describe('computeGestaoReadyWithSchedule', () => {
  it('true com serviços e override futuro sem recorrente', () => {
    assert.equal(
      computeGestaoReadyWithSchedule(
        [],
        [
          {
            professional_id: 'p1',
            override_date: '2099-08-01',
            is_day_block: false,
          },
        ],
        [{ professional_id: 'p1' }],
        today,
      ),
      true,
    )
  })
})

describe('professionalIsBookableOnline', () => {
  it('bookable para recurring e temporary_only', () => {
    assert.equal(professionalIsBookableOnline('recurring'), true)
    assert.equal(professionalIsBookableOnline('temporary_only'), true)
    assert.equal(professionalIsBookableOnline('none'), false)
  })
})

describe('professionalHasFutureWorkOverrides', () => {
  it('usa datas do contexto público', () => {
    assert.equal(
      professionalHasFutureWorkOverrides(
        'p1',
        { overrideDatesByProfessional: { p1: ['2099-12-01'] }, locationProfessionals: {} },
        today,
      ),
      true,
    )
  })
})

describe('professionalScheduleStateFromFlags', () => {
  it('prioriza recurring', () => {
    assert.equal(
      professionalScheduleStateFromFlags({ hasRecurring: true, hasFutureWorkOverrides: true }),
      'recurring',
    )
  })
})
