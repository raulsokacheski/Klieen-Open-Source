'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'
import { getInitialSetupContext, type InitialSetupContext } from '@/lib/actions/initial-setup'

type ActionResult = { error: string } | { success: true }

export type BSetupWizardContext = InitialSetupContext

export async function getBSetupWizardContext(): Promise<BSetupWizardContext | null> {
  return getInitialSetupContext()
}

async function mutateDismissedAt(value: string | null): Promise<ActionResult> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  const { error } = await supabase
    .from('businesses')
    .update({ setup_wizard_dismissed_at: value })
    .eq('id', business.id)

  if (error) {
    console.error('[b-setup-wizard] update dismissed_at:', error.message)
    return { error: 'Não foi possível atualizar o guia. Tente novamente.' }
  }

  revalidatePath('/b/dashboard', 'layout')
  revalidatePath('/b/dashboard/configuracao-inicial')
  revalidatePath('/b/dashboard/home')
  revalidatePath('/b/dashboard/locations')
  revalidatePath('/b/dashboard/services')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/integration')
  return { success: true }
}

export async function dismissBSetupWizard(): Promise<ActionResult> {
  return mutateDismissedAt(new Date().toISOString())
}

export async function reopenBSetupWizard(): Promise<ActionResult> {
  return mutateDismissedAt(null)
}
