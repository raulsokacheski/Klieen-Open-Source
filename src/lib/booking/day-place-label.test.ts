import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { dayPlaceLabelsForDate } from '@/lib/booking/day-place-label'
import type { ProfessionalScheduleDbRow } from '@/lib/booking/slot-generation'

const places = {
  a: { name: 'Unidade Norte', city: 'Norte' },
  b: { name: 'Clínica Centro', city: 'Cidade Sul' },
}

function row(
  dayOfWeek: number,
  locationId: string | null,
  phase: number | null = null,
  cycle: number | null = null,
): ProfessionalScheduleDbRow {
  return {
    day_of_week: dayOfWeek,
    location_id: locationId,
    fortnight_phase: phase,
    schedule_cycle_weeks: cycle,
    start_time: '08:00',
    end_time: '12:00',
    segment_index: 0,
  }
}

function dow(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}

describe('dayPlaceLabelsForDate', () => {
  const tuesday = '2026-11-17'
  const wednesday = '2026-11-18'

  it('escreve o local da grade no dia programado', () => {
    const labels = dayPlaceLabelsForDate({
      isoDate: tuesday,
      overrides: [],
      locationsById: places,
      scheduleRows: [row(dow(tuesday), 'a')],
      anchorYmd: null,
    })
    assert.deepEqual(
      labels.map((l) => l.text),
      ['Unidade Norte, (Norte)'],
    )
    assert.equal(labels[0]?.kind, 'programmed')
    assert.equal(labels[0]?.title, 'Unidade Norte, (Norte)')
  })

  it('mantém o temporário e não repete o mesmo local da grade', () => {
    const labels = dayPlaceLabelsForDate({
      isoDate: tuesday,
      overrides: [{ override_date: tuesday, location_id: 'a' }],
      locationsById: places,
      scheduleRows: [row(dow(tuesday), 'a'), row(dow(tuesday), 'b')],
      anchorYmd: null,
    })
    assert.deepEqual(
      labels.map((l) => `${l.kind}:${l.text}`),
      [
        'temporary:Temp. Unidade Norte, (Norte)',
        'programmed:Clínica Centro, (Cidade Sul)',
      ],
    )
  })

  it('ignora grade em dia fechado e bloqueio de dia inteiro', () => {
    const closed = dayPlaceLabelsForDate({
      isoDate: wednesday,
      overrides: [{ override_date: wednesday, location_id: 'b', is_day_block: true }],
      locationsById: places,
      scheduleRows: [row(dow(wednesday), 'b')],
      anchorYmd: null,
      dayClosed: true,
    })
    assert.deepEqual(closed, [])
  })

  it('respeita a semana da rotação', () => {
    const anchor = '2026-11-16'
    const sameWeek = '2026-11-17'
    const nextWeek = '2026-11-24'
    const rows = [
      row(dow(sameWeek), 'a', 0, 2),
      row(dow(sameWeek), 'b', 1, 2),
    ]
    const first = dayPlaceLabelsForDate({
      isoDate: sameWeek,
      overrides: [],
      locationsById: places,
      scheduleRows: rows,
      anchorYmd: anchor,
    })
    const second = dayPlaceLabelsForDate({
      isoDate: nextWeek,
      overrides: [],
      locationsById: places,
      scheduleRows: rows,
      anchorYmd: anchor,
    })
    assert.equal(first[0]?.locationId, 'a')
    assert.equal(second[0]?.locationId, 'b')
  })
})
