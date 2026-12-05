/** Rótulo legível do provedor de mensagens (admin / logs). */
export function formatMessagingProviderLabel(provider?: string | null): string {
  const raw = String(provider ?? 'evolution').trim().toLowerCase()
  if (!raw || raw === 'evolution') return 'Evolution'
  if (raw === 'none' || raw === 'disabled' || raw === 'off') return 'Sem provedor'
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}
