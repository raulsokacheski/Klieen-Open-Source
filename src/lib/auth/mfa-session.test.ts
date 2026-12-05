import test from 'node:test'
import assert from 'node:assert/strict'

import {
  AUTHENTICATED_CLIENT_HOME,
  AUTHENTICATED_P_HOME,
  resolveDefaultAuthenticatedPath,
} from './mfa-session'

function mockSupabase(linked: { id: string } | null) {
  return {
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                limit() {
                  return {
                    async maybeSingle() {
                      return { data: linked, error: null }
                    },
                  }
                },
              }
            },
          }
        },
      }
    },
  }
}

test('conta empresa vai direto para /p/dashboard/home', async () => {
  const path = await resolveDefaultAuthenticatedPath(mockSupabase(null) as never, {
    id: 'u1',
    user_metadata: { is_business_account: true },
  })
  assert.equal(path, AUTHENTICATED_P_HOME)
})

test('profissional vinculado vai direto para /p/dashboard/home', async () => {
  const path = await resolveDefaultAuthenticatedPath(mockSupabase({ id: 'p1' }) as never, {
    id: 'u1',
    user_metadata: { is_business_account: false },
  })
  assert.equal(path, AUTHENTICATED_P_HOME)
})

test('paciente sem vínculo vai para /home', async () => {
  const path = await resolveDefaultAuthenticatedPath(mockSupabase(null) as never, {
    id: 'u1',
    user_metadata: {},
  })
  assert.equal(path, AUTHENTICATED_CLIENT_HOME)
})
