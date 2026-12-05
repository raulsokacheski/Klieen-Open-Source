'use server'

import { createClient } from '@/lib/db-client/server'
import { decryptField } from '@/lib/crypto'
import { markResourceRevised, recordRevision } from '@/lib/prontuario/revision-log'

const ENC_PREFIX = 'enc:'

export type RevisionResourceType =
  | 'note'
  | 'evolucao'
  | 'file'
  | 'module_data'
  | 'encounter_snapshot'

export interface EntryRevision {
  id: string
  revision_number: number
  previous_content: string | null
  new_content: string | null
  reason: string | null
  amended_at: string
}

function decryptRevisionContent(value: string | null): string | null {
  if (!value) return null
  if (value.startsWith(ENC_PREFIX)) {
    try {
      return decryptField(value.slice(ENC_PREFIX.length))
    } catch {
      return null
    }
  }
  return value
}

export async function getEntryRevisions(
  resourceType: RevisionResourceType,
  resourceId: string,
): Promise<EntryRevision[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('prontuario_entry_revisions')
    .select('id, revision_number, previous_content, new_content, reason, amended_at')
    .eq('resource_type', resourceType)
    .eq('resource_id', resourceId)
    .order('revision_number', { ascending: true })

  return (data ?? []).map(row => ({
    id: row.id,
    revision_number: row.revision_number,
    previous_content: decryptRevisionContent(row.previous_content),
    new_content: decryptRevisionContent(row.new_content),
    reason: row.reason,
    amended_at: row.amended_at,
  }))
}

export async function amendProntuarioEntry(
  resourceType: RevisionResourceType,
  resourceId: string,
  newContent: string,
  reason?: string,
): Promise<{ error?: string }> {
  const trimmed = newContent.trim()
  if (!trimmed) return { error: 'O conteúdo não pode estar vazio.' }

  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()

  if (resourceType === 'note') {
    const { data: row } = await supabase
      .from('prontuario_note_entries')
      .select('id, content')
      .eq('id', resourceId)
      .maybeSingle()
    if (!row) return { error: 'Registro não encontrado.' }

    const previous = decryptNoteContent(String(row.content ?? ''))
    const rev = await recordRevision(
      ctx.businessId,
      'note',
      resourceId,
      previous,
      trimmed,
      reason,
    )
    if (rev.error) return rev

    const { encryptText } = await import('@/lib/actions/prontuario-crypto')
    const { error } = await supabase
      .from('prontuario_note_entries')
      .update({ content: encryptText(trimmed), updated_at: new Date().toISOString() })
      .eq('id', resourceId)
    if (error) return { error: 'Erro ao retificar anotação.' }
    await markResourceRevised('prontuario_note_entries', resourceId)
    return {}
  }

  if (resourceType === 'evolucao') {
    const { data: row } = await supabase
      .from('prontuario_evolucao_entries')
      .select('id, content')
      .eq('id', resourceId)
      .maybeSingle()
    if (!row) return { error: 'Registro não encontrado.' }

    const previous = decryptNoteContent(String(row.content ?? ''))
    const rev = await recordRevision(
      ctx.businessId,
      'evolucao',
      resourceId,
      previous,
      trimmed,
      reason,
    )
    if (rev.error) return rev

    const { encryptText } = await import('@/lib/actions/prontuario-crypto')
    const { error } = await supabase
      .from('prontuario_evolucao_entries')
      .update({ content: encryptText(trimmed), updated_at: new Date().toISOString() })
      .eq('id', resourceId)
    if (error) return { error: 'Erro ao retificar evolução.' }
    await markResourceRevised('prontuario_evolucao_entries', resourceId)
    return {}
  }

  return { error: 'Tipo de registro não suportado para retificação.' }
}

function decryptNoteContent(value: string): string {
  const ENC = 'enc:'
  if (!value) return value
  if (value.startsWith(ENC)) {
    try {
      return decryptField(value.slice(ENC.length))
    } catch {
      return ''
    }
  }
  return value
}