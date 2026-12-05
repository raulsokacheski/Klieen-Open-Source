import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  diffActiveSessionId,
  diffAttendanceLiveBooking,
  type AttendanceLiveBooking,
} from './attendance-live-state'

const open: AttendanceLiveBooking = {
  id: '11111111-1111-4111-8111-111111111111',
  session_started_at: '2026-08-18T20:00:00.000Z',
  session_ended_at: null,
  session_paused_at: null,
  status: 'scheduled',
}

describe('diffAttendanceLiveBooking', () => {
  it('detecta encerramento por session_ended_at', () => {
    const change = diffAttendanceLiveBooking(open, {
      ...open,
      session_ended_at: '2026-08-18T20:30:00.000Z',
      status: 'done',
    })
    assert.deepEqual(change, { kind: 'ended', bookingId: open.id })
  })

  it('detecta início de sessão', () => {
    const change = diffAttendanceLiveBooking(
      { ...open, session_started_at: null },
      open,
    )
    assert.deepEqual(change, { kind: 'started', bookingId: open.id })
  })

  it('detecta pausa e retomada', () => {
    const paused = { ...open, session_paused_at: '2026-08-18T20:10:00.000Z' }
    assert.deepEqual(diffAttendanceLiveBooking(open, paused), {
      kind: 'paused',
      bookingId: open.id,
    })
    assert.deepEqual(diffAttendanceLiveBooking(paused, open), {
      kind: 'resumed',
      bookingId: open.id,
    })
  })

  it('não dispara de novo se já estava encerrado', () => {
    const ended = { ...open, session_ended_at: '2026-08-18T20:30:00.000Z', status: 'done' }
    assert.equal(diffAttendanceLiveBooking(ended, ended), null)
  })
})

describe('diffActiveSessionId', () => {
  it('emite quando a sessão ativa muda', () => {
    assert.deepEqual(diffActiveSessionId(null, open.id), {
      kind: 'active-session',
      bookingId: open.id,
    })
    assert.equal(diffActiveSessionId(open.id, open.id), null)
  })
})
