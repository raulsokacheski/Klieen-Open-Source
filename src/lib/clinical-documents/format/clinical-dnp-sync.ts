import type { ClinicalRecordPayload } from "@/lib/clinical-documents/types/clinical-record";
import { normalizeClinicalDnpDp } from "@/lib/clinical-documents/types/clinical-record";
import type { PrescriptionTable } from "@/lib/clinical-documents/types/prescription";

/** Converte DNP/DP digitado (32 ou 32,5) em número. */
export function parseDnpNumeric(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!t) return null;
  const n = Number.parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

export function formatDnpNumeric(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace(".", ",");
}

function buildMmWheelOptions(min: number, max: number, step: number): string[] {
  const values: string[] = [];
  const steps = Math.round((max - min) / step);
  for (let i = 0; i <= steps; i++) {
    values.push(formatDnpNumeric(min + i * step));
  }
  return ["", ...values];
}

/** DNP: 20–90 mm, passo 0,5. */
export const DNP_MM_WHEEL_OPTIONS = buildMmWheelOptions(20, 90, 0.5);

/** DP: 20–160 mm, passo 0,5. */
export const DP_MM_WHEEL_OPTIONS = buildMmWheelOptions(20, 160, 0.5);

export function normalizeDnpMmSelection(
  raw: string,
  options: readonly string[],
): string {
  const trimmed = raw.trim().replace(".", ",");
  if (!trimmed) return "";
  const n = parseDnpNumeric(trimmed);
  if (n === null) return "";
  const formatted = formatDnpNumeric(n);
  if (options.includes(formatted)) return formatted;
  // Aproxima ao passo 0,5 mais próximo dentro da faixa da lista (exceto vazio).
  const numericOpts = options
    .filter(Boolean)
    .map((o) => parseDnpNumeric(o))
    .filter((v): v is number => v !== null);
  if (numericOpts.length === 0) return formatted;
  let best = numericOpts[0]!;
  let bestDist = Math.abs(best - n);
  for (const v of numericOpts) {
    const d = Math.abs(v - n);
    if (d < bestDist) {
      best = v;
      bestDist = d;
    }
  }
  return formatDnpNumeric(best);
}

export function formatDnpMmWheelLabel(option: string): string {
  if (!option) return "—";
  return `${option} mm`;
}

/** DP (e campos mm): ponto vira vírgula; uma vírgula decimal. */
export function normalizeDpInput(raw: string): string {
  if (!raw) return "";
  const withComma = raw.replace(/\./g, ",");
  const cleaned = withComma.replace(/[^\d,]/g, "");
  const commaPos = cleaned.indexOf(",");
  if (commaPos === -1) return cleaned;

  const before = cleaned.slice(0, commaPos);
  const after = cleaned.slice(commaPos + 1).replace(/,/g, "").slice(0, 1);
  if (cleaned.endsWith(",") && after.length === 0) return `${before},`;
  return after ? `${before},${after}` : before;
}

/** DP = DNP O.D. + DNP O.E. quando os dois são numéricos. */
export function computeDpFromDnpOdOe(od: string, oe: string): string | null {
  const nOd = parseDnpNumeric(od);
  const nOe = parseDnpNumeric(oe);
  if (nOd === null || nOe === null) return null;
  return formatDnpNumeric(nOd + nOe);
}

function tableDnp(table: PrescriptionTable): { od: string; oe: string } {
  return {
    od: table.od.dnp.trim(),
    oe: table.oe.dnp.trim(),
  };
}

/** Prioridade: RX final → subjetiva → retinoscopia (longe). */
export function mergeDnpFromRxFar(record: ClinicalRecordPayload): {
  od: string;
  oe: string;
} {
  const sources = [
    record.retinoscopy.far,
    record.refraction.far,
    record.finalRx.far,
  ];
  let od = "";
  let oe = "";
  for (const table of sources) {
    const d = tableDnp(table);
    if (d.od) od = d.od;
    if (d.oe) oe = d.oe;
  }
  return { od, oe };
}

/** Prioridade: RX final → subjetiva → retinoscopia (perto). */
export function mergeDnpFromRxNear(record: ClinicalRecordPayload): {
  nearOd: string;
  nearOe: string;
} {
  const sources = [
    record.retinoscopy.near,
    record.refraction.near,
    record.finalRx.near,
  ];
  let nearOd = "";
  let nearOe = "";
  for (const table of sources) {
    const d = tableDnp(table);
    if (d.od) nearOd = d.od;
    if (d.oe) nearOe = d.oe;
  }
  return { nearOd, nearOe };
}

