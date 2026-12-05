import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

/** Formato JID aceito pela Evolution: `5511999887766@s.whatsapp.net`. */
export function toWhatsAppRecipientJid(input: string): string {
  const d = normalizeBrazilPhoneDigits(input)
  if (!d) return ''
  return `${d}@s.whatsapp.net`
}
