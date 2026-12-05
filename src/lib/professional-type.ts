/**
 * Tipo persistido em `business_professionals.professional_type`.
 * O valor `temp` no banco corresponde ao perfil de Secretariado na UI.
 */
export const PROFESSIONAL_TYPE_SECRETARIADO = 'temp' as const

export const SECRETARIADO_LABEL = 'Secretariado'

export const SECRETARIADO_SECTION_TITLE = 'Secretariado'

export const SECRETARIADO_SHORT_DESCRIPTION =
  'Acesso focado em agenda e solicitações — perfil de apoio administrativo à clínica.'

export function isSecretariadoProfessionalType(
  professionalType: string | null | undefined,
): boolean {
  return professionalType === PROFESSIONAL_TYPE_SECRETARIADO
}
