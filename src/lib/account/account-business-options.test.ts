import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAccountBusinessOptions } from '@/lib/account/account-business-options'

test('buildAccountBusinessOptions — lista todos os negócios vinculados', () => {
  const options = buildAccountBusinessOptions({
    ownedBusinesses: [
      {
        id: 'owned-1',
        name: 'Meu consultório',
        city: 'SP',
        state: 'SP',
        avatar_url: null,
        planName: 'Pro',
        planSlug: 'pro',
        account_status: 'active',
      },
    ],
    linkedBusinesses: [
      { id: 'linked-a', name: 'Clínica A', city: 'RJ', state: 'RJ', avatar_url: null },
      { id: 'linked-b', name: 'Clínica B', city: 'BH', state: 'MG', avatar_url: null },
    ],
    connectedUnassigned: null,
  })

  assert.equal(options.length, 3)
  assert.deepEqual(
    options.filter((b) => b.isOwned === false).map((b) => b.id),
    ['linked-a', 'linked-b'],
  )
})

test('buildAccountBusinessOptions — deduplica negócio vinculado e conexão sem perfil', () => {
  const options = buildAccountBusinessOptions({
    ownedBusinesses: [],
    linkedBusinesses: [
      { id: 'linked-a', name: 'Clínica A', city: 'RJ', state: 'RJ', avatar_url: null },
    ],
    connectedUnassigned: {
      businessId: 'linked-a',
      businessName: 'Clínica A',
      businessCity: 'RJ',
      businessState: 'RJ',
      businessAvatarUrl: null,
    },
  })

  assert.equal(options.length, 1)
  assert.equal(options[0]?.id, 'linked-a')
})
