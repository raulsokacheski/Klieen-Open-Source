import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { formatLocalLiveRevision } from './local-live-revision'

const base = {
  active_count: 2,
  pending_count: 1,
  open_count: 0,
  paused_count: 0,
  max_created: '2026-10-01T12:00:00.000Z',
  max_started: '',
  max_ended: '',
  max_checked: '',
  max_paused: '',
}

describe('formatLocalLiveRevision', () => {
  it('é estável para o mesmo recorte', () => {
    assert.equal(formatLocalLiveRevision(base), formatLocalLiveRevision({ ...base }))
  })

  it('muda quando um atendimento abre', () => {
    const open = formatLocalLiveRevision({
      ...base,
      open_count: 1,
      max_started: '2026-10-01T15:00:00.000Z',
    })
    assert.notEqual(open, formatLocalLiveRevision(base))
  })

  it('muda quando um atendimento pausa', () => {
    const paused = formatLocalLiveRevision({
      ...base,
      paused_count: 1,
      max_paused: '2026-10-01T15:10:00.000Z',
    })
    assert.notEqual(paused, formatLocalLiveRevision(base))
  })
})
