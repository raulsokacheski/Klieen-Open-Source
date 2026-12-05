import { isSecretariadoPathAllowed, type SecretariadoPermissions } from '@/lib/secretariado/permissions'

/** Indica se um href de navegação pode aparecer para secretariado. */
export function isSecretariadoNavHrefAllowed(
  href: string,
  isSecretariado: boolean,
  permissions: SecretariadoPermissions | null,
): boolean {
  if (!isSecretariado || !permissions) return true
  const path = href.split('?')[0]
  return isSecretariadoPathAllowed(path, permissions)
}

/** Filtra itens de navegação com `href` conforme permissões do secretariado. */
export function filterNavItemsForSecretariado<T extends { href: string }>(
  items: T[],
  isSecretariado: boolean,
  permissions: SecretariadoPermissions | null,
): T[] {
  if (!isSecretariado || !permissions) return items
  return items.filter((item) => isSecretariadoNavHrefAllowed(item.href, true, permissions))
}
