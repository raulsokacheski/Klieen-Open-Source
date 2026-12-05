import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  cyclePhaseReferenceYmdFromAnchor,
  getCycleWeekIndex,
  pickNonConflictingSchedulePhase,
  rowAppliesOnDate,
  schedulePhasesConflictOnSameWeekday,
} from '@/lib/scheduling/fortnight'

describe('fortnight rotation', () => {
  const anchor = '2026-06-09'

  it('cyclePhaseReferenceYmdFromAnchor mapeia fases A/B/C/D desde a âncora', () => {
    assert.equal(cyclePhaseReferenceYmdFromAnchor(anchor, 0, 4), '2026-06-09')
    assert.equal(cyclePhaseReferenceYmdFromAnchor(anchor, 1, 4), '2026-06-16')
    assert.equal(cyclePhaseReferenceYmdFromAnchor(anchor, 2, 4), '2026-06-23')
    assert.equal(cyclePhaseReferenceYmdFromAnchor(anchor, 3, 4), '2026-06-30')
  })

  it('getCycleWeekIndex alinha dia 23 (C) e dia 30 (D) no ciclo mensal', () => {
    assert.equal(getCycleWeekIndex(anchor, '2026-06-23', 4), 2)
    assert.equal(getCycleWeekIndex(anchor, '2026-06-30', 4), 3)
  })

  it('rowAppliesOnDate respeita fases configuradas', () => {
    assert.equal(rowAppliesOnDate(2, anchor, '2026-06-23', 4), true)
    assert.equal(rowAppliesOnDate(0, anchor, '2026-06-23', 4), false)
    assert.equal(rowAppliesOnDate(2, anchor, '2026-06-30', 4), false)
    assert.equal(rowAppliesOnDate(3, anchor, '2026-06-30', 4), true)
  })

  it('pickNonConflictingSchedulePhase evita fase já usada em quinzenal', () => {
    const taken = 0
    const picked = pickNonConflictingSchedulePhase(2, phase =>
      schedulePhasesConflictOnSameWeekday(phase, taken, 2, 2),
    )
    assert.equal(picked, 1)
  })
})