export function applyDnpToTable(
  table: PrescriptionTable,
  od: string,
  oe: string,
): PrescriptionTable {
  return {
    od: { ...table.od, dnp: od },
    oe: { ...table.oe, dnp: oe },
  };
}

/** Replica DNP/DP central nas tabelas de longe e perto. */
export function propagateDnpDpToRx(
  record: ClinicalRecordPayload,
): ClinicalRecordPayload {
  const dnpDp = normalizeClinicalDnpDp(record.dnpDp);
  const { od, oe, nearOd, nearOe } = dnpDp;
  return {
    ...record,
    dnpDp,
    retinoscopy: {
      ...record.retinoscopy,
      far: applyDnpToTable(record.retinoscopy.far, od, oe),
      near: applyDnpToTable(record.retinoscopy.near, nearOd, nearOe),
    },
    refraction: {
      ...record.refraction,
      far: applyDnpToTable(record.refraction.far, od, oe),
      near: applyDnpToTable(record.refraction.near, nearOd, nearOe),
    },
    finalRx: {
      ...record.finalRx,
      far: applyDnpToTable(record.finalRx.far, od, oe),
      near: applyDnpToTable(record.finalRx.near, nearOd, nearOe),
    },
  };
}

/** @deprecated Use propagateDnpDpToRx */
export const propagateDnpDpToRxFar = propagateDnpDpToRx;

/** Atualiza bloco central a partir das DNP nas tabelas. */
export function syncDnpDpFromRx(
  record: ClinicalRecordPayload,
): ClinicalRecordPayload {
  const { od, oe } = mergeDnpFromRxFar(record);
  const { nearOd, nearOe } = mergeDnpFromRxNear(record);
  const dp = computeDpFromDnpOdOe(od, oe);
  const nearDp = computeDpFromDnpOdOe(nearOd, nearOe);
  return {
    ...record,
    dnpDp: {
      ...normalizeClinicalDnpDp(record.dnpDp),
      od,
      oe,
      nearOd,
      nearOe,
      ...(dp !== null ? { dp } : {}),
      ...(nearDp !== null ? { nearDp } : {}),
    },
  };
}

/** Aplica alteração em DNP/DP e recalcula DP quando OD e OE estão preenchidos. */
export function patchDnpDp(
  current: ClinicalRecordPayload["dnpDp"],
  partial: Partial<ClinicalRecordPayload["dnpDp"]>,
): ClinicalRecordPayload["dnpDp"] {
  const next = { ...normalizeClinicalDnpDp(current), ...partial };
  if ("od" in partial || "oe" in partial) {
    const dp = computeDpFromDnpOdOe(next.od, next.oe);
    if (dp !== null) return { ...next, dp };
  }
  if ("nearOd" in partial || "nearOe" in partial) {
    const nearDp = computeDpFromDnpOdOe(next.nearOd, next.nearOe);
    if (nearDp !== null) return { ...next, nearDp };
  }
  return next;
}

/** Preenche DNP/DP central a partir das tabelas (dados antigos na coluna DNP). */
export function hydrateDnpDpFromRecord(
  record: ClinicalRecordPayload,
): ClinicalRecordPayload {
  const dnpDp = normalizeClinicalDnpDp(record.dnpDp);
  const far = mergeDnpFromRxFar(record);
  const near = mergeDnpFromRxNear(record);
  const next = patchDnpDp(dnpDp, {
    od: dnpDp.od || far.od,
    oe: dnpDp.oe || far.oe,
    nearOd: dnpDp.nearOd || near.nearOd,
    nearOe: dnpDp.nearOe || near.nearOe,
  });
  return propagateDnpDpToRx({ ...record, dnpDp: next });
}

export function withRxFarTableUpdate(
  record: ClinicalRecordPayload,
  section: "retinoscopy" | "refraction" | "finalRx",
  far: PrescriptionTable,
): ClinicalRecordPayload {
  const next: ClinicalRecordPayload = {
    ...record,
    [section]: {
      ...record[section],
      far,
    },
  };
  return syncDnpDpFromRx(next);
}
