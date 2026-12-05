import { permanentRedirect } from 'next/navigation'

export default function LegacyLandingGaleriaPage(): never {
  permanentRedirect('/b/dashboard/profile?tab=site&section=galeria')
}
