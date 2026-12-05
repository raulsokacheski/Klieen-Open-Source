import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  ALL_WEEKDAYS,
  buildClosedWeekdaysMap,
  closedWeekdaysFromWorkingDays,
  resolveProfessionalClosedWeekdays,
} from '@/lib/booking/closed-weekdays'

describe('closedWeekdaysFromWorkingDays', () => {
  it('sem dias de trabalho fecha a semana inteira', () => {
    assert.deepEqual(closedWeekdaysFromWorkingDays([]), [...ALL_WEEKDAYS])
  })

  it('trabalhando todos os dias não fecha nenhum weekday', () => {
    assert.deepEqual(closedWeekdaysFromWorkingDays(ALL_WEEKDAYS), [])
  })

  it('fecha os dias que não estão na agenda', () => {
    assert.deepEqual(closedWeekdaysFromWorkingDays([1, 2, 3, 4, 5]), [0, 6])
  })
})

describe('buildClosedWeekdaysMap', () => {
  it('profissional sem linhas de horário: todos os dias fechados', () => {
    const map = buildClosedWeekdaysMap(['p-new'], [])
    assert.deepEqual(map['p-new'], [...ALL_WEEKDAYS])
  })

  it('profissional que atende os 7 dias: nenhum weekday fechado', () => {
    const rows = ALL_WEEKDAYS.map((d) => ({
      professional_id: 'p-all',
      day_of_week: d,
    }))
    const map = buildClosedWeekdaysMap(['p-all'], rows)
    assert.deepEqual(map['p-all'], [])
  })

  it('profissional com seg–sex: fecha domingo e sábado', () => {
    const rows = [1, 2, 3, 4, 5].map((d) => ({
      professional_id: 'p-week',
      day_of_week: d,
    }))
    const map = buildClosedWeekdaysMap(['p-week'], rows)
    assert.deepEqual(map['p-week'], [0, 6])
  })
})

describe('resolveProfessionalClosedWeekdays', () => {
  it('sem profissional usa só o fechamento do negócio', () => {
    assert.deepEqual(
      resolveProfessionalClosedWeekdays({
        professionalId: null,
        businessClosedWeekdays: [0],
        professionalClosedWeekdays: {},
      }),
      [0],
    )
  })

  it('mapa ausente (sem horário) fecha todos os dias', () => {
    assert.deepEqual(
      resolveProfessionalClosedWeekdays({
        professionalId: 'p-new',
        businessClosedWeekdays: [],
        professionalClosedWeekdays: {},
      }),
      [...ALL_WEEKDAYS],
    )
  })

  it('agenda vazia (atende 7 dias) cai no fechamento do negócio', () => {
    assert.deepEqual(
      resolveProfessionalClosedWeekdays({
        professionalId: 'p-all',
        businessClosedWeekdays: [0],
        professionalClosedWeekdays: { 'p-all': [] },
      }),
      [0],
    )
  })
})
