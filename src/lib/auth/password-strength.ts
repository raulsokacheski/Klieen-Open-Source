export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'A senha deve ter pelo menos 8 caracteres.'
  }
  const hasLower = /[a-z]/.test(password)
  const hasUpper = /[A-Z]/.test(password)
  const hasDigit = /[0-9]/.test(password)
  const hasSymbol = /[^a-zA-Z0-9]/.test(password)
  if (!hasLower || !hasUpper || !hasDigit || !hasSymbol) {
    return 'A senha deve conter pelo menos uma letra minúscula, uma maiúscula, um número e um símbolo.'
  }
  return null
}
