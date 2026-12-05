import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildLocalPasswordResetLink,
  exposeLocalAuthActionLink,
  isAuthEmailLogMode,
  isSafeLocalPasswordResetLink,
} from './dev-email'

test('isSafeLocalPasswordResetLink aceita só path relativo com token', () => {
  const ok = buildLocalPasswordResetLink('abcdefghijklmnopqrstuvwxyz012345')
  assert.equal(isSafeLocalPasswordResetLink(ok), true)
  assert.equal(isSafeLocalPasswordResetLink('https://evil.example/auth/local-reset?token=abc'), false)
  assert.equal(isSafeLocalPasswordResetLink('/auth/local-reset?token=short'), false)
  assert.equal(isSafeLocalPasswordResetLink('/auth/local-reset?token=abc//def'), false)
})

test('exposeLocalAuthActionLink respeita KLIEEN_EMAIL_MODE', () => {
  const prevMode = process.env.KLIEEN_EMAIL_MODE
  const link = buildLocalPasswordResetLink('abcdefghijklmnopqrstuvwxyz012345')

  try {
    process.env.KLIEEN_EMAIL_MODE = 'smtp'
    assert.equal(isAuthEmailLogMode(), false)
    assert.equal(exposeLocalAuthActionLink(link), null)

    process.env.KLIEEN_EMAIL_MODE = 'log'
    assert.equal(isAuthEmailLogMode(), true)
    assert.equal(exposeLocalAuthActionLink(link), link)
  } finally {
    if (prevMode === undefined) delete process.env.KLIEEN_EMAIL_MODE
    else process.env.KLIEEN_EMAIL_MODE = prevMode
  }
})
