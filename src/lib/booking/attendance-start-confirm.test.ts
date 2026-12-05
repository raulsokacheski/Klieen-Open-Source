import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { shouldConfirmAttendanceStart } from './attendance-start-confirm'

describe('shouldConfirmAttendanceStart', () => {
  it('pede confirmação quando a sessão ainda não começou', () => {
    assert.equal(
      shouldConfirmAttendanceStart({
        session_started_at: null,
        session_ended_at: null,
        status: 'scheduled',
      }),
      true,
    )
  })

  it('não pede confirmação se já está em atendimento ou encerrado', () => {
    assert.equal(
      shouldConfirmAttendanceStart({
        session_started_at: '2026-08-18T17:29:00Z',
        session_ended_at: null,
        status: 'scheduled',
      }),
      false,
    )
    assert.equal(
      shouldConfirmAttendanceStart({
        session_started_at: '2026-08-18T17:29:00Z',
        session_ended_at: '2026-08-18T18:00:00Z',
        status: 'done',
      }),
      false,
    )
    assert.equal(
      shouldConfirmAttendanceStart({
        session_started_at: null,
        session_ended_at: null,
        status: 'cancelled',
      }),
      false,
    )
  })
})
