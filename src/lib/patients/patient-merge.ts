/**
 * Núcleo do unificar pacientes canônicos.
 * Tabelas com FK ON DELETE CASCADE precisam ser reapontadas ANTES do delete da origem,
 * senão o histórico clínico some.
 */

export const PATIENT_MERGE_CASCADE_TABLES = [
  'clinical_ficha_records',
  'clinical_documents',
  'external_clinical_archives',
] as const

export type PatientMergeCascadeTable = (typeof PATIENT_MERGE_CASCADE_TABLES)[number]

/** Tabelas com business_patient_id ON DELETE SET NULL (reapontar antes do delete). */
export const PATIENT_MERGE_SET_NULL_TABLES = [
  'booking_requests',
  'manual_patients',
  'patient_prontuarios',
] as const

export type PatientMergeStep =
  | 'move_aliases'
  | 'reassign_bookings'
  | 'reassign_manuals'
  | 'merge_prontuarios'
  | 'reassign_clinical_cascade'
  | 'copy_cpf_if_needed'
  | 'copy_person_profile_if_needed'
  | 'delete_source'

/** Ordem correta: fundir prontuários ANTES de qualquer update cego; CASCADE clínico antes do delete. */
export const PATIENT_MERGE_STEPS: readonly PatientMergeStep[] = [
  'move_aliases',
  'reassign_bookings',
  'reassign_manuals',
  'merge_prontuarios',
  'reassign_clinical_cascade',
  'delete_source',
  'copy_cpf_if_needed',
  'copy_person_profile_if_needed',
] as const

export type MergeModuleData = Record<string, unknown>

/** Destino prevalece em conflito; origem preenche chaves vazias/ausentes. */
export function mergeModulePayload(
  targetData: MergeModuleData | null | undefined,
  sourceData: MergeModuleData | null | undefined,
): MergeModuleData {
  const source = sourceData && typeof sourceData === 'object' ? sourceData : {}
  const target = targetData && typeof targetData === 'object' ? targetData : {}
  const out: MergeModuleData = { ...source }

  for (const [key, value] of Object.entries(target)) {
    const sourceVal = out[key]
    const targetEmpty =
      value === undefined ||
      value === null ||
      value === '' ||
      (typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        Object.keys(value as object).length === 0)
    const sourceHas =
      sourceVal !== undefined &&
      sourceVal !== null &&
      sourceVal !== '' &&
      !(
        typeof sourceVal === 'object' &&
        sourceVal !== null &&
        !Array.isArray(sourceVal) &&
        Object.keys(sourceVal as object).length === 0
      )

    if (targetEmpty && sourceHas) {
      out[key] = sourceVal
    } else {
      out[key] = value
    }
  }

  return out
}

export type SimProntuario = {
  id: string
  patientId: string
  schemaId: string
  modules: Record<string, MergeModuleData>
  notes: string[]
  files: string[]
  evolucao: string[]
  snapshots: string[]
}

export type PatientMergeSimStore = {
  patients: Set<string>
  aliases: Array<{ patientId: string; phone: string; name: string }>
  bookings: Array<{ id: string; patientId: string | null }>
  manuals: Array<{ id: string; patientId: string | null }>
  prontuarios: SimProntuario[]
  clinicalFichas: Array<{ id: string; patientId: string }>
  clinicalDocs: Array<{ id: string; patientId: string }>
  archives: Array<{ id: string; patientId: string }>
  cpfByPatient: Map<string, string | null>
  personProfileByPatient: Map<string, string | null>
}

function cascadeDeletePatient(store: PatientMergeSimStore, patientId: string) {
  store.aliases = store.aliases.filter(a => a.patientId !== patientId)
  store.clinicalFichas = store.clinicalFichas.filter(r => r.patientId !== patientId)
  store.clinicalDocs = store.clinicalDocs.filter(r => r.patientId !== patientId)
  store.archives = store.archives.filter(r => r.patientId !== patientId)
  for (const b of store.bookings) {
    if (b.patientId === patientId) b.patientId = null
  }
  for (const m of store.manuals) {
    if (m.patientId === patientId) m.patientId = null
  }
  for (const p of store.prontuarios) {
    if (p.patientId === patientId) p.patientId = '' // SET NULL sim
  }
  store.prontuarios = store.prontuarios.filter(p => p.patientId !== '')
  store.patients.delete(patientId)
  store.cpfByPatient.delete(patientId)
  store.personProfileByPatient.delete(patientId)
}

