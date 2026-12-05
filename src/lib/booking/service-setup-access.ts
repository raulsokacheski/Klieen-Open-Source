import { hasSecretariadoModule, type SecretariadoPermissions } from '@/lib/secretariado/permissions'

export type ServiceSetupAccess = {
  canManageCatalog: boolean
  canEnableProfessionalServices: boolean
}

export type NoServiceDialogCopy = {
  title: string
  message: string
  href: string | null
  ctaLabel: string | null
}

const CATALOG_HREF = '/b/dashboard/services'
const MY_SERVICES_HREF = '/p/dashboard/config/my-services'
const PROFESSIONALS_HREF = '/b/dashboard/professionals'

export function resolveServiceSetupAccess(input: {
  isLinkedProfessional: boolean
  isTempProfessional: boolean
  secretariadoPermissions: SecretariadoPermissions | null
}): ServiceSetupAccess {
  if (!input.isLinkedProfessional) {
    return { canManageCatalog: true, canEnableProfessionalServices: true }
  }

  if (input.isTempProfessional) {
    const permissions = input.secretariadoPermissions
    return {
      canManageCatalog: Boolean(permissions && hasSecretariadoModule('b_services', permissions)),
      canEnableProfessionalServices: Boolean(
        permissions && hasSecretariadoModule('b_professionals', permissions),
      ),
    }
  }

  return { canManageCatalog: false, canEnableProfessionalServices: false }
}

export function noServiceDialogCopy(params: {
  catalogEmpty: boolean
  isLinkedProfessional: boolean
  isTempProfessional: boolean
  access: ServiceSetupAccess
}): NoServiceDialogCopy {
  const { catalogEmpty, isLinkedProfessional, isTempProfessional, access } = params

  if (catalogEmpty) {
    return {
      title: 'Cadastre um serviço para continuar',
      message: access.canManageCatalog
        ? 'Não é possível continuar sem um serviço cadastrado. Cadastre pelo menos um serviço no painel.'
        : 'Não é possível continuar sem um serviço cadastrado. Peça ao dono do negócio para cadastrar pelo menos um serviço — você não tem permissão para alterar o catálogo.',
      href: access.canManageCatalog ? CATALOG_HREF : null,
      ctaLabel: access.canManageCatalog ? 'Cadastrar serviço' : null,
    }
  }

  if (!isLinkedProfessional) {
    return {
      title: 'Nenhum serviço disponível',
      message:
        'Há serviços no catálogo, mas nenhum está habilitado para este profissional nesta unidade. Habilite um serviço ou escolha outra unidade.',
      href: MY_SERVICES_HREF,
      ctaLabel: 'Configurar serviços',
    }
  }

  if (isTempProfessional && access.canEnableProfessionalServices) {
    return {
      title: 'Nenhum serviço disponível',
      message:
        'Há serviços no catálogo, mas nenhum está habilitado para este profissional nesta unidade. Abra o cadastro do profissional para habilitar um serviço.',
      href: PROFESSIONALS_HREF,
      ctaLabel: 'Abrir profissionais',
    }
  }

  if (isTempProfessional && access.canManageCatalog) {
    return {
      title: 'Nenhum serviço disponível',
      message:
        'Há serviços no catálogo, mas nenhum está habilitado para este profissional nesta unidade. Você pode revisar o catálogo; habilitar o serviço no profissional precisa do dono do negócio.',
      href: CATALOG_HREF,
      ctaLabel: 'Ver catálogo de serviços',
    }
  }

  return {
    title: 'Nenhum serviço disponível',
    message:
      'Nenhum serviço está habilitado para este profissional nesta unidade. Peça ao dono do negócio para habilitar pelo menos um serviço — você não tem permissão para alterar isso.',
    href: null,
    ctaLabel: null,
  }
}

export function noServiceInlineMessage(params: {
  catalogEmpty: boolean
  access: ServiceSetupAccess
}): string {
  const { catalogEmpty, access } = params
  if (catalogEmpty) {
    return access.canManageCatalog
      ? 'Nenhum serviço cadastrado. Cadastre um serviço para continuar.'
      : 'Nenhum serviço cadastrado. Peça ao dono do negócio para cadastrar um serviço.'
  }
  if (access.canEnableProfessionalServices) {
    return 'Nenhum serviço habilitado para este profissional nesta unidade.'
  }
  return 'Nenhum serviço habilitado para este profissional nesta unidade. Peça ao dono do negócio para habilitar.'
}
