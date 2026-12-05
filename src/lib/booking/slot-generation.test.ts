import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  calendarYmdInBookingTz,
  currentMinutesInBookingTz,
  generateSlotsInRanges,
  minSlotStartMinsForDate,
  isSlotStartInPastForDate,
  workingRangesFromBusinessWorkingDay,
} from './slot-generation'

describe('minSlotStartMinsForDate', () => {
  const today = calendarYmdInBookingTz(new Date())

  it('retorna 0 para datas futuras', () => {
    assert.equal(minSlotStartMinsForDate('2099-12-31', 15), 0)
  })

  it('no dia atual oculta horários anteriores ao momento (grade 15 min)', () => {
    const now = new Date()
    const minMins = minSlotStartMinsForDate(today, 15, now)
    const nowMins = currentMinutesInBookingTz(now)
    assert.ok(minMins >= nowMins)
    assert.equal(minMins % 15, 0)
  })

  it('às 14:00 permite slot 14:00 e bloqueia 13:45', () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
    const y = parts.find((p) => p.type === 'year')!.value
    const m = parts.find((p) => p.type === 'month')!.value
    const d = parts.find((p) => p.type === 'day')!.value
    const dateYmd = `${y}-${m}-${d}`

    const fakeNow = new Date(`${dateYmd}T14:00:00-03:00`)
    const minMins = minSlotStartMinsForDate(dateYmd, 15, fakeNow)
    assert.equal(minMins, 14 * 60)
    assert.equal(isSlotStartInPastForDate(dateYmd, '13:45', 15, fakeNow), true)
    assert.equal(isSlotStartInPastForDate(dateYmd, '14:00', 15, fakeNow), false)
  })
})

describe('generateSlotsInRanges', () => {
  const morning = [{ start: 9 * 60, end: 11 * 60 }]

  it('o passo da grade é a duração do serviço', () => {
    for (const duration of [5, 15, 20, 25]) {
      const slots = generateSlotsInRanges(morning, [], [], duration, 0)
      assert.equal(slots[0], '09:00', String(duration))
      assert.equal(slots[1], minutesLabel(9 * 60 + duration), String(duration))
      assert.equal(
        slots.every((slot, index) => index === 0 || minutesOf(slot) - minutesOf(slots[index - 1]!) === duration),
        true,
        String(duration),
      )
    }
  })
})

function minutesOf(hm: string): number {
  const [h, m] = hm.split(':').map(Number)
  return h! * 60 + m!
}

function minutesLabel(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

describe('workingRangesFromBusinessWorkingDay', () => {
  it('sem expediente configurado não inventa 08:00–18:00', () => {
    assert.deepEqual(workingRangesFromBusinessWorkingDay(null), [])
  })

  it('dia fechado não gera período', () => {
    assert.deepEqual(
      workingRangesFromBusinessWorkingDay({
        is_open: false,
        open_time: '08:00',
        close_time: '18:00',
      }),
      [],
    )
  })

  it('dia aberto usa os horários gravados', () => {
    assert.deepEqual(
      workingRangesFromBusinessWorkingDay({
        is_open: true,
        open_time: '09:00',
        close_time: '17:00',
      }),
      [{ start: 9 * 60, end: 17 * 60 }],
    )
  })
})
