/** Campos locais compartilhados entre formulário de unidades. */
export type FormFields = {
  name: string
  phone: string
  street: string
  number: string
  complement: string
  district: string
  city: string
  state: string
  zip: string
  isMain: boolean
  instagram: string
  facebook: string
  website: string
  /** Espelha `phone` no formulário; persistido igual ao telefone no servidor. */
  whatsapp: string
  coverUrl: string | null
  /** URL direta do Google Maps para a ficha do negócio (maps.app.goo.gl ou google.com/maps/place/…). */
  googleMapsUrl: string
  /** Latitude obtida via busca de lugar (armazenada em business_locations.latitude). */
  mapLat: number | null
  /** Longitude obtida via busca de lugar (armazenada em business_locations.longitude). */
  mapLng: number | null
  /** When true, coordinates will be recalculated from address on next save instead of using stored values. */
  resetCoordsOnNextSave: boolean
  /** True when the pin was manually adjusted in this browser session. */
  pinAdjustedThisSession: boolean
  /** True when the stored coordinates were set manually (pin drag), not auto-geocoded. */
  storedCoordinatesManual: boolean
  /** Quando true, agendamento publico desta unidade redireciona para publicBookingRedirectUrl. */
  publicBookingRedirectEnabled: boolean
  /** URL https de agendamento externo (ex.: link de campanha). */
  publicBookingRedirectUrl: string
  /** false = trava geral: sem WhatsApp automático nos agendamentos desta unidade. */
  bookingNotificationsEnabled: boolean
}
