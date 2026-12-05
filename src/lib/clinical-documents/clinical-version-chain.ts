/** Entrada de uma versão (original ou adendo) de ficha/documento clínico. */
export type ClinicalVersionEntry = {
  id: string
  parentId: string | null
  rootId: string
  payload: Record<string, unknown>
  finalizedAt: string | null
  updatedAt: string
  addendumReason: string | null
}

export function extractAddendumReason(
  payload: Record<string, unknown> | null | undefined,
): string | null {
  const reason = (payload as { addendumMeta?: { reason?: string } } | null | undefined)
    ?.addendumMeta?.reason
  const trimmed = reason?.trim()
  return trimmed || null
}

type VersionableRow = {
  id: string
  parentId: string | null
  payload: Record<string, unknown>
  finalizedAt: string | null
  updatedAt: string
}

/**
 * Agrupa um registro raiz + adendos diretos.
 * Retorna cadeia ordenada (mais antigo → mais novo) e a versão mais recente.
 */
export function buildClinicalVersionChain(
  root: VersionableRow,
  addenda: VersionableRow[],
): { versions: ClinicalVersionEntry[]; latest: ClinicalVersionEntry } {
  const children = addenda
    .filter((row) => row.parentId === root.id)
    .slice()
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))

  const versions: ClinicalVersionEntry[] = [
    {
      id: root.id,
      parentId: null,
      rootId: root.id,
      payload: root.payload,
      finalizedAt: root.finalizedAt,
      updatedAt: root.updatedAt,
      addendumReason: null,
    },
    ...children.map((row) => ({
      id: row.id,
      parentId: row.parentId,
      rootId: root.id,
      payload: row.payload,
      finalizedAt: row.finalizedAt,
      updatedAt: row.updatedAt,
      addendumReason: extractAddendumReason(row.payload),
    })),
  ]

  const latest = versions[versions.length - 1]!
  return { versions, latest }
}
