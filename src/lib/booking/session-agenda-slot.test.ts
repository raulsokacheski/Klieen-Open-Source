import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { deriveAgendaSlotFromSessionTimestamps } from './session-agenda-slot'

describe('deriveAgendaSlotFromSessionTimestamps', () => {
  it('derives BR date and HH:MM from session_started_at', () => {
    const slot = deriveAgendaSlotFromSessionTimestamps(
      '2026-06-26T14:17:00.000Z',
      null,
    )
    assert.deepEqual(slot, {
      preferred_date: '2026-06-26',
      preferred_time: '11:17',
    })
  })

  it('falls back to checked_in_at then endedAt', () => {
    assert.deepEqual(
      deriveAgendaSlotFromSessionTimestamps(null, '2026-06-26T15:30:00.000Z'),
      {
        preferred_date: '2026-06-26',
        preferred_time: '12:30',
      },
    )

    assert.deepEqual(
      deriveAgendaSlotFromSessionTimestamps(null, null, '2026-06-26T18:00:00.000Z'),
      {
        preferred_date: '2026-06-26',
        preferred_time: '15:00',
      },
    )
  })

  it('returns null when no timestamp is available', () => {
    assert.equal(deriveAgendaSlotFromSessionTimestamps(null, null), null)
  })
})
