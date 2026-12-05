import { redirect } from 'next/navigation'

export default function AdminBookingNativeSendsRedirectPage() {
  redirect('/admin/integracao/whatsapp/logs')
}
