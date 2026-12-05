import type { NearAdd } from '@/lib/clinical-documents/types/prescription'
import type { EyeRow } from '@/lib/clinical-documents/types/prescription'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import { resolveNearMode } from '@/lib/clinical-documents/format/prescription-near'

function eyeRowHasPrescribedRx(row: EyeRow): boolean {
  return [row.spherical, row.cylindrical, row.axis, row.dnp].some(v => v.trim() !== '')
}

function tableHasPrescribedRx(table: { od: EyeRow; oe: EyeRow }): boolean {
  return eyeRowHasPrescribedRx(table.od) || eyeRowHasPrescribedRx(table.oe)
}

function nearAddHasPrescribedRx(add: NearAdd): boolean {
  if (add.separateEyes) {
    return [add.od, add.oe].some(v => v.trim() !== '')
  }
  return [add.ao, add.od, add.oe].some(v => v.trim() !== '')
}

/** RX final da ficha com pelo menos um grau informado (longe ou perto). */
export function clinicalRecordHasPrescribedRx(record: ClinicalRecordPayload): boolean {
  const { far, near, nearMode, nearAdd } = record.finalRx
  if (tableHasPrescribedRx(far)) return true
  if (resolveNearMode(nearMode) === 'add') {
    return nearAddHasPrescribedRx(nearAdd)
  }
  return tableHasPrescribedRx(near)
}
