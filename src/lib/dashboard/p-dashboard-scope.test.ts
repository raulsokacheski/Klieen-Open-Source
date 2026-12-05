import test from 'node:test'
import assert from 'node:assert/strict'
import type { LinkedProfessionalContext } from '@/lib/actions/professionals'
import {
  authorizeBookingListScope,
  operationalCallerFromScope,
  scopeBookingRequestQuery,
  assertOperationalProfessionalAllowed,
  type OperationalCallerCtx,
} from '@/lib/dashboard/operational-booking-scope'
import {
  professionalsForPDashboard,
  resolvePDashboardProfessionalId,
  type PDashboardScopeShape,
} from '@/lib/dashboard/p-dashboard-scope-rules'

import {
  resolveSecretariadoPermissions,
  type SecretariadoPermissions,
} from '@/lib/secretariado/permissions'

function defaultPermissions(): SecretariadoPermissions {
  return resolveSecretariadoPermissions('recepcao', {})
}

function mockLinkedProf(overrides: Partial<LinkedProfessionalContext> = {}): LinkedProfessionalContext {
  const permissions = overrides.permissions ?? defaultPermissions()
  return {
    professionalId: 'prof-temp',
    professionalName: 'Secretaria Test',
    businessId: 'biz-a',
    businessName: 'Clínica A',
    businessSlug: 'clinica-a',
    businessCity: 'SP',
    businessState: 'SP',
    businessAvatarUrl: null,
    profession: null,
    practice_areas: [],
    specialty: null,
    avatarUrl: null,
    auto_accept_requests: true,
    default_calendar_view: 'week',
    professional_type: 'temp',
    temp_access_expires_at: null,
    is_temp: true,
    secretariadoTemplate: 'recepcao',
    secretariadoModuleOverrides: {},
    permissions,
    linkedUserEmail: null,
    internalNotificationPhone: null,
    assistedProfessionals: [
      { id: 'prof-1', name: 'Dr. A', profession: null, practice_areas: [], specialty: null, avatar_url: null },
      { id: 'prof-2', name: 'Dr. B', profession: null, practice_areas: [], specialty: null, avatar_url: null },
    ],
    agendaLocationIds: ['loc-1'],
    ...overrides,
  }
}

function mockScope(overrides: Partial<PDashboardScopeShape> = {}): PDashboardScopeShape {
  return {
    businessId: 'biz-a',
    professionalId: null,
    isSecretariado: false,
    isScopedToProfessional: false,
    isLinkedProfessional: false,
    actingAsLinked: false,
    linkedProf: null,
    ...overrides,
  }
}

test('resolvePDashboardProfessionalId — secretariado has null professionalId', () => {
  const linked = mockLinkedProf()
  assert.equal(
    resolvePDashboardProfessionalId({
      linkedProf: linked,
      isSecretariado: true,
      isLinkedProfessional: true,
    }),
    null,
  )
})

test('operationalCallerFromScope — secretariado exposes assisted ids and locations', () => {
  const linked = mockLinkedProf()
  const ctx = operationalCallerFromScope(
    mockScope({
      isSecretariado: true,
      isLinkedProfessional: true,
      linkedProf: linked,
    }),
  )
  assert.deepEqual(ctx, {
    businessId: 'biz-a',
    linkedProfId: null,
    assistedProfessionalIds: ['prof-1', 'prof-2'],
    allowedLocationIds: ['loc-1'],
    isSecretariado: true,
  })
})

test('professionalsForPDashboard — secretariado lists assisted professionals', () => {
  const linked = mockLinkedProf()
  const team = [{ id: 'x', name: 'X', profession: null, practice_areas: [], specialty: null, avatar_url: null }]
  const result = professionalsForPDashboard(
    mockScope({ isSecretariado: true, linkedProf: linked }),
    team,
  )
  assert.equal(result.length, 2)
  assert.equal(result[0].id, 'prof-1')
})

test('scopeBookingRequestQuery — secretariado filters prof and location', () => {
  const calls: string[] = []
  const fakeQuery = {
    eq: (col: string, val: string) => {
      calls.push(`eq:${col}:${val}`)
      return fakeQuery
    },
    in: (col: string, vals: string[]) => {
      calls.push(`in:${col}:${vals.join(',')}`)
      return fakeQuery
    },
  }
  const ctx: OperationalCallerCtx = {
    businessId: 'biz-a',
    linkedProfId: null,
    assistedProfessionalIds: ['prof-1', 'prof-2'],
    allowedLocationIds: ['loc-1'],
    isSecretariado: true,
  }
  scopeBookingRequestQuery(fakeQuery, ctx)
  assert.ok(calls.some((c) => c.startsWith('in:professional_id:prof-1')))
  assert.ok(calls.some((c) => c.startsWith('in:location_id:loc-1')))
})

test('assertOperationalProfessionalAllowed — secretariado rejects outside assisted list', () => {
  const ctx: OperationalCallerCtx = {
    businessId: 'biz-a',
    linkedProfId: null,
    assistedProfessionalIds: ['prof-1'],
    allowedLocationIds: null,
    isSecretariado: true,
  }
  assert.equal(assertOperationalProfessionalAllowed(ctx, 'prof-9').ok, false)
  assert.equal(assertOperationalProfessionalAllowed(ctx, 'prof-1').ok, true)
})

