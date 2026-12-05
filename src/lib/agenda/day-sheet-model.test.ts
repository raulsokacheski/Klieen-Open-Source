import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildDaySheetPages,
  formatDaySheetHeading,
  type DaySheetSource,
} from '@/lib/agenda/day-sheet-model'

function request(partial: Partial<DaySheetSource> & Pick<DaySheetSource, 'id'>): DaySheetSource {
  return {
    status: 'scheduled',
    preferred_time: '09:00',
    patient_name: 'Paciente',
    notes: null,
    patient_convenio: null,
    business_patient_id: null,
    location_id: 'loc-1',
    location_name: 'Unidade Norte',
    professional_id: 'prof-1',
    professional_name: 'Dra. Ana',
    ...partial,
  }
}

describe('formatDaySheetHeading', () => {
  it('mostra o dia da semana e a data por extenso', () => {
    const heading = formatDaySheetHeading('2026-11-24')
    assert.equal(heading.weekday, 'Terça-feira')
    assert.equal(heading.dateLabel, '24 de novembro de 2026')
  })
})

describe('buildDaySheetPages', () => {
  it('ordena por horário, separa local e leva o convênio', () => {
    const pages = buildDaySheetPages({
      requests: [
        request({
          id: 'b',
          preferred_time: '14:30:00',
          patient_name: 'Bruno',
          status: 'pending',
          notes: 'Trazer exame',
          patient_convenio: 'Unimed',
          business_patient_id: 'p-b',
        }),
        request({
          id: 'a',
          preferred_time: '08:15:00',
          patient_name: 'Ana',
          status: 'scheduled',
          business_patient_id: 'p-a',
          location_id: 'loc-2',
          location_name: 'Unidade Sul',
        }),
        request({ id: 'c', status: 'cancelled', patient_name: 'Cancelado' }),
      ],
      citiesByPatientId: { 'p-a': 'Londrina', 'p-b': '  ' },
      locationCityById: { 'loc-2': 'Maringá' },
      fallbackProfessionalName: null,
    })

    assert.equal(pages.length, 2)
    assert.equal(pages[0]?.locationName, 'Unidade Norte')
    assert.equal(pages[0]?.rows[0]?.timeLabel, '14:30')
    assert.equal(pages[0]?.rows[0]?.convenio, 'Unimed')
    assert.equal(pages[0]?.rows[0]?.notes, 'Trazer exame')
    assert.equal(pages[0]?.rows[0]?.city, '')
    assert.equal(pages[1]?.locationName, 'Unidade Sul')
    assert.equal(pages[1]?.locationCity, 'Maringá')
    assert.equal(pages[1]?.rows[0]?.patientName, 'Ana')
    assert.equal(pages[1]?.rows[0]?.city, 'Londrina')
    assert.equal(pages[1]?.rows[0]?.convenio, '')
  })
})
