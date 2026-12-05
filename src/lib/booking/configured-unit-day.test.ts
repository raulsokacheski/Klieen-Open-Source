import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { locationIdsConfiguredOnDate } from '@/lib/booking/configured-unit-day'
import type { ProfessionalScheduleDbRow } from '@/lib/booking/slot-generation'

const norte = 'loc-norte'
const sul = 'loc-sul'

function row(
  dayOfWeek: number,
  locationId: string,
  phase: number | null = null,
  cycle: number | null = null,
): ProfessionalScheduleDbRow {
  return {
    day_of_week: dayOfWeek,
    location_id: locationId,
    fortnight_phase: phase,
    schedule_cycle_weeks: cycle,
    start_time: '09:30',
    end_time: '12:00',
    segment_index: 0,
  }
}

function dow(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}

describe('locationIdsConfiguredOnDate', () => {
  const monday = '2026-11-16'
  const tuesday = '2026-11-17'
  const nextTuesday = '2026-11-24'
  const anchor = '2026-11-16'

  const rows = [
    row(dow(monday), norte, -1, null),
    row(dow(tuesday), norte, 0, 2),
    row(dow(tuesday), sul, 1, 2),
  ]

  it('secretaria da unidade Norte só vê o dia configurado nela', () => {
    assert.deepEqual(
      locationIdsConfiguredOnDate({
        isoDate: monday,
        scheduleRows: rows,
        anchorYmd: null,
        locationIds: [norte],
      }),
      [norte],
    )
    assert.deepEqual(
      locationIdsConfiguredOnDate({
        isoDate: tuesday,
        scheduleRows: rows,
        anchorYmd: anchor,
        locationIds: [norte],
      }),
      [norte],
    )
    assert.deepEqual(
      locationIdsConfiguredOnDate({
        isoDate: nextTuesday,
        scheduleRows: rows,
        anchorYmd: anchor,
        locationIds: [norte],
      }),
      [],
    )
  })

  it('secretaria da unidade Sul não herda o dia da Norte', () => {
    assert.deepEqual(
      locationIdsConfiguredOnDate({
        isoDate: monday,
        scheduleRows: rows,
        anchorYmd: null,
        locationIds: [sul],
      }),
      [],
    )
    assert.deepEqual(
      locationIdsConfiguredOnDate({
        isoDate: nextTuesday,
        scheduleRows: rows,
        anchorYmd: anchor,
        locationIds: [sul],
      }),
      [sul],
    )
  })
})
