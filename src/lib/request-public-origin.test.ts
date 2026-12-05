import test from 'node:test'
import assert from 'node:assert/strict'

import { publicUrlForPath, resolveRequestPublicOrigin } from '@/lib/request-public-origin'

const prodEnv = {
  NEXT_PUBLIC_APP_URL: 'https://agenda.exemplo.com',
}

test('resolveRequestPublicOrigin — prioriza NEXT_PUBLIC_APP_URL sobre localhost no request', () => {
  const request = new Request('https://localhost:3000/api/billing/prepare-plan-checkout', {
    headers: { host: 'localhost:3000', 'x-forwarded-proto': 'https' },
  })

  const prev = process.env.NEXT_PUBLIC_APP_URL
  process.env.NEXT_PUBLIC_APP_URL = prodEnv.NEXT_PUBLIC_APP_URL
  try {
    assert.equal(resolveRequestPublicOrigin(request), 'https://agenda.exemplo.com')
    assert.equal(
      publicUrlForPath(request, '/assinar/pro?businessId=abc').href,
      'https://agenda.exemplo.com/assinar/pro?businessId=abc',
    )
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    else process.env.NEXT_PUBLIC_APP_URL = prev
  }
})

test('resolveRequestPublicOrigin — usa COOLIFY_URL quando NEXT_PUBLIC ausente', () => {
  const request = new Request('https://localhost:3000/api/billing/prepare-plan-checkout', {
    headers: { host: 'localhost:3000' },
  })

  const prevApp = process.env.NEXT_PUBLIC_APP_URL
  const prevCoolify = process.env.COOLIFY_URL
  delete process.env.NEXT_PUBLIC_APP_URL
  delete process.env.NEXT_PUBLIC_SITE_URL
  process.env.COOLIFY_URL = 'https://agenda.exemplo.com,https://www.agenda.exemplo.com'
  try {
    assert.equal(resolveRequestPublicOrigin(request), 'https://agenda.exemplo.com')
  } finally {
    if (prevApp === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    else process.env.NEXT_PUBLIC_APP_URL = prevApp
    if (prevCoolify === undefined) delete process.env.COOLIFY_URL
    else process.env.COOLIFY_URL = prevCoolify
  }
})

test('publicUrlForPath — forgot-password redirect após POST atrás de proxy', () => {
  const request = new Request('http://127.0.0.1:3000/api/auth/forgot-password', {
    method: 'POST',
    headers: {
      host: '127.0.0.1:3000',
      'x-forwarded-host': 'agenda.exemplo.com',
      'x-forwarded-proto': 'https',
    },
  })

  const prevApp = process.env.NEXT_PUBLIC_APP_URL
  const prevSite = process.env.NEXT_PUBLIC_SITE_URL
  delete process.env.NEXT_PUBLIC_APP_URL
  delete process.env.NEXT_PUBLIC_SITE_URL
  delete process.env.ASAAS_CHECKOUT_CALLBACK_BASE_URL
  try {
    const url = publicUrlForPath(request, '/forgot-password')
    url.searchParams.set('sent', '1')
    assert.equal(url.href, 'https://agenda.exemplo.com/forgot-password?sent=1')
  } finally {
    if (prevApp === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    else process.env.NEXT_PUBLIC_APP_URL = prevApp
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
    else process.env.NEXT_PUBLIC_SITE_URL = prevSite
  }
})

test('resolveRequestPublicOrigin — usa x-forwarded-host quando env ausente', () => {
  const request = new Request('http://127.0.0.1:3000/api/test', {
    headers: {
      'x-forwarded-host': 'agenda.exemplo.com',
      'x-forwarded-proto': 'https',
    },
  })

  const prevApp = process.env.NEXT_PUBLIC_APP_URL
  const prevSite = process.env.NEXT_PUBLIC_SITE_URL
  delete process.env.NEXT_PUBLIC_APP_URL
  delete process.env.NEXT_PUBLIC_SITE_URL
  delete process.env.ASAAS_CHECKOUT_CALLBACK_BASE_URL
  try {
    assert.equal(resolveRequestPublicOrigin(request), 'https://agenda.exemplo.com')
  } finally {
    if (prevApp === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    else process.env.NEXT_PUBLIC_APP_URL = prevApp
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
    else process.env.NEXT_PUBLIC_SITE_URL = prevSite
  }
})
