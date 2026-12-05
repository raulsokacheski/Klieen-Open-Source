import test from 'node:test'
import assert from 'node:assert/strict'

import { resolveAuthInviteEmailKind } from './send-auth-invite-email'

test('sem user Auth → convite novo', () => {
  assert.equal(resolveAuthInviteEmailKind(null), 'invite')
})

test('user que já logou → só convite in-app', () => {
  assert.equal(
    resolveAuthInviteEmailKind({
      id: 'u1',
      emailConfirmedAt: '2026-01-01',
      lastSignInAt: '2026-01-02',
    }),
    'in_app',
  )
})

test('user convocado ainda não confirmado → reinvite', () => {
  assert.equal(
    resolveAuthInviteEmailKind({
      id: 'u1',
      emailConfirmedAt: null,
      lastSignInAt: null,
    }),
    'reinvite',
  )
})

test('user confirmado sem primeiro login → recovery', () => {
  assert.equal(
    resolveAuthInviteEmailKind({
      id: 'u1',
      emailConfirmedAt: '2026-01-01',
      lastSignInAt: null,
    }),
    'recovery',
  )
})
