'use server'

import { isBetaSignupGateEnabled } from '@/lib/beta/gate'

/** Leitura da trava beta para UI de cadastro (server action). */
export async function getBetaSignupGateEnabledForAuth(): Promise<boolean> {
  return isBetaSignupGateEnabled()
}
