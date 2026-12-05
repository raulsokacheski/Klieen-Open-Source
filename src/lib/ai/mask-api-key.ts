/** Mascara API key mostrando prefixo visível: "sk-proj-abc123xyz" → "sk-proj-abc••••••" */
export function maskApiKeyPrefix(key: string, visible = 10): string {
  const trimmed = key.trim()
  if (!trimmed) return ''
  if (trimmed.length <= visible) return trimmed.slice(0, 3) + '••••••'
  return trimmed.slice(0, visible) + '••••••'
}

export function isMaskedApiKeyInput(value: string): boolean {
  const trimmed = value.trim()
  return trimmed === '' || trimmed.includes('•')
}
