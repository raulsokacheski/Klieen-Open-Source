import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { localBookingState } from './local-booking-state'

describe('localBookingState', () => {
  it('pedido público não se confunde com horário marcado pela clínica', () => {
    assert.equal(localBookingState({ status: 'pending', session_started_at: null, session_ended_at: null }), 'pending')
    assert.equal(localBookingState({ status: 'scheduled', session_started_at: null, session_ended_at: null }), 'scheduled')
  })

  it('pausa não conta como atendimento em curso', () => {
    assert.equal(
      localBookingState({
        status: 'scheduled',
        session_started_at: '2026-10-02T12:00:00Z',
        session_ended_at: null,
        session_paused_at: '2026-10-02T12:10:00Z',
      }),
      'paused',
    )
  })

  it('sessão aberta e encerrada vencem o status', () => {
    assert.equal(
      localBookingState({ status: 'pending', session_started_at: '2026-10-02T12:00:00Z', session_ended_at: null }),
      'open',
    )
    assert.equal(
      localBookingState({ status: 'scheduled', session_started_at: '2026-10-02T12:00:00Z', session_ended_at: '2026-10-02T12:30:00Z' }),
      'done',
    )
  })
})
