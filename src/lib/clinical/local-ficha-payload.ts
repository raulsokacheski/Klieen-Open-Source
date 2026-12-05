export type LocalClinicalPayload = {
  queixa: string
  refracao: string
  conduta: string
}

const EMPTY: LocalClinicalPayload = { queixa: '', refracao: '', conduta: '' }

function clip(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 2000) : ''
}

export function parseLocalClinicalPayload(value: unknown): LocalClinicalPayload {
  if (!value || typeof value !== 'object') return { ...EMPTY }
  const row = value as Record<string, unknown>
  return {
    queixa: clip(row.queixa),
    refracao: clip(row.refracao),
    conduta: clip(row.conduta),
  }
}

export function localClinicalPayloadIsEmpty(payload: LocalClinicalPayload): boolean {
  return !payload.queixa.trim() && !payload.refracao.trim() && !payload.conduta.trim()
}
