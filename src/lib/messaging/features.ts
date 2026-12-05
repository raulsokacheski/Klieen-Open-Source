/**
 * Flags centralizadas — ligue/desligue sem espalhar `process.env` pelo app.
 *
 * MESSAGING_ENABLED=false          — desliga todo envio
 * MESSAGING_PROVIDER=evolution|none — força provedor (padrão: evolution se DB configurado)
 * MESSAGING_FEATURE_SEND_TEXT=false
 * MESSAGING_FEATURE_BR_NINE_FALLBACK=false
 */
export const messagingFeatures = {
  get enabled(): boolean {
    return process.env.MESSAGING_ENABLED !== 'false'
  },

  get sendText(): boolean {
    return process.env.MESSAGING_FEATURE_SEND_TEXT !== 'false'
  },

  get brMobileNineFallback(): boolean {
    return process.env.MESSAGING_FEATURE_BR_NINE_FALLBACK !== 'false'
  },
} as const
