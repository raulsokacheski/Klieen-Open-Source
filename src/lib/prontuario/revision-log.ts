import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { encryptField } from '@/lib/crypto'
import type { RevisionResourceType } from '@/lib/actions/prontuario-audit'

/*
 * Histórico de retificação do prontuário. Recebe `businessId` e o id do recurso do chamador:
 * só para código de servidor que já validou o recurso contra a sessão. Nunca 'use server'.
 */

const ENC_PREFIX = 'enc:'

export type RevisedResourceTable =
  | 'prontuario_note_entries'
  | 'prontuario_evolucao_entries'
  | 'prontuario_module_data'
  | 'prontuario_file_entries'
  | 'prontuario_encounter_snapshots'

function encryptRevisionContent(value: string): string {
  return ENC_PREFIX + encryptField(value)
}

async function nextRevisionNumber(
  supabase: Awaited<ReturnType<typeof createClient>>,
  resourceType: RevisionResourceType,
  resourceId: string,
): Promise<number> {
  const { data } = await supabase
    .from('prontuario_entry_revisions')
    .select('revision_number')
    .eq('resource_type', resourceType)
    .eq('resource_id', resourceId)
    .order('revision_number', { ascending: false })
    .limit(1)
    .maybeSingle()

  return (data?.revision_number ?? 0) + 1
}

export async function recordRevision(
  businessId: string,
  resourceType: RevisionResourceType,
  resourceId: string,
  previousContent: string,
  newContent: string,
  reason?: string | null,
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const revisionNumber = await nextRevisionNumber(supabase, resourceType, resourceId)

  const { error } = await supabase.from('prontuario_entry_revisions').insert({
    business_id: businessId,
    resource_type: resourceType,
    resource_id: resourceId,
    revision_number: revisionNumber,
    previous_content: encryptRevisionContent(previousContent),
    new_content: encryptRevisionContent(newContent),
    reason: reason?.trim() || null,
    amended_by: user?.id ?? null,
  })

  if (error) return { error: 'Erro ao registrar histórico de retificação.' }
  return {}
}

export async function markResourceRevised(
  table: RevisedResourceTable,
  resourceId: string,
): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from(table)
    .update({
      has_revisions: true,
      amended_at: new Date().toISOString(),
    })
    .eq('id', resourceId)
}

export async function recordModuleDataChange(
  businessId: string,
  moduleDataId: string,
  previousData: Record<string, unknown>,
  newData: Record<string, unknown>,
  reason?: string | null,
): Promise<void> {
  const prev = JSON.stringify(previousData)
  const next = JSON.stringify(newData)
  if (prev === next) return

  await recordRevision(businessId, 'module_data', moduleDataId, prev, next, reason)
  await markResourceRevised('prontuario_module_data', moduleDataId)
}
