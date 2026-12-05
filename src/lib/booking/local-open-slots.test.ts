import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { buildOpenSlots, saoPauloNow, weekdayFromIsoDate } from './local-open-slots'

const FRIDAY = '2026-10-02'
const SATURDAY = '2026-10-03'
const SUNDAY = '2026-10-04'
const FUTURE_NOW = { date: '2026-01-01', minutes: 0 }

describe('saoPauloNow', () => {
  it('02:30 UTC ainda é o dia anterior em São Paulo', () => {
    assert.equal(saoPauloNow(new Date('2026-10-02T02:30:00Z')).date, '2026-10-01')
  })
})

describe('weekdayFromIsoDate', () => {
  it('sexta, sábado e domingo de outubro de 2026', () => {
    assert.equal(weekdayFromIsoDate(FRIDAY), 5)
    assert.equal(weekdayFromIsoDate(SATURDAY), 6)
    assert.equal(weekdayFromIsoDate(SUNDAY), 0)
  })
})

describe('buildOpenSlots', () => {
  it('na grade padrão, sexta começa às 08:00 e o último encaixe de 30 min é 17:30', () => {
    const slots = buildOpenSlots({
      date: FRIDAY,
      durationMin: 30,
      windows: [],
      busy: [],
      now: FUTURE_NOW,
    })
    assert.equal(slots[0], '08:00')
    assert.equal(slots.at(-1), '17:30')
    assert.equal(slots.includes('17:45'), false)
    assert.equal(slots.every((slot, index) => index === 0 || minutes(slot) - minutes(slots[index - 1]) === 15), true)
  })

  it('domingo fica fechado quando não há grade salva', () => {
    const slots = buildOpenSlots({
      date: SUNDAY,
      durationMin: 30,
      windows: [],
      busy: [],
      now: FUTURE_NOW,
    })
    assert.deepEqual(slots, [])
  })

  it('esconde horário que já passou no mesmo dia', () => {
    const slots = buildOpenSlots({
      date: FRIDAY,
      durationMin: 30,
      windows: [],
      busy: [],
      now: { date: FRIDAY, minutes: 10 * 60 },
    })
    assert.equal(slots.includes('08:00'), false)
    assert.equal(slots.includes('10:00'), false)
    assert.equal(slots[0], '10:15')
  })

  it('um atendimento de 30 min a partir das 09:00 bloqueia 08:45 e 09:15', () => {
    const slots = buildOpenSlots({
      date: FRIDAY,
      durationMin: 30,
      windows: [],
      busy: [{ start: '09:00', durationMin: 30 }],
      now: FUTURE_NOW,
    })
    assert.equal(slots.includes('08:45'), false)
    assert.equal(slots.includes('09:00'), false)
    assert.equal(slots.includes('09:15'), false)
    assert.equal(slots.includes('09:30'), true)
  })

  it('a grade salva substitui o padrão de segunda a sexta', () => {
    const windows = [{ day_of_week: 6, start_time: '09:00', end_time: '12:00' }]
    const saturday = buildOpenSlots({
      date: SATURDAY,
      durationMin: 30,
      windows,
      busy: [],
      now: FUTURE_NOW,
    })
    const friday = buildOpenSlots({
      date: FRIDAY,
      durationMin: 30,
      windows,
      busy: [],
      now: FUTURE_NOW,
    })
    assert.equal(saturday[0], '09:00')
    assert.equal(saturday.at(-1), '11:30')
    assert.deepEqual(friday, [])
  })
})

function minutes(value: string): number {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}
