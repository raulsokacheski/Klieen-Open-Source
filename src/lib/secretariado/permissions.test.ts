import test from 'node:test'

import assert from 'node:assert/strict'

import {

  HARD_DENY_MODULES,

  TEMPLATE_PRESETS,

  SECRETARIADO_PERMISSION_SECTIONS,

  configurableSecretariadoModuleKeys,

  isSecretariadoPathAllowed,

  migrateLegacyIntegrationOverrides,

  defaultSecretariadoLandingPath,

  resolveSecretariadoPermissions,

} from '@/lib/secretariado/permissions'



test('resolveSecretariadoPermissions — recepcao default', () => {

  const perms = resolveSecretariadoPermissions('recepcao', {})

  assert.equal(perms.p_agenda, true)

  assert.equal(perms.p_check_in, true)

  assert.equal(perms.p_requests, true)

  assert.equal(perms.p_consultas, false)

  assert.equal(perms.b_integration_whatsapp, false)

  assert.equal(perms.b_integration_notifications, false)

  assert.equal(perms.b_integration_textos, false)

})



test('resolveSecretariadoPermissions — admin inclui integrações', () => {

  const perms = resolveSecretariadoPermissions('admin', {})

  assert.equal(perms.b_integration_whatsapp, true)

  assert.equal(perms.b_integration_notifications, true)

  assert.equal(perms.b_integration_textos, true)

  assert.equal(perms.b_profile, true)

  assert.equal(perms.b_config, false)

  assert.equal(perms.b_setup_wizard, false)

})



test('resolveSecretariadoPermissions — master integrações off no preset', () => {

  const perms = resolveSecretariadoPermissions('master', {})

  assert.equal(perms.b_integration_whatsapp, false)

  assert.equal(perms.b_gestao, true)

})



test('resolveSecretariadoPermissions — override liga notificações no master', () => {

  const perms = resolveSecretariadoPermissions('master', { b_integration_notifications: true })

  assert.equal(perms.b_integration_notifications, true)

  assert.equal(perms.b_integration_whatsapp, false)

})



test('migrateLegacyIntegrationOverrides — b_integration vira os três módulos', () => {

  const migrated = migrateLegacyIntegrationOverrides({ b_integration: true })

  assert.equal(migrated.b_integration_whatsapp, true)

  assert.equal(migrated.b_integration_notifications, true)

  assert.equal(migrated.b_integration_textos, true)

  assert.equal((migrated as { b_integration?: boolean }).b_integration, undefined)

})



test('resolveSecretariadoPermissions — override legado b_integration', () => {

  const perms = resolveSecretariadoPermissions('master', { b_integration: true })

  assert.equal(perms.b_integration_whatsapp, true)

  assert.equal(perms.b_integration_notifications, true)

  assert.equal(perms.b_integration_textos, true)

})



test('hard deny nunca liga mesmo com override', () => {

  const perms = resolveSecretariadoPermissions('admin', {

    p_patients: true,

    b_danger_zone: true,

    b_billing: true,

    b_invite_secretary: true,

  })

  for (const key of HARD_DENY_MODULES) {

    assert.equal(perms[key], false)

  }

})



test('isSecretariadoPathAllowed — integrações por módulo', () => {

  const master = resolveSecretariadoPermissions('master', {})

  assert.equal(isSecretariadoPathAllowed('/b/dashboard/integration', master), false)

  assert.equal(

    isSecretariadoPathAllowed(

      '/b/dashboard/integration/whatsapp/notificacoes',

      resolveSecretariadoPermissions('master', { b_integration_notifications: true }),

    ),

    true,

  )

  assert.equal(

    isSecretariadoPathAllowed(

      '/b/dashboard/integration/whatsapp/textos',

      resolveSecretariadoPermissions('master', { b_integration_whatsapp: true }),

    ),

    false,

  )

})



test('isSecretariadoPathAllowed — recepcao só operacional P', () => {

  const perms = TEMPLATE_PRESETS.recepcao

  assert.equal(isSecretariadoPathAllowed('/p/dashboard/agenda', perms), true)

  assert.equal(isSecretariadoPathAllowed('/p/dashboard/consultas', perms), false)

  assert.equal(isSecretariadoPathAllowed('/b/dashboard/home', perms), false)

})



test('isSecretariadoPathAllowed — master gestão B', () => {

  const perms = resolveSecretariadoPermissions('master', {})

  assert.equal(

    isSecretariadoPathAllowed('/b/dashboard/professionals/agenda-e-prontuario', perms),

    true,

  )

  assert.equal(isSecretariadoPathAllowed('/b/dashboard/integration', perms), false)

})



test('SECRETARIADO_PERMISSION_SECTIONS cobre módulos configuráveis', () => {

  const sectionKeys = new Set(SECRETARIADO_PERMISSION_SECTIONS.flatMap((s) => s.keys))

  for (const key of configurableSecretariadoModuleKeys()) {

    assert.equal(sectionKeys.has(key), true, `missing section for ${key}`)

  }

})



test('isSecretariadoPathAllowed — recepcao sem gestão nem integrações', () => {

  const perms = resolveSecretariadoPermissions('recepcao', {})

  assert.equal(

    isSecretariadoPathAllowed('/b/dashboard/professionals/agenda-e-prontuario', perms),

    false,

  )

  assert.equal(isSecretariadoPathAllowed('/b/dashboard/integration/whatsapp/notificacoes', perms), false)

})



test('defaultSecretariadoLandingPath — sem agenda vai para outro módulo P permitido', () => {

  const perms = resolveSecretariadoPermissions('recepcao', { p_agenda: false })

  assert.equal(defaultSecretariadoLandingPath(perms), '/p/dashboard/check-in')

})



test('defaultSecretariadoLandingPath — sem nenhum módulo P vai para ajuda', () => {

  const perms = resolveSecretariadoPermissions('recepcao', {

    p_agenda: false,

    p_check_in: false,

    p_requests: false,

  })

  assert.equal(defaultSecretariadoLandingPath(perms), '/p/dashboard/help')

})

test('defaultSecretariadoLandingPath — só b_gestao vai para hub de gestão', () => {
  const perms = resolveSecretariadoPermissions('recepcao', {
    p_home: false,
    p_agenda: false,
    p_check_in: false,
    p_requests: false,
    b_home: false,
    b_gestao: true,
  })

  assert.equal(
    defaultSecretariadoLandingPath(perms),
    '/b/dashboard/professionals/agenda-e-prontuario',
  )
})

