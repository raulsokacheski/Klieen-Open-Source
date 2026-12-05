import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { TEMPLATE_PRESETS } from '@/lib/secretariado/permissions'
import {
  noServiceDialogCopy,
  noServiceInlineMessage,
  resolveServiceSetupAccess,
} from './service-setup-access'

describe('resolveServiceSetupAccess', () => {
  it('dono gerencia catálogo e vínculos', () => {
    assert.deepEqual(
      resolveServiceSetupAccess({
        isLinkedProfessional: false,
        isTempProfessional: false,
        secretariadoPermissions: null,
      }),
      { canManageCatalog: true, canEnableProfessionalServices: true },
    )
  })

  it('profissional convidado não altera serviço', () => {
    assert.deepEqual(
      resolveServiceSetupAccess({
        isLinkedProfessional: true,
        isTempProfessional: false,
        secretariadoPermissions: null,
      }),
      { canManageCatalog: false, canEnableProfessionalServices: false },
    )
  })

  it('secretariado recepção pede ao dono', () => {
    assert.deepEqual(
      resolveServiceSetupAccess({
        isLinkedProfessional: true,
        isTempProfessional: true,
        secretariadoPermissions: TEMPLATE_PRESETS.recepcao,
      }),
      { canManageCatalog: false, canEnableProfessionalServices: false },
    )
  })

  it('secretariado com b_services cadastra catálogo', () => {
    assert.deepEqual(
      resolveServiceSetupAccess({
        isLinkedProfessional: true,
        isTempProfessional: true,
        secretariadoPermissions: { ...TEMPLATE_PRESETS.recepcao, b_services: true },
      }),
      { canManageCatalog: true, canEnableProfessionalServices: false },
    )
  })
})

describe('noServiceDialogCopy', () => {
  it('convidado não recebe atalho de cadastro', () => {
    const copy = noServiceDialogCopy({
      catalogEmpty: true,
      isLinkedProfessional: true,
      isTempProfessional: false,
      access: { canManageCatalog: false, canEnableProfessionalServices: false },
    })
    assert.equal(copy.href, null)
    assert.match(copy.message, /Peça ao dono/)
  })
})

describe('noServiceInlineMessage', () => {
  it('convidado vê pedido ao dono', () => {
    assert.match(
      noServiceInlineMessage({
        catalogEmpty: true,
        access: { canManageCatalog: false, canEnableProfessionalServices: false },
      }),
      /Peça ao dono/,
    )
  })
})
