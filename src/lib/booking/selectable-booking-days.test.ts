import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  isSelectableBookingDay,
  nextSelectableBookingDateAfter,
  previousSelectableBookingDateBefore,
} from '@/lib/booking/selectable-booking-days'
import { professionalHasScheduleOnDate } from '@/lib/booking/slot-generation'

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

/** Âncora numa quarta; +14d = semana C; +21d = semana D. */
const anchorYmd = '2099-06-10'
const activePhaseDate = '2099-06-24'
const inactivePhaseDate = '2099-07-01'

describe('selectable booking days with rotation', () => {
  const rotation = {
    rows: rotatingWednesdayRows,
    anchorYmd,
    locationId: null as string | null,
  }
  /** Só quarta entra na rotação; os outros weekdays ficam fechados neste cenário. */
  const closedExceptWednesday = [0, 1, 2, 4, 5, 6]

  it('professionalHasScheduleOnDate: fase C aberta, fase D fechada', () => {
    assert.equal(
      professionalHasScheduleOnDate(rotatingWednesdayRows, null, anchorYmd, activePhaseDate),
      true,
    )
    assert.equal(
      professionalHasScheduleOnDate(rotatingWednesdayRows, null, anchorYmd, inactivePhaseDate),
      false,
    )
  })

  it('isSelectableBookingDay: dia com fase ativa sim, sem fase não', () => {
    assert.equal(
      isSelectableBookingDay(
        activePhaseDate,
        closedExceptWednesday,
        new Set(),
        undefined,
        false,
        rotation,
      ),
      true,
    )
    assert.equal(
      isSelectableBookingDay(
        inactivePhaseDate,
        closedExceptWednesday,
        new Set(),
        undefined,
        false,
        rotation,
      ),
      false,
    )
  })

  it('nextSelectableBookingDateAfter: pula semanas sem fase ativa', () => {
    assert.equal(
      nextSelectableBookingDateAfter(
        activePhaseDate,
        closedExceptWednesday,
        new Set(),
        undefined,
        false,
        rotation,
      ),
      '2099-07-08',
    )
  })

  it('previousSelectableBookingDateBefore: volta para fase ativa anterior', () => {
    assert.equal(
      previousSelectableBookingDateBefore(
        inactivePhaseDate,
        closedExceptWednesday,
        new Set(),
        undefined,
        false,
        rotation,
      ),
      activePhaseDate,
    )
  })
})

describe('selectable booking days without schedule', () => {
  it('semana inteira fechada (nenhum horário habilitado) não libera data', () => {
    assert.equal(
      isSelectableBookingDay('2099-06-10', [0, 1, 2, 3, 4, 5, 6], new Set()),
      false,
    )
  })
})
