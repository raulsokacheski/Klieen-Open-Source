export type EyeRow = {
  spherical: string
  cylindrical: string
  axis: string
  dnp: string
}

export type PrescriptionTable = {
  od: EyeRow
  oe: EyeRow
}

export type PaperSize = 'a4' | 'a5'

/** Tabela completa de grau ou apenas ADD (adição) para perto. */
export type NearVisionMode = 'table' | 'add'

export type NearAdd = {
  /** false = um valor para AO (ambos olhos); true = O.D. e O.E. separados */
  separateEyes: boolean
  ao: string
  od: string
  oe: string
}

export type DocumentHeader = {
  logoUrl: string
  professionalName: string
  professionalTitle: string
  registration: string
  phone: string
  /** Modo clínica: profissional atendente (nome). */
  attendingProfessionalName?: string
  /** Modo clínica: registro do profissional atendente. */
  attendingRegistration?: string
}

/** DP e opções de exibição de DNP vindas da ficha clínica. */
export type PrescriptionDnpDp = {
  dp: string
  nearDp: string
  showOnPrescription: boolean
  toMeasure: boolean
}

export type PrescriptionPayload = {
  id?: string
  createdAt?: string
  paperSize: PaperSize
  header: DocumentHeader
  patient: { fullName: string }
  far: PrescriptionTable
  nearMode: NearVisionMode
  /** Quando true, a impressão da RX omite o bloco "Para Longe". */
  glassesOnlyForNear: boolean
  near: PrescriptionTable
  nearAdd: NearAdd
  /** Meta DNP/DP da ficha (coluna DNP na receita; DP total nunca é impressa). */
  dnpDp?: PrescriptionDnpDp
  footer: {
    observation: string
    city: string
    date: string
  }
  addendumMeta?: {
    reason: string
  }
}

export const emptyEyeRow = (): EyeRow => ({
  spherical: '',
  cylindrical: '',
  axis: '',
  dnp: '',
})

/** Tabela de grau vazia; opcionalmente preserva DNP (seção dedicada na ficha). */
export const emptyPrescriptionTable = (
  preserveDnpFrom?: PrescriptionTable,
): PrescriptionTable => ({
  od: {
    ...emptyEyeRow(),
    dnp: preserveDnpFrom?.od.dnp ?? '',
  },
  oe: {
    ...emptyEyeRow(),
    dnp: preserveDnpFrom?.oe.dnp ?? '',
  },
})

export const emptyNearAdd = (): NearAdd => ({
  separateEyes: false,
  ao: '',
  od: '',
  oe: '',
})

export const createEmptyPrescription = (): PrescriptionPayload => ({
  paperSize: 'a4',
  header: {
    logoUrl: '',
    professionalName: '',
    professionalTitle: '',
    registration: '',
    phone: '',
  },
  patient: { fullName: '' },
  far: { od: emptyEyeRow(), oe: emptyEyeRow() },
  nearMode: 'add',
  glassesOnlyForNear: false,
  near: { od: emptyEyeRow(), oe: emptyEyeRow() },
  nearAdd: emptyNearAdd(),
  footer: {
    observation: '',
    city: '',
    date: new Date().toISOString().slice(0, 10),
  },
})

export function isPaperSize(value: unknown): value is PaperSize {
  return value === 'a4' || value === 'a5'
}

function tableHasDnp(table: PrescriptionTable): boolean {
  return [table.od.dnp, table.oe.dnp].some((value) => value.trim() !== '')
}

/** Coluna DNP na receita: oculta só quando explicitamente desativada na ficha. */
export function prescriptionShowsDnpColumn(payload: PrescriptionPayload): boolean {
  if (payload.dnpDp?.showOnPrescription === false) return false
  if (payload.dnpDp?.showOnPrescription === true || payload.dnpDp?.toMeasure) {
    return true
  }
  return tableHasDnp(payload.far) || tableHasDnp(payload.near)
}

export function normalizePrescriptionPayload(
  stored?: Partial<PrescriptionPayload> | Record<string, unknown> | null,
): PrescriptionPayload {
  const base = createEmptyPrescription()
  if (!stored || typeof stored !== 'object') return base

  const storedNearMode = Object.prototype.hasOwnProperty.call(stored, 'nearMode')
    ? (stored as { nearMode?: string }).nearMode
    : undefined
  const resolvedNearMode: NearVisionMode =
    storedNearMode === undefined
      ? 'table'
      : storedNearMode === 'add' || storedNearMode === 'dd'
        ? 'add'
        : 'table'

  const merged = {
    ...base,
    ...stored,
    nearMode: resolvedNearMode,
    header: { ...base.header, ...(stored.header as PrescriptionPayload['header']) },
    patient: { ...base.patient, ...(stored.patient as PrescriptionPayload['patient']) },
    far: {
      od: { ...base.far.od, ...(stored.far as PrescriptionTable | undefined)?.od },
      oe: { ...base.far.oe, ...(stored.far as PrescriptionTable | undefined)?.oe },
    },
    near: {
      od: { ...base.near.od, ...(stored.near as PrescriptionTable | undefined)?.od },
      oe: { ...base.near.oe, ...(stored.near as PrescriptionTable | undefined)?.oe },
    },
    nearAdd: {
      ...base.nearAdd,
      ...(stored.nearAdd as NearAdd | undefined),
    },
    footer: { ...base.footer, ...(stored.footer as PrescriptionPayload['footer']) },
    dnpDp: stored.dnpDp as PrescriptionDnpDp | undefined,
  } satisfies PrescriptionPayload

  if (!merged.dnpDp && (tableHasDnp(merged.far) || tableHasDnp(merged.near))) {
    const toMeasure = [merged.far.od.dnp, merged.far.oe.dnp].some(
      (value) => value.trim() === 'A medir',
    )
    merged.dnpDp = {
      dp: '',
      nearDp: '',
      showOnPrescription: true,
      toMeasure,
    }
  }

  return merged
}
