'use server'

import type { ClinicalEditorContext } from '@/lib/clinical-documents/clinical-editor-context-load'

export type { ClinicalEditorContext } from '@/lib/clinical-documents/clinical-editor-context-load'

/** Contexto do editor clínico no negócio da sessão, para profissional do escopo do caller. */
export async function getClinicalEditorContext(
  professionalId: string,
  options?: { locationId?: string | null },
): Promise<{ error?: string; context?: ClinicalEditorContext }> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  const { loadClinicalEditorContextInScope } = await import(
    '@/lib/clinical-documents/clinical-editor-context-load'
  )
  return loadClinicalEditorContextInScope(ctx, professionalId, options)
}
