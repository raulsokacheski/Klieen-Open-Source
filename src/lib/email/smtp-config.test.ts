import test from 'node:test'
import assert from 'node:assert/strict'

import { isSmtpEmailConfigured, readSmtpConfig } from './smtp-config'

function withEnv(vars: Record<string, string | undefined>, fn: () => void) {
  const prev: Record<string, string | undefined> = {}
  for (const key of Object.keys(vars)) {
    prev[key] = process.env[key]
    const value = vars[key]
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  try {
    fn()
  } finally {
    for (const key of Object.keys(vars)) {
      if (prev[key] === undefined) delete process.env[key]
      else process.env[key] = prev[key]
    }
  }
}

test('isSmtpEmailConfigured exige mode=smtp e host/user/pass', () => {
  withEnv(
    {
      KLIEEN_EMAIL_MODE: 'smtp',
      SMTP_HOST: 'smtp.hostinger.com',
      SMTP_USER: 'noreply@example.com',
      SMTP_PASS: 'secret',
    },
    () => {
      assert.equal(isSmtpEmailConfigured(), true)
      const cfg = readSmtpConfig()
      assert.ok(cfg)
      assert.equal(cfg!.host, 'smtp.hostinger.com')
      assert.equal(cfg!.port, 465)
      assert.equal(cfg!.secure, true)
      assert.equal(cfg!.from, 'noreply@example.com')
    },
  )
})

test('isSmtpEmailConfigured falso sem mode smtp', () => {
  withEnv(
    {
      KLIEEN_EMAIL_MODE: 'log',
      SMTP_HOST: 'smtp.hostinger.com',
      SMTP_USER: 'a@b.com',
      SMTP_PASS: 'x',
    },
    () => {
      assert.equal(isSmtpEmailConfigured(), false)
      assert.equal(readSmtpConfig(), null)
    },
  )
})

test('readSmtpConfig respeita porta 587 e SMTP_FROM', () => {
  withEnv(
    {
      KLIEEN_EMAIL_MODE: 'smtp',
      SMTP_HOST: 'smtp.hostinger.com',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: 'noreply@example.com',
      SMTP_PASS: 'secret',
      SMTP_FROM: 'Klieen <noreply@example.com>',
    },
    () => {
      const cfg = readSmtpConfig()
      assert.ok(cfg)
      assert.equal(cfg!.port, 587)
      assert.equal(cfg!.secure, false)
      assert.equal(cfg!.from, 'Klieen <noreply@example.com>')
    },
  )
})
