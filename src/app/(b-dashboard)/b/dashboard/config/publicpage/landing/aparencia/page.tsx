import { permanentRedirect } from 'next/navigation'

export default function LegacyLandingAparenciaPage(): never {
  permanentRedirect('/b/dashboard/profile?tab=site&section=aparencia')
}
