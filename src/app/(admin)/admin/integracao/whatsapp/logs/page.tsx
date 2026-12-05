import { BookingNativeLogsSection } from '@/app/(admin)/admin/integracao/whatsapp/logs/BookingNativeLogsSection'

export const metadata = { title: 'WhatsApp — Log de envios — Admin' }

interface Props {
  searchParams: Promise<{ page?: string; conta?: string }>
}

export default function AdminWhatsAppLogsPage({ searchParams }: Props) {
  return <BookingNativeLogsSection searchParams={searchParams} />
}
