import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatElapsedClockLabel,
  isBookingInSession,
  isBookingPaused,
  isBookingPreAttendanceReady,
  isBookingSessionOpen,
  isBookingWaiting,
  sessionElapsedSeconds,
} from './booking-waiting-state'

describe('isBookingWaiting', () => {
  it('é true só com check-in e sem sessão iniciada', () => {
    assert.equal(
      isBookingWaiting({ checked_in_at: '2026-08-18T12:00:00Z', session_started_at: null }),
      true,
    )
    assert.equal(
      isBookingWaiting({
        checked_in_at: '2026-08-18T12:00:00Z',
        session_started_at: '2026-08-18T12:10:00Z',
      }),
      false,
    )
  })
})

describe('isBookingInSession / paused / open', () => {
  it('ativa quando iniciada, aberta e sem pausa', () => {
    assert.equal(
      isBookingInSession({
        session_started_at: '2026-08-18T12:10:00Z',
        session_ended_at: null,
        session_paused_at: null,
      }),
      true,
    )
  })

  it('pausada não conta como em atendimento ativo', () => {
    const paused = {
      session_started_at: '2026-08-18T12:10:00Z',
      session_ended_at: null,
      session_paused_at: '2026-08-18T12:20:00Z',
    }
    assert.equal(isBookingInSession(paused), false)
    assert.equal(isBookingPaused(paused), true)
    assert.equal(isBookingSessionOpen(paused), true)
  })

  it('pré pronto exige pausa + pre_attendance_ready_at', () => {
    assert.equal(
      isBookingPreAttendanceReady({
        session_started_at: '2026-08-18T12:10:00Z',
        session_ended_at: null,
        session_paused_at: '2026-08-18T12:20:00Z',
        pre_attendance_ready_at: '2026-08-18T12:20:00Z',
      }),
      true,
    )
    assert.equal(
      isBookingPreAttendanceReady({
        session_started_at: '2026-08-18T12:10:00Z',
        session_ended_at: null,
        session_paused_at: '2026-08-18T12:20:00Z',
        pre_attendance_ready_at: null,
      }),
      false,
    )
  })

  it('é false se a sessão ainda não começou ou já encerrou', () => {
    assert.equal(
      isBookingInSession({ session_started_at: null, session_ended_at: null }),
      false,
    )
    assert.equal(
      isBookingInSession({
        session_started_at: '2026-08-18T12:10:00Z',
        session_ended_at: '2026-08-18T12:40:00Z',
      }),
      false,
    )
  })
})

describe('sessionElapsedSeconds', () => {
  const started = '2026-08-18T12:00:00.000Z'

  it('conta tempo de parede sem pausas', () => {
    assert.equal(
      sessionElapsedSeconds({
        startedAt: started,
        endedAt: '2026-08-18T12:10:00.000Z',
      }),
      600,
    )
  })

  it('subtrai accumulated e congela em pausedAt', () => {
    assert.equal(
      sessionElapsedSeconds({
        startedAt: started,
        pausedAt: '2026-08-18T12:05:00.000Z',
        pauseAccumulatedSeconds: 30,
        nowMs: new Date('2026-08-18T12:30:00.000Z').getTime(),
      }),
      270,
    )
  })

  it('formatElapsedClockLabel formata MM:SS e HH:MM:SS', () => {
    assert.equal(formatElapsedClockLabel(65), '01:05')
    assert.equal(formatElapsedClockLabel(3661), '01:01:01')
  })
})
