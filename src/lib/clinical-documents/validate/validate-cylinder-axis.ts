import {
  resolveNearMode,
  syncNearCylinderAxisFromFar,
} from '@/lib/clinical-documents/format/prescription-near'
import { normalizeCylindrical } from '@/lib/clinical-documents/format/prescription-format'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import type {
  EyeRow,
  PrescriptionPayload,
  PrescriptionTable,
} from '@/lib/clinical-documents/types/prescription'

export type CylinderAxisIssue = {
  eye: 'od' | 'oe'
}

export type CylinderAxisTableContext = {
  tableLabel: string
  issues: CylinderAxisIssue[]
}

/** Cilíndrico diferente de zero (0,00 não exige eixo). */
export function hasSignificantCylindrical(raw: string): boolean {
  const normalized = normalizeCylindrical(raw)
  if (!normalized) return false
  const num = Number.parseFloat(normalized)
  return !Number.isNaN(num) && num !== 0
}

export function hasAxisValue(raw: string): boolean {
  return raw.trim() !== ''
}

export function eyeRowHasCylinderWithoutAxis(row: EyeRow): boolean {
  return (
    hasSignificantCylindrical(row.cylindrical) && !hasAxisValue(row.axis)
  )
}

function effectiveEyeRow(
  table: PrescriptionTable,
  eye: 'od' | 'oe',
  inheritCylinderAxisFrom?: PrescriptionTable,
): EyeRow {
  const row = table[eye]
  if (inheritCylinderAxisFrom && row.spherical.trim()) {
    return {
      ...row,
      cylindrical: inheritCylinderAxisFrom[eye].cylindrical,
      axis: inheritCylinderAxisFrom[eye].axis,
    }
  }
  return row
}

export function findCylinderAxisIssuesInTable(
  table: PrescriptionTable,
  inheritCylinderAxisFrom?: PrescriptionTable,
): CylinderAxisIssue[] {
  const issues: CylinderAxisIssue[] = []
  for (const eye of ['od', 'oe'] as const) {
    const row = effectiveEyeRow(table, eye, inheritCylinderAxisFrom)
    if (eyeRowHasCylinderWithoutAxis(row)) {
      issues.push({ eye })
    }
  }
  return issues
}

export function formatCylinderAxisWarning(issues: CylinderAxisIssue[]): string {
  if (issues.length === 0) return ''
  const labels = issues.map((issue) => (issue.eye === 'od' ? 'O.D.' : 'O.E.'))
  if (labels.length === 1) {
    return `${labels[0]}: informe o eixo quando houver valor cilíndrico.`
  }
  return `${labels.join(' e ')}: informe o eixo quando houver valor cilíndrico.`
}

export function formatCylinderAxisValidationSummary(
  contexts: CylinderAxisTableContext[],
): string {
  return contexts
    .map((ctx) => `${ctx.tableLabel}: ${formatCylinderAxisWarning(ctx.issues)}`)
    .join(' ')
}

export function validatePrescriptionCylinderAxis(
  payload: PrescriptionPayload,
): CylinderAxisTableContext[] {
  const contexts: CylinderAxisTableContext[] = []

  const farIssues = findCylinderAxisIssuesInTable(payload.far)
  if (farIssues.length) {
    contexts.push({ tableLabel: 'Para longe', issues: farIssues })
  }

  if (resolveNearMode(payload.nearMode) === 'table') {
    const nearSynced = syncNearCylinderAxisFromFar(payload.near, payload.far)
    const nearIssues = findCylinderAxisIssuesInTable(nearSynced)
    if (nearIssues.length) {
      contexts.push({ tableLabel: 'Para perto', issues: nearIssues })
    }
  }

  return contexts
}

export function validateClinicalRecordCylinderAxis(
  payload: ClinicalRecordPayload,
): CylinderAxisTableContext[] {
  const contexts: CylinderAxisTableContext[] = []

  const sections = [
    {
      label: 'Retinoscopia',
      far: payload.retinoscopy.far,
      near: payload.retinoscopy.near,
    },
    {
      label: 'Refração subjetiva',
      far: payload.refraction.far,
      near: payload.refraction.near,
    },
    {
      label: 'RX final',
      far: payload.finalRx.far,
      near:
        resolveNearMode(payload.finalRx.nearMode) === 'add'
          ? null
          : payload.finalRx.near,
    },
  ] as const

  for (const section of sections) {
    const tables: [string, PrescriptionTable | null][] = [
      ['Para longe', section.far],
      ['Para perto', section.near],
    ]
    for (const [distLabel, table] of tables) {
      if (!table) continue
      const issues = findCylinderAxisIssuesInTable(table)
      if (issues.length) {
        contexts.push({
          tableLabel: `${section.label} — ${distLabel}`,
          issues,
        })
      }
    }
  }

  return contexts
}

export function getPrescriptionCylinderAxisError(
  payload: PrescriptionPayload,
): string | null {
  const contexts = validatePrescriptionCylinderAxis(payload)
  if (!contexts.length) return null
  return formatCylinderAxisValidationSummary(contexts)
}

export function getClinicalRecordCylinderAxisError(
  payload: ClinicalRecordPayload,
): string | null {
  const contexts = validateClinicalRecordCylinderAxis(payload)
  if (!contexts.length) return null
  return formatCylinderAxisValidationSummary(contexts)
}
