import { permanentRedirect } from 'next/navigation'

export default function LegacyLandingTextosPage(): never {
  permanentRedirect('/b/dashboard/profile?tab=site&section=textos')
}
