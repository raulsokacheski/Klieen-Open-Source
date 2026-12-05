import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatClinicalTimelineBookingLabel,
  mapBookingRowToMeta,
  type ClinicalTimelineBookingMeta,
} from '@/lib/clinical-documents/clinical-timeline-format'

describe('formatClinicalTimelineBookingLabel', () => {
  it('monta rótulo com data, hora e serviço', () => {
    const meta: ClinicalTimelineBookingMeta = {
      preferredDate: '2026-07-04',
      preferredTime: '14:00:00',
      serviceName: 'Consulta',
      professionalName: 'Dr. Silva',
      sessionEndedAt: null,
    }
    assert.equal(
      formatClinicalTimelineBookingLabel(meta),
      'Atendimento · 04/07/2026 · 14:00 · Consulta',
    )
  })

  it('omite partes ausentes', () => {
    assert.equal(
      formatClinicalTimelineBookingLabel({
        preferredDate: null,
        preferredTime: null,
        serviceName: null,
        professionalName: null,
        sessionEndedAt: null,
      }),
      'Atendimento',
    )
  })

  it('usa apenas data quando hora e serviço faltam', () => {
    assert.equal(
      formatClinicalTimelineBookingLabel({
        preferredDate: '2026-01-15',
        preferredTime: null,
        serviceName: null,
        professionalName: null,
        sessionEndedAt: null,
      }),
      'Atendimento · 15/01/2026',
    )
  })
})

describe('mapBookingRowToMeta', () => {
  it('mapeia colunas preferred_date/time do booking', () => {
    const meta = mapBookingRowToMeta({
      id: 'b1',
      preferred_date: '2026-07-04',
      preferred_time: '14:30:00',
      service_name: 'Exame',
      professional_name: 'Maria',
      session_ended_at: '2026-07-04T18:00:00Z',
    })
    assert.equal(meta.preferredDate, '2026-07-04')
    assert.equal(meta.preferredTime, '14:30:00')
    assert.equal(meta.serviceName, 'Exame')
    assert.ok(formatClinicalTimelineBookingLabel(meta).includes('14:30'))
  })
})