test('resolvePDashboardProfessionalId — convidado vinculado expõe professionalId', () => {
  const linked = mockLinkedProf({ is_temp: false, professionalId: 'prof-guest' })
  assert.equal(
    resolvePDashboardProfessionalId({
      linkedProf: linked,
      isSecretariado: false,
      isLinkedProfessional: true,
    }),
    'prof-guest',
  )
})

test('operationalCallerFromScope — convidado usa linkedProfId sem assisted ids', () => {
  const linked = mockLinkedProf({
    is_temp: false,
    professionalId: 'prof-guest',
    assistedProfessionals: [],
    agendaLocationIds: [],
  })
  const ctx = operationalCallerFromScope(
    mockScope({
      professionalId: 'prof-guest',
      isScopedToProfessional: true,
      isLinkedProfessional: true,
      actingAsLinked: true,
      linkedProf: linked,
    }),
  )
  assert.deepEqual(ctx, {
    businessId: 'biz-a',
    linkedProfId: 'prof-guest',
    assistedProfessionalIds: null,
    allowedLocationIds: null,
    isSecretariado: false,
  })
})

test('scopeBookingRequestQuery — convidado filtra só pelo profissional vinculado', () => {
  const calls: string[] = []
  const fakeQuery = {
    eq: (col: string, val: string) => {
      calls.push(`eq:${col}:${val}`)
      return fakeQuery
    },
    in: (col: string, vals: string[]) => {
      calls.push(`in:${col}:${vals.join(',')}`)
      return fakeQuery
    },
  }
  scopeBookingRequestQuery(fakeQuery, {
    businessId: 'biz-a',
    linkedProfId: 'prof-guest',
    assistedProfessionalIds: null,
    allowedLocationIds: null,
    isSecretariado: false,
  })
  assert.deepEqual(calls, ['eq:professional_id:prof-guest'])
})

test('professionalsForPDashboard — convidado vê apenas o próprio perfil', () => {
  const linked = mockLinkedProf({ is_temp: false, professionalId: 'prof-guest', professionalName: 'Dr. Guest' })
  const team = [
    { id: 'prof-guest', name: 'Dr. Guest', profession: null, practice_areas: [], specialty: null, avatar_url: null },
    { id: 'prof-other', name: 'Dr. Other', profession: null, practice_areas: [], specialty: null, avatar_url: null },
  ]
  const result = professionalsForPDashboard(
    mockScope({
      professionalId: 'prof-guest',
      isLinkedProfessional: true,
      linkedProf: linked,
    }),
    team,
  )
  assert.equal(result.length, 1)
  assert.equal(result[0].id, 'prof-guest')
})

test('scopeBookingRequestQuery — secretariado sem assistidos força resultado vazio', () => {
  const calls: string[] = []
  const fakeQuery = {
    eq: () => fakeQuery,
    in: (col: string, vals: string[]) => {
      calls.push(`in:${col}:${vals.join(',')}`)
      return fakeQuery
    },
  }
  scopeBookingRequestQuery(fakeQuery, {
    businessId: 'biz-a',
    linkedProfId: null,
    assistedProfessionalIds: [],
    allowedLocationIds: null,
    isSecretariado: true,
  })
  assert.ok(calls.some((c) => c.startsWith('in:professional_id:00000000')))
})

test('assertOperationalProfessionalAllowed — secretariado sem assistidos nega tudo', () => {
  const ctx: OperationalCallerCtx = {
    businessId: 'biz-a',
    linkedProfId: null,
    assistedProfessionalIds: [],
    allowedLocationIds: null,
    isSecretariado: true,
  }
  assert.equal(assertOperationalProfessionalAllowed(ctx, 'prof-1').ok, false)
  assert.equal(assertOperationalProfessionalAllowed(ctx, null).ok, false)
})

test('authorizeBookingListScope — vinculado ignora professionalId alheio', () => {
  const ctx: OperationalCallerCtx = {
    businessId: 'biz-a',
    linkedProfId: 'prof-a',
    assistedProfessionalIds: null,
    allowedLocationIds: null,
    isSecretariado: false,
  }
  assert.deepEqual(authorizeBookingListScope(ctx, { professionalId: 'prof-b' }), {
    professionalIds: [],
  })
  assert.deepEqual(authorizeBookingListScope(ctx, { professionalId: 'prof-a' }), {
    professionalId: 'prof-a',
  })
})

test('authorizeBookingListScope — secretariado só assistidos', () => {
  const ctx: OperationalCallerCtx = {
    businessId: 'biz-a',
    linkedProfId: null,
    assistedProfessionalIds: ['prof-a', 'prof-c'],
    allowedLocationIds: ['loc-1'],
    isSecretariado: true,
  }
  assert.deepEqual(authorizeBookingListScope(ctx, { professionalId: 'prof-b' }), {
    professionalIds: [],
    locationIds: [],
  })
  assert.deepEqual(authorizeBookingListScope(ctx, { professionalId: 'prof-a' }), {
    professionalId: 'prof-a',
    professionalIds: undefined,
    locationIds: ['loc-1'],
  })
})
