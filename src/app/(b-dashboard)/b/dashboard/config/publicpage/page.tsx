import { permanentRedirect } from 'next/navigation'

export const metadata = { title: 'Página Pública' }

export default function LegacyConfigPublicPage(): never {
  permanentRedirect('/b/dashboard/profile')
}
