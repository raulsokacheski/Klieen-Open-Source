import { permanentRedirect } from 'next/navigation'

export default function LegacyLandingSecoesPage(): never {
  permanentRedirect('/b/dashboard/profile?tab=site&section=secoes')
}
