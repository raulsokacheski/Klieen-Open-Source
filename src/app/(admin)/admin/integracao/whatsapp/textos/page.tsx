import { getBookingNotificationTemplatesForAdmin } from '@/lib/actions/admin-booking-notifications'
import { AdminBookingTemplatesTabs } from './AdminBookingTemplatesTabs'

export const metadata = { title: 'WhatsApp — Textos — Admin' }

export default async function AdminWhatsAppTextosPage() {
  const [klieenRes, businessRes] = await Promise.all([
    getBookingNotificationTemplatesForAdmin('klieen_official'),
    getBookingNotificationTemplatesForAdmin('business_default'),
  ])

  if ('error' in klieenRes) {
    return <p className="text-sm text-error">{klieenRes.error}</p>
  }
  if ('error' in businessRes) {
    return <p className="text-sm text-error">{businessRes.error}</p>
  }

  return (
    <AdminBookingTemplatesTabs
      klieenRows={klieenRes.rows}
      businessDefaultRows={businessRes.rows}
    />
  )
}
