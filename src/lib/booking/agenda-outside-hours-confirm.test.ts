import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { getOutsideHoursConfirmMessage } from '@/lib/booking/agenda-outside-hours-confirm'

const PROF_ID = '11111111-1111-4111-8111-111111111111'
const LOC_ID = '22222222-2222-4222-8222-222222222222'

describe('getOutsideHoursConfirmMessage', () => {
  it('avisa quando o horário está fora do expediente recorrente', () => {
    const msg = getOutsideHoursConfirmMessage({
      isoDate: '2026-11-18',
      preferredTime: '22:00',
      professionalId: PROF_ID,
      locations: [{ id: LOC_ID, is_main: true }],
      locationProfessionals: { [LOC_ID]: [PROF_ID] },
      locationSchedules: {
        [LOC_ID]: { closedWeekdays: [0], closedDates: [] },
      },
      businessClosedWeekdays: [0],
      businessClosedDates: [],
      professionalClosedWeekdays: { [PROF_ID]: [] },
      locationProfessionalClosedWeekdays: { [LOC_ID]: { [PROF_ID]: [] } },
      professionalRotationContext: {
        [PROF_ID]: {
          anchorYmd: null,
          rows: [
            {
              day_of_week: 3,
              location_id: LOC_ID,
              fortnight_phase: null,
              schedule_cycle_weeks: null,
              start_time: '10:00',
              end_time: '12:00',
              segment_index: 0,
            },
          ],
        },
      },
      scheduleOverrides: [],
    })

    assert.ok(msg)
    assert.match(msg, /22:00/)
    assert.match(msg, /grade de horários|fora do expediente/)
  })

  it('avisa quando não há ranges do profissional (fallback do negócio)', () => {
    const msg = getOutsideHoursConfirmMessage({
      isoDate: '2026-11-19',
      preferredTime: '01:00',
      professionalId: PROF_ID,
      locations: [{ id: LOC_ID, is_main: true }],
      locationProfessionals: { [LOC_ID]: [PROF_ID] },
      locationSchedules: {
        [LOC_ID]: { closedWeekdays: [0], closedDates: [] },
      },
      businessClosedWeekdays: [0],
      businessClosedDates: [],
      professionalClosedWeekdays: { [PROF_ID]: [] },
      locationProfessionalClosedWeekdays: { [LOC_ID]: { [PROF_ID]: [] } },
      professionalRotationContext: {},
      scheduleOverrides: [],
    })

    assert.ok(msg)
    assert.match(msg, /01:00/)
  })

  it('não avisa para horário dentro do expediente', () => {
    const msg = getOutsideHoursConfirmMessage({
      isoDate: '2026-11-18',
      preferredTime: '10:00',
      professionalId: PROF_ID,
      locations: [{ id: LOC_ID, is_main: true }],
      locationProfessionals: { [LOC_ID]: [PROF_ID] },
      locationSchedules: {
        [LOC_ID]: { closedWeekdays: [0], closedDates: [] },
      },
      businessClosedWeekdays: [0],
      businessClosedDates: [],
      professionalClosedWeekdays: { [PROF_ID]: [] },
      locationProfessionalClosedWeekdays: { [LOC_ID]: { [PROF_ID]: [] } },
      professionalRotationContext: {
        [PROF_ID]: {
          anchorYmd: null,
          rows: [
            {
              day_of_week: 3,
              location_id: LOC_ID,
              fortnight_phase: null,
              schedule_cycle_weeks: null,
              start_time: '10:00',
              end_time: '12:00',
              segment_index: 0,
            },
          ],
        },
      },
      scheduleOverrides: [],
    })

    assert.equal(msg, null)
  })
})