function mergeProntuariosSim(
  store: PatientMergeSimStore,
  sourceId: string,
  targetId: string,
) {
  const sourceList = store.prontuarios.filter(p => p.patientId === sourceId)
  const targetBySchema = new Map(
    store.prontuarios.filter(p => p.patientId === targetId).map(p => [p.schemaId, p]),
  )

  for (const source of sourceList) {
    const target = targetBySchema.get(source.schemaId)
    if (!target) {
      source.patientId = targetId
      continue
    }

    target.notes.push(...source.notes)
    target.files.push(...source.files)
    target.evolucao.push(...source.evolucao)
    target.snapshots.push(...source.snapshots)

    for (const [moduleId, data] of Object.entries(source.modules)) {
      const existing = target.modules[moduleId]
      if (!existing) {
        target.modules[moduleId] = { ...data }
      } else {
        target.modules[moduleId] = mergeModulePayload(existing, data)
      }
    }

    store.prontuarios = store.prontuarios.filter(p => p.id !== source.id)
  }
}

export type RunPatientMergeSimOptions = {
  sourceId: string
  targetId: string
  /** Se true, usa a ordem bugada (update cego de prontuário antes do merge; sem CASCADE clínico). */
  legacyBuggy?: boolean
}

/**
 * Simula o unificar em memória (inclui CASCADE no delete) para testes internos.
 */
export function runPatientMergeSim(
  store: PatientMergeSimStore,
  options: RunPatientMergeSimOptions,
): { ok: true } | { ok: false; error: string } {
  const { sourceId, targetId, legacyBuggy = false } = options
  if (!store.patients.has(sourceId)) return { ok: false, error: 'source missing' }
  if (!store.patients.has(targetId)) return { ok: false, error: 'target missing' }
  if (sourceId === targetId) return { ok: true }

  // aliases → target
  for (const alias of store.aliases) {
    if (alias.patientId === sourceId) alias.patientId = targetId
  }

  for (const b of store.bookings) {
    if (b.patientId === sourceId) b.patientId = targetId
  }
  for (const m of store.manuals) {
    if (m.patientId === sourceId) m.patientId = targetId
  }

  if (legacyBuggy) {
    // BUG: reassign cego antes do merge → merge não acha origem
    for (const p of store.prontuarios) {
      if (p.patientId === sourceId) p.patientId = targetId
    }
    mergeProntuariosSim(store, sourceId, targetId)
    // BUG: não reassigna tabelas CASCADE
    cascadeDeletePatient(store, sourceId)
    return { ok: true }
  }

  mergeProntuariosSim(store, sourceId, targetId)

  for (const row of store.clinicalFichas) {
    if (row.patientId === sourceId) row.patientId = targetId
  }
  for (const row of store.clinicalDocs) {
    if (row.patientId === sourceId) row.patientId = targetId
  }
  for (const row of store.archives) {
    if (row.patientId === sourceId) row.patientId = targetId
  }

  const sourceCpf = store.cpfByPatient.get(sourceId) ?? null
  const targetCpf = store.cpfByPatient.get(targetId) ?? null
  const sourceProfile = store.personProfileByPatient.get(sourceId) ?? null
  const targetProfile = store.personProfileByPatient.get(targetId) ?? null

  // Apaga origem antes de copiar CPF (mesmo unique parcial do Postgres).
  cascadeDeletePatient(store, sourceId)

  if (sourceCpf && !targetCpf) store.cpfByPatient.set(targetId, sourceCpf)
  if (sourceProfile && !targetProfile) {
    store.personProfileByPatient.set(targetId, sourceProfile)
  }

  return { ok: true }
}

export function countProntuariosForPatient(
  store: PatientMergeSimStore,
  patientId: string,
  schemaId?: string,
): number {
  return store.prontuarios.filter(
    p => p.patientId === patientId && (schemaId == null || p.schemaId === schemaId),
  ).length
}
