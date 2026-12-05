import { permanentRedirect } from 'next/navigation'

export default function LegacyLandingVideosPage(): never {
  permanentRedirect('/b/dashboard/profile?tab=site&section=videos')
}
