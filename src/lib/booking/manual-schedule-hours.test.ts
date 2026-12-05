import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatWorkingRangesHint,
  isAppointmentWithinWorkingRanges,
  resolveWorkingRangesForManualBooking,
} from '@/lib/booking/manual-schedule-hours'

const scheduleRows = [
  {
    day_of_week: 1,
    location_id: 'loc-a',
    fortnight_phase: -1,
    schedule_cycle_weeks: null,
    start_time: '08:00:00',
    end_time: '18:00:00',
    segment_index: 0,
    break_start: '12:00:00',
    break_end: '13:00:00',
  },
]

describe('resolveWorkingRangesForManualBooking', () => {
  it('expõe períodos livres com pausa', () => {
    const ranges = resolveWorkingRangesForManualBooking({
      selectedDate: '2026-06-29',
      selectedLocationId: 'loc-a',
      professionalId: 'prof-1',
      scheduleRows,
      anchorYmd: null,
      scheduleOverrides: [],
    })

    assert.deepEqual(ranges, [
      { start: 8 * 60, end: 12 * 60 },
      { start: 13 * 60, end: 18 * 60 },
    ])
  })

  it('resolve intervalos só com atendimento temporário (sem agenda recorrente)', () => {
    const ranges = resolveWorkingRangesForManualBooking({
      selectedDate: '2099-07-05',
      selectedLocationId: 'loc-a',
      professionalId: 'prof-1',
      scheduleRows: [],
      anchorYmd: null,
      scheduleOverrides: [
        {
          id: '1',
          business_id: 'biz',
          professional_id: 'prof-1',
          location_id: 'loc-a',
          override_date: '2099-07-05',
          segment_index: 0,
          start_time: '10:00',
          end_time: '14:00',
          break_start: null,
          break_end: null,
          note: null,
        },
      ],
    })

    assert.deepEqual(ranges, [{ start: 10 * 60, end: 14 * 60 }])
  })
})

describe('isAppointmentWithinWorkingRanges', () => {
  const ranges = [
    { start: 8 * 60, end: 12 * 60 },
    { start: 13 * 60, end: 18 * 60 },
  ]

  it('aceita horário dentro do expediente', () => {
    assert.equal(isAppointmentWithinWorkingRanges('09:00', 30, ranges), true)
    assert.equal(isAppointmentWithinWorkingRanges('17:30', 30, ranges), true)
  })

  it('rejeita horário na pausa ou após expediente', () => {
    assert.equal(isAppointmentWithinWorkingRanges('12:15', 30, ranges), false)
    assert.equal(isAppointmentWithinWorkingRanges('19:00', 30, ranges), false)
    assert.equal(isAppointmentWithinWorkingRanges('07:45', 30, ranges), false)
  })

  it('rejeita quando a consulta ultrapassa o fim do período', () => {
    assert.equal(isAppointmentWithinWorkingRanges('11:30', 30, ranges), true)
    assert.equal(isAppointmentWithinWorkingRanges('11:45', 30, ranges), false)
    assert.equal(isAppointmentWithinWorkingRanges('11:15', 60, ranges), false)
  })
})

describe('formatWorkingRangesHint', () => {
  it('formata intervalos', () => {
    assert.equal(
      formatWorkingRangesHint([
        { start: 480, end: 720 },
        { start: 780, end: 1080 },
      ]),
      '08:00–12:00, 13:00–18:00',
    )
  })
})
