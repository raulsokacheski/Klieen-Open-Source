import { clinicalRecordHasPrescribedRx } from '@/lib/clinical-documents/clinical-record-has-prescribed-rx'
import { applyDnpToTable } from '../format/clinical-dnp-sync'
import type { ClinicalRecordPayload } from '../types/clinical-record'
import { normalizeClinicalDnpDp } from '../types/clinical-record'
import {
  createEmptyPrescription,
  type PrescriptionDnpDp,
  type PrescriptionPayload,
} from '../types/prescription'

const TO_MEASURE_LABEL = 'A medir'

function resolveDnpCells(dnpDp: ReturnType<typeof normalizeClinicalDnpDp>): {
  farOd: string
  farOe: string
  nearOd: string
  nearOe: string
} {
  if (!dnpDp.showOnPrescription) {
    return { farOd: '', farOe: '', nearOd: '', nearOe: '' }
  }
  if (dnpDp.toMeasure) {
    return {
      farOd: TO_MEASURE_LABEL,
      farOe: TO_MEASURE_LABEL,
      nearOd: TO_MEASURE_LABEL,
      nearOe: TO_MEASURE_LABEL,
    }
  }
  return {
    farOd: dnpDp.od.trim(),
    farOe: dnpDp.oe.trim(),
    nearOd: dnpDp.nearOd.trim(),
    nearOe: dnpDp.nearOe.trim(),
  }
}

function mapDnpDpMeta(
  dnpDp: ReturnType<typeof normalizeClinicalDnpDp>,
): PrescriptionDnpDp | undefined {
  if (!dnpDp.showOnPrescription && !dnpDp.toMeasure) {
    return undefined
  }
  return {
    // DP total fica só na ficha; nunca na receita impressa.
    dp: '',
    nearDp: '',
    showOnPrescription: dnpDp.showOnPrescription,
    toMeasure: dnpDp.toMeasure,
  }
}

/** Mapeia RX final da ficha para payload de receita. */
export function mapFichaToPrescription(
  ficha: ClinicalRecordPayload,
  overrides?: {
    patient?: Partial<PrescriptionPayload['patient']>
    footer?: Partial<PrescriptionPayload['footer']>
  },
): PrescriptionPayload {
  const base = createEmptyPrescription()
  const dnpDp = normalizeClinicalDnpDp(ficha.dnpDp)
  const dnpCells = resolveDnpCells(dnpDp)
  const { finalRx } = ficha

  const far = applyDnpToTable(finalRx.far, dnpCells.farOd, dnpCells.farOe)
  const near = applyDnpToTable(finalRx.near, dnpCells.nearOd, dnpCells.nearOe)
  const dnpDpMeta = mapDnpDpMeta(dnpDp)

  return {
    ...base,
    paperSize: ficha.paperSize,
    header: { ...ficha.header },
    patient: {
      fullName: overrides?.patient?.fullName ?? ficha.patient.fullName,
    },
    far,
    near,
    nearMode: finalRx.nearMode,
    nearAdd: { ...finalRx.nearAdd },
    glassesOnlyForNear: finalRx.glassesOnlyForNear,
    ...(dnpDpMeta ? { dnpDp: dnpDpMeta } : {}),
    footer: {
      observation: ficha.finalRx.observation,
      city: overrides?.footer?.city ?? ficha.footer.city,
      date: overrides?.footer?.date ?? ficha.footer.date,
    },
  }
}

/**
 * Força o grau óptico da receita a partir da RX final da ficha.
 * Copia também a observação da RX final. Preserva header, patient,
 * paperSize e cidade/data do rodapé da receita.
 * Retorna null se a ficha não tem RX final preenchida.
 */
export function applyFichaRxOntoPrescription(
  prescription: PrescriptionPayload,
  ficha: ClinicalRecordPayload,
): PrescriptionPayload | null {
  if (!clinicalRecordHasPrescribedRx(ficha)) return null
  const fromFicha = mapFichaToPrescription(ficha)
  return {
    ...prescription,
    far: fromFicha.far,
    near: fromFicha.near,
    nearMode: fromFicha.nearMode,
    nearAdd: { ...fromFicha.nearAdd },
    glassesOnlyForNear: fromFicha.glassesOnlyForNear,
    dnpDp: fromFicha.dnpDp,
    footer: {
      ...prescription.footer,
      observation: fromFicha.footer.observation,
    },
  }
}

/**
 * Atualiza a receita editável a partir da ficha.
 * Com RX final preenchida: copia grau (longe/perto/ADD) + DNP/DP + observação.
 * Sem RX final: só sincroniza DNP/DP (não apaga grau já na receita).
 * Cabeçalho, paciente e cidade/data do rodapé da receita são preservados.
 */
export function mergePrescriptionFromFicha(
  prescription: PrescriptionPayload,
  ficha: ClinicalRecordPayload,
): PrescriptionPayload {
  const applied = applyFichaRxOntoPrescription(prescription, ficha)
  if (applied) return applied

  const fromFicha = mapFichaToPrescription(ficha)
  return {
    ...prescription,
    far: {
      od: { ...prescription.far.od, dnp: fromFicha.far.od.dnp },
      oe: { ...prescription.far.oe, dnp: fromFicha.far.oe.dnp },
    },
    near: {
      od: { ...prescription.near.od, dnp: fromFicha.near.od.dnp },
      oe: { ...prescription.near.oe, dnp: fromFicha.near.oe.dnp },
    },
    dnpDp: fromFicha.dnpDp,
  }
}

/** @deprecated Preferir mergePrescriptionFromFicha (sincroniza RX final + DNP). */
export function mergePrescriptionDnpFromFicha(
  prescription: PrescriptionPayload,
  ficha: ClinicalRecordPayload,
): PrescriptionPayload {
  return mergePrescriptionFromFicha(prescription, ficha)
}
