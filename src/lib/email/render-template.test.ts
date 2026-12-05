import test from 'node:test'
import assert from 'node:assert/strict'

import { renderGoTemplate } from './go-template'

test('renderGoTemplate substitui placeholders Go-style', () => {
  const html =
    'Olá {{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&amp;type=signup'
  const out = renderGoTemplate(html, {
    SiteURL: 'https://klieen.example',
    TokenHash: 'abc_TOKEN-12345678901234567890',
  })
  assert.equal(
    out,
    'Olá https://klieen.example/auth/callback?token_hash=abc_TOKEN-12345678901234567890&amp;type=signup',
  )
})
