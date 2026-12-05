const MAPS_LINK_RE =
  /https?:\/\/(?:(?:www\.)?google\.(?:com|com\.br)\/maps\b|maps\.google\.(?:com|com\.br)\b|maps\.app\.goo\.gl\/|maps\.goo\.gl\/)/i

/** Mensagem com link do Maps. A capa que o WhatsApp baixa desse domínio é genérica. */
export function whatsAppTextHasMapsLink(text: string): boolean {
  return MAPS_LINK_RE.test(text)
}
