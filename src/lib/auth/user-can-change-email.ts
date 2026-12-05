/** Conta e-mail/senha sem identidade Google vinculada. */
export function userCanChangeEmail(user: {
  identities?: { provider?: string }[] | null
}): boolean {
  const identities = user.identities ?? []
  if (identities.some((i) => i.provider === 'google')) return false
  if (identities.length === 0) return true
  return identities.some((i) => i.provider === 'email')
}
