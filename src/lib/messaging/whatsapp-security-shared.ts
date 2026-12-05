/** Tipos e textos de UI — seguros para importar em Client Components. */

export const MIN_WHATSAPP_CHAT_COUNT = 8
export const MIN_WHATSAPP_OLDEST_CHAT_AGE_DAYS = 90
export const MIN_WHATSAPP_CONTACT_COUNT = 12

/** Tentativas de leitura após o QR — a Evolution sincroniza histórico aos poucos. */
export const WHATSAPP_HISTORY_SYNC_ATTEMPTS = 4
export const WHATSAPP_HISTORY_SYNC_DELAY_MS = 8_000

/** Auditoria do histórico — bloqueio só com evidência clara (ver shouldBlockHistoryRisk). */
export type WhatsAppHistoryRisk =
  | 'ok'
  | 'inconclusive'
  | 'possibly_new'
  | 'likely_empty'

export function assessHistoryRisk(snapshot: {
  chat_count: number
  oldest_chat_age_days: number | null
  contact_count: number
}): WhatsAppHistoryRisk {
  if (snapshot.chat_count >= MIN_WHATSAPP_CHAT_COUNT) return 'ok'
  if (snapshot.contact_count >= MIN_WHATSAPP_CONTACT_COUNT) return 'ok'
  if (
    snapshot.oldest_chat_age_days != null &&
    snapshot.oldest_chat_age_days >= MIN_WHATSAPP_OLDEST_CHAT_AGE_DAYS
  ) {
    return 'ok'
  }

  if (snapshot.chat_count === 0 && snapshot.contact_count === 0) {
    return 'likely_empty'
  }

  // Poucas conversas com datas recentes + poucos contatos = chip novo em uso.
  if (
    snapshot.chat_count > 0 &&
    snapshot.oldest_chat_age_days != null &&
    snapshot.oldest_chat_age_days < MIN_WHATSAPP_OLDEST_CHAT_AGE_DAYS &&
    snapshot.contact_count < MIN_WHATSAPP_CONTACT_COUNT
  ) {
    return 'possibly_new'
  }

  // Datas ausentes ou sincronização parcial — não bloquear (evita falso positivo).
  return 'inconclusive'
}

/** Bloqueia só quando há evidência objetiva de conta nova/vazia. */
export function shouldBlockHistoryRisk(risk: WhatsAppHistoryRisk): boolean {
  return risk === 'possibly_new' || risk === 'likely_empty'
}

export type WhatsAppSecurityRejectReason =
  | 'duplicate_number'
  | 'low_history'
  | 'check_unavailable'

export type WhatsAppSecurityBlockedPayload = {
  reason: WhatsAppSecurityRejectReason
  title: string
  message: string
}

export function whatsAppSecurityBlockedCopy(
  reason: WhatsAppSecurityRejectReason,
): WhatsAppSecurityBlockedPayload {
  switch (reason) {
    case 'duplicate_number':
      return {
        reason,
        title: 'Número já em uso na KLIEEN',
        message:
          'Este WhatsApp já está vinculado a outro consultório na plataforma. Para notificações automáticas, use um número exclusivo para o seu negócio ou escolha o modo KLIEEN (número da plataforma).',
      }
    case 'low_history':
      return {
        reason,
        title: 'Conta com histórico insuficiente',
        message:
          'Este WhatsApp parece ser uma conta nova ou com pouco uso. Para reduzir risco de bloqueio pelo WhatsApp, utilize um número com histórico de conversas e contatos antes de conectar ao KLIEEN.',
      }
    case 'check_unavailable':
      return {
        reason,
        title: 'Verificação temporariamente indisponível',
        message:
          'Não foi possível validar a segurança desta conexão agora. Aguarde alguns minutos e tente conectar novamente. Se o problema persistir, fale com o suporte.',
      }
  }
}

export const WHATSAPP_SECURITY_ORIENTATION_BULLETS = [
  'Use um chip físico — evite números virtuais.',
  'Movimente a conta em conversas e grupos por pelo menos 3 meses antes de integrar.',
  'Prefira um número exclusivo para notificações automáticas.',
  'Ative autenticação em duas etapas no WhatsApp do celular.',
  'Peça aos pacientes que salvem o seu número nos contatos.',
] as const
