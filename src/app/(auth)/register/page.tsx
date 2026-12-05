import { isBetaSignupGateEnabled } from '@/lib/platform/platform-settings'
import { RegisterPageClient } from './RegisterPageClient'

export default async function RegisterPage() {
  const betaGateEnabled = await isBetaSignupGateEnabled()
  return <RegisterPageClient betaGateEnabled={betaGateEnabled} />
}
