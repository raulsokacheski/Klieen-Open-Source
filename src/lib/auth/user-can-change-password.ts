/** Conta com identidade e-mail/senha (não só OAuth). */
export function userCanChangePassword(user: {
  identities?: { provider?: string }[] | null
}): boolean {
  const identities = user.identities ?? []
  if (identities.length === 0) return true
  return identities.some((i) => i.provider === 'email')
}
