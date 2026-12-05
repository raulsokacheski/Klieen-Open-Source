import type {
  NearAdd,
  NearVisionMode,
  PaperSize,
  PrescriptionPayload,
  PrescriptionTable,
} from './prescription'
import {
  emptyNearAdd,
  emptyPrescriptionTable,
} from './prescription'
import {
  defaultOphthalmicExamModule,
  normalizeOphthalmicExamModule,
  type OphthalmicExamModule,
} from './ophthalmic-exam'
import { formatPhoneMask } from '../format/prescription-format'

export type VisualAcuityEye = {
  /** Sem correção */
  sc: string;
  /** Letras na linha SC (−5 a +5; vazio = sem sufixo) */
  scMod: string;
  /** Com correção */
  cc: string;
  /** Letras na linha CC (−5 a +5; vazio = sem sufixo) */
  ccMod: string;
  /** Estenopeico / PH */
  ph: string;
  /** Jaeger (perto): J1–J5 */
  j: string;
};

export const JAEGER_OPTIONS = ["J1", "J2", "J3", "J4", "J5"] as const;

/** Denominadores Snellen (valor gravado como 20/XXX). */
export const SNELLEN_20_DENOMINATORS = [
  800, 400, 200, 100, 70, 50, 40, 30, 25, 20, 15, 10,
] as const;
export type VisualAcuityPair = {
  od: VisualAcuityEye;
  oe: VisualAcuityEye;
  /** Ambos os olhos */
  ao: VisualAcuityEye;
};

/** Tipo de optotipo usado na acuidade visual. */
export type VisualAcuityOptotype =
  | ""
  | "snellen_letras"
  | "optotipo_e"
  | "landolt"
  | "numeros"
  | "etdrs"
  | "figuras"
  | "outro";

export const VISUAL_ACUITY_OPTOTYPE_OPTIONS: {
  id: Exclude<VisualAcuityOptotype, "">;
  label: string;
}[] = [
  { id: "snellen_letras", label: "Snellen (letras)" },
  { id: "optotipo_e", label: "Optotipo E" },
  { id: "landolt", label: "Landolt (anel)" },
  { id: "numeros", label: "Números" },
  { id: "etdrs", label: "ETDRS" },
  { id: "figuras", label: "Figuras" },
  { id: "outro", label: "Outro" },
];

export function formatVisualAcuityOptotype(
  value: VisualAcuityOptotype | string | undefined,
): string {
  if (!value) return "";
  const opt = VISUAL_ACUITY_OPTOTYPE_OPTIONS.find((o) => o.id === value);
  return opt?.label ?? value;
}

/** Notação da tabela de acuidade: Snellen 20/ ou Jaeger J1–J5. */
export type VisualAcuityNotation = "snellen_20" | "jaeger";

export const VISUAL_ACUITY_NOTATION_OPTIONS: {
  id: VisualAcuityNotation;
  label: string;
}[] = [
  { id: "snellen_20", label: "20/" },
  { id: "jaeger", label: "J" },
];

export function normalizeVisualAcuityNotation(
  value: string | undefined,
): VisualAcuityNotation {
  return value === "jaeger" ? "jaeger" : "snellen_20";
}

export function formatVisualAcuityNotation(
  value: VisualAcuityNotation | string | undefined,
): string {
  const n = normalizeVisualAcuityNotation(value);
  return n === "jaeger" ? "Jaeger (J)" : "Snellen (20/)";
}

export type VisualAcuitySection = {
  far: VisualAcuityPair;
  near: VisualAcuityPair;
  optotype: VisualAcuityOptotype;
  /** Notação da tabela para longe. */
  farNotation: VisualAcuityNotation;
  /** Notação da tabela para perto. */
  nearNotation: VisualAcuityNotation;
};

/** Acuidade compacta dentro da refração objetiva/subjetiva (sem SC/CC/PH). */
export type RefractionAcuityEye = {
  value: string;
  /** Sinais de linha (−5 … +5). */
  mod: string;
};

export type RefractionAcuity = {
  notation: VisualAcuityNotation;
  od: RefractionAcuityEye;
  oe: RefractionAcuityEye;
  ao: RefractionAcuityEye;
};

export function emptyRefractionAcuityEye(): RefractionAcuityEye {
  return { value: "", mod: "" };
}

export function emptyRefractionAcuity(
  notation: VisualAcuityNotation = "snellen_20",
): RefractionAcuity {
  return {
    notation,
    od: emptyRefractionAcuityEye(),
    oe: emptyRefractionAcuityEye(),
    ao: emptyRefractionAcuityEye(),
  };
}

export function normalizeRefractionAcuity(
  stored?: Partial<RefractionAcuity> | null,
  fallbackNotation: VisualAcuityNotation = "snellen_20",
): RefractionAcuity {
  const base = emptyRefractionAcuity(fallbackNotation);
  if (!stored) return base;
  const eye = (
    patch?: Partial<RefractionAcuityEye> | null,
  ): RefractionAcuityEye => ({
    value: patch?.value ?? "",
    mod: patch?.mod ?? "",
  });
  return {
    notation: stored.notation
      ? normalizeVisualAcuityNotation(stored.notation)
      : base.notation,
    od: eye(stored.od),
    oe: eye(stored.oe),
    ao: eye(stored.ao),
  };
}

/** Acuidade compacta para longe e para perto, após o grau de cada módulo. */
export type RefractionAcuityPair = {
  far: RefractionAcuity;
  near: RefractionAcuity;
};

export function emptyRefractionAcuityPair(): RefractionAcuityPair {
  return {
    far: emptyRefractionAcuity("snellen_20"),
    near: emptyRefractionAcuity("jaeger"),
  };
}

function isLegacySingleRefractionAcuity(
  stored: object,
): stored is Partial<RefractionAcuity> {
  return !("far" in stored) && !("near" in stored);
}

/** Aceita o par novo ou a acuidade única antiga (migra para longe). */
export function normalizeRefractionAcuityPair(
  stored?: unknown,
): RefractionAcuityPair {
  const defaults = emptyRefractionAcuityPair();
  if (!stored || typeof stored !== "object") return defaults;
  if (isLegacySingleRefractionAcuity(stored)) {
    const legacy = normalizeRefractionAcuity(stored);
    if (legacy.notation === "jaeger") {
      return { far: defaults.far, near: legacy };
    }
    return { far: legacy, near: defaults.near };
  }
  const pair = stored as Partial<RefractionAcuityPair>;
  return {
    far: normalizeRefractionAcuity(pair.far, "snellen_20"),
    near: normalizeRefractionAcuity(pair.near, "jaeger"),
  };
}

/** Tipo de lente em uso (vazio = não informado). */
export type LensesInUse =
  | ""
  | "monofocal"
  | "multifocal"
  | "ultex"
  | "executive"
  /** Legados — ainda podem existir em fichas salvas. */
  | "bifocal"
  | "bifocal-ultex"
  | "bifocal-flat-top"
  | "bifocal-kriptok";

/** Opções atuais da UI / impressão. */
export const LENSES_IN_USE_OPTIONS: {
  id: "monofocal" | "multifocal" | "ultex" | "executive";
  label: string;
}[] = [
  { id: "monofocal", label: "Monofocal" },
  { id: "multifocal", label: "Multifocal" },
  { id: "ultex", label: "Ultex" },
  { id: "executive", label: "Executive" },
];

/** Normaliza ids legados para a opção atual correspondente. */
export function normalizeLensesInUseOption(
  value: string,
): "" | "monofocal" | "multifocal" | "ultex" | "executive" {
  const trimmed = value.trim();
  if (
    trimmed === "monofocal" ||
    trimmed === "multifocal" ||
    trimmed === "ultex" ||
    trimmed === "executive"
  ) {
    return trimmed;
  }
  if (trimmed === "bifocal-ultex") return "ultex";
  if (trimmed === "bifocal-executive") return "executive";
  return "";
}

export function formatLensesInUse(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const current = normalizeLensesInUseOption(trimmed);
  if (current) {
    return LENSES_IN_USE_OPTIONS.find((o) => o.id === current)?.label ?? current;
  }
  // Legados sem mapeamento direto
  if (trimmed === "bifocal") return "Bifocal";
  if (trimmed === "bifocal-flat-top") return "Flat-top";
  if (trimmed === "bifocal-kriptok") return "Kriptok";
  return trimmed;
}

/**
 * Recência do último exame (faixas objetivas).
 * Valores legados AAAA-MM-DD ainda podem existir em fichas antigas.
 */
export type LastExamRecency =
  | ""
  | "1-consulta"
  | "1-3m"
  | "4-6m"
  | "7-11m"
  | "1y"
  | "18m"
  | "2y"
  | "3y+";

export const LAST_EXAM_RECENCY_OPTIONS: {
  id: Exclude<LastExamRecency, "">;
  label: string;
}[] = [
  { id: "1-consulta", label: "1 consulta" },
  { id: "1-3m", label: "1 a 3 meses" },
  { id: "4-6m", label: "4 a 6 meses" },
  { id: "7-11m", label: "7 a 11 meses" },
  { id: "1y", label: "1 ano" },
  { id: "18m", label: "1 ano e meio" },
  { id: "2y", label: "2 anos" },
  { id: "3y+", label: "3 anos ou mais" },
];

export function formatLastExamRecency(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const option = LAST_EXAM_RECENCY_OPTIONS.find((o) => o.id === trimmed);
  if (option) return option.label;
  // Aliases legados (opções anteriores da UI)
  if (trimmed === "1-6m") return "1 a 6 meses";
  if (trimmed === "6-12m") return "6 a 12 meses";
  // Legado: data ISO AAAA-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const [year, month, day] = trimmed.slice(0, 10).split("-");
    if (year && month && day) return `${day}/${month}/${year}`;
  }
  return trimmed;
}

/** DNP por olho, distância interpupilar e exibição na receita. */
export type ClinicalDnpDp = {
  /** DNP O.D. — longe. */
  od: string;
  /** DNP O.E. — longe. */
  oe: string;
  /** DP — longe (soma OD + OE quando ambos numéricos). */
  dp: string;
  /** DNP O.D. — perto. */
  nearOd: string;
  /** DNP O.E. — perto. */
  nearOe: string;
  /** DP — perto (soma near OD + OE quando ambos numéricos). */
  nearDp: string;
  /** Incluir DNP na RX final impressa na ficha. */
  showOnPrescription: boolean;
  /** Na receita, exibir "A medir" em vez dos valores numéricos. */
  toMeasure: boolean;
};

export function normalizeClinicalDnpDp(
  stored?: Partial<ClinicalDnpDp> | null,
): ClinicalDnpDp {
  return {
    od: stored?.od ?? "",
    oe: stored?.oe ?? "",
    dp: stored?.dp ?? "",
    nearOd: stored?.nearOd ?? "",
    nearOe: stored?.nearOe ?? "",
    nearDp: stored?.nearDp ?? "",
    showOnPrescription: stored?.showOnPrescription !== false,
    toMeasure: stored?.toMeasure === true,
  };
}

/** Conjuntos da ficha que podem ser ativados ou desativados. */
export const CLINICAL_RECORD_SECTION_IDS = [
  "header",
  "logo",
  "patient",
  "anamnesis",
  "visualAcuity",
  "dnpDp",
  "retinoscopy",
  "refraction",
  "iop",
  "ophthalmicExam",
  "diagnosis",
  "finalRx",
  "conduct",
  "footer",
] as const;

export type ClinicalRecordSectionId =
  (typeof CLINICAL_RECORD_SECTION_IDS)[number];

export type ClinicalRecordSections = Record<ClinicalRecordSectionId, boolean>;

export function defaultClinicalRecordSections(): ClinicalRecordSections {
  return CLINICAL_RECORD_SECTION_IDS.reduce(
    (acc, id) => {
      acc[id] = true;
      return acc;
    },
    {} as ClinicalRecordSections,
  );
}

export function normalizeClinicalRecordSections(
  stored?: Partial<ClinicalRecordSections> | null,
): ClinicalRecordSections {
  const defaults = defaultClinicalRecordSections();
  if (!stored) return defaults;
  for (const id of CLINICAL_RECORD_SECTION_IDS) {
    if (typeof stored[id] === "boolean") {
      defaults[id] = stored[id];
    }
  }
  return defaults;
}

export function isClinicalSectionEnabled(
  sections: ClinicalRecordSections | undefined,
  id: ClinicalRecordSectionId,
): boolean {
  return sections?.[id] !== false;
}

export type ClinicalRecordPayload = {
  paperSize: PaperSize;
  /** Quais conjuntos aparecem no formulário ativo, na pré-visualização e na impressão. */
  sections: ClinicalRecordSections;
  header: PrescriptionPayload["header"];
  patient: {
    fullName: string;
    birthDate: string;
    phone: string;
    occupation: string;
    /** CPF formatado (000.000.000-00) ou vazio. */
    cpf: string;
    /** Cidade do paciente (residência/referência). */
    city: string;
  };
  anamnesis: {
    /**
     * Recência do último exame (`1-consulta` | `1-3m` | `4-6m` | `7-11m` | `1y` | `18m` | `2y` | `3y+`).
     * Fichas antigas podem ter data AAAA-MM-DD ou ids legados (`1-6m`, `6-12m`).
     */
    lastExamDate: string;
    /** Monofocal, multifocal, Ultex ou Executive. */
    lensesInUse: LensesInUse;
    chiefComplaint: string;
    /** Observações de leisometria (texto livre). */
    leisometria: string;
    ocularHistory: string;
    generalHistory: string;
  };
  visualAcuity: VisualAcuitySection;
  /** Retinoscopia estática ou autorefrator (refração objetiva). */
  retinoscopy: {
    far: PrescriptionTable;
    /** Legado / DNP: tabela de perto não é mais editada (só ADD). */
    near: PrescriptionTable;
    nearAdd: NearAdd;
    /** Acuidade após o grau: longe (20/) e perto (J). */
    acuity: RefractionAcuityPair;
  };
  /** Afinamento (refração subjetiva). */
  refraction: {
    far: PrescriptionTable;
    /** Legado / DNP: tabela de perto não é mais editada (só ADD). */
    near: PrescriptionTable;
    nearAdd: NearAdd;
    /** Acuidade após o grau: longe (20/) e perto (J). */
    acuity: RefractionAcuityPair;
  };
  /** Prescrição final entregue ao paciente. */
  finalRx: ClinicalFinalRx;
  dnpDp: ClinicalDnpDp;
  /** Biomicroscopia, oftalmoscopia direta, pupilomotora e oculomotora. */
  ophthalmicExam: OphthalmicExamModule;
  exam: {
    iopOd: string;
    iopOe: string;
    other: string;
  };
  conclusion: {
    diagnosis: string;
    conduct: string;
  };
  footer: {
    city: string;
    date: string;
  };
  /** Metadados de adendo (correção pós-bloqueio). */
  addendumMeta?: {
    reason: string;
  };
};

const emptyVisualAcuityEye = (): VisualAcuityEye => ({
  sc: "",
  scMod: "",
  cc: "",
  ccMod: "",
  ph: "",
  j: "",
});

export const emptyVisualAcuityPair = (): VisualAcuityPair => ({
  od: emptyVisualAcuityEye(),
  oe: emptyVisualAcuityEye(),
  ao: emptyVisualAcuityEye(),
});

/** Padrão: Snellen (20/) para longe, Jaeger (J) para perto, optotipo Snellen letras. */
export function defaultVisualAcuitySection(): VisualAcuitySection {
  return {
    far: emptyVisualAcuityPair(),
    near: emptyVisualAcuityPair(),
    optotype: "snellen_letras",
    farNotation: "snellen_20",
    nearNotation: "jaeger",
  };
}

export function normalizeVisualAcuitySection(
  stored?: Partial<VisualAcuitySection> | null,
): VisualAcuitySection {
  const defaults = defaultVisualAcuitySection();
  if (!stored) return defaults;

  const mergeEye = (
    base: VisualAcuityEye,
    patch?: Partial<VisualAcuityEye>,
  ): VisualAcuityEye => ({ ...base, ...patch });

  const mergePair = (
    base: VisualAcuityPair,
    patch?: Partial<VisualAcuityPair>,
  ): VisualAcuityPair => ({
    od: mergeEye(base.od, patch?.od),
    oe: mergeEye(base.oe, patch?.oe),
    ao: mergeEye(base.ao, patch?.ao),
  });

  return {
    far: mergePair(defaults.far, stored.far),
    near: mergePair(defaults.near, stored.near),
    optotype:
      stored.optotype !== undefined ? stored.optotype : defaults.optotype,
    farNotation: stored.farNotation
      ? normalizeVisualAcuityNotation(stored.farNotation)
      : defaults.farNotation,
    nearNotation: stored.nearNotation
      ? normalizeVisualAcuityNotation(stored.nearNotation)
      : defaults.nearNotation,
  };
}

export function normalizeClinicalRecordPayload(
  record: ClinicalRecordPayload,
): ClinicalRecordPayload {
  return {
    ...record,
    patient: {
      fullName: record.patient?.fullName ?? "",
      birthDate: record.patient?.birthDate ?? "",
      phone: formatPhoneMask(record.patient?.phone ?? ""),
      occupation: record.patient?.occupation ?? "",
      cpf: record.patient?.cpf ?? "",
      city: record.patient?.city ?? "",
    },
    header: {
      ...record.header,
      phone: formatPhoneMask(record.header?.phone ?? ""),
    },
    anamnesis: {
      lastExamDate: record.anamnesis?.lastExamDate ?? "",
      lensesInUse: record.anamnesis?.lensesInUse ?? "",
      chiefComplaint: record.anamnesis?.chiefComplaint ?? "",
      leisometria: record.anamnesis?.leisometria ?? "",
      ocularHistory: record.anamnesis?.ocularHistory ?? "",
      generalHistory: record.anamnesis?.generalHistory ?? "",
    },
    visualAcuity: normalizeVisualAcuitySection(record.visualAcuity),
    retinoscopy: {
      far: record.retinoscopy?.far ?? emptyPrescriptionTable(),
      near: record.retinoscopy?.near ?? emptyPrescriptionTable(),
      nearAdd: normalizeNearAdd(record.retinoscopy?.nearAdd),
      acuity: normalizeRefractionAcuityPair(record.retinoscopy?.acuity),
    },
    refraction: {
      far: record.refraction?.far ?? emptyPrescriptionTable(),
      near: record.refraction?.near ?? emptyPrescriptionTable(),
      nearAdd: normalizeNearAdd(record.refraction?.nearAdd),
      acuity: normalizeRefractionAcuityPair(record.refraction?.acuity),
    },
    finalRx: normalizeClinicalFinalRx(record.finalRx),
    dnpDp: normalizeClinicalDnpDp(record.dnpDp),
    // Importações / payloads parciais podem trazer ophthalmicExam={} e
    // sobrescrever o default no parseClinicalPayload — normalizar evita crash na UI.
    ophthalmicExam: normalizeOphthalmicExamModule(record.ophthalmicExam),
  };
}

/** RX final da ficha — espelha opções de perto da receita. */
export type ClinicalFinalRx = {
  far: PrescriptionTable;
  near: PrescriptionTable;
  nearMode: NearVisionMode;
  nearAdd: NearAdd;
  glassesOnlyForNear: boolean;
  /** Acuidade após o grau prescrito: longe e perto. */
  acuity: RefractionAcuityPair;
  /** Observação impressa na receita (não confundir com Conduta da ficha). */
  observation: string;
};

export function normalizeNearAdd(
  stored?: Partial<NearAdd> | null,
): NearAdd {
  const base = emptyNearAdd();
  if (!stored) return base;
  return {
    separateEyes: stored.separateEyes ?? base.separateEyes,
    ao: stored.ao ?? base.ao,
    od: stored.od ?? base.od,
    oe: stored.oe ?? base.oe,
  };
}

export function normalizeClinicalFinalRx(
  stored?: Partial<ClinicalFinalRx> | null,
): ClinicalFinalRx {
  return {
    far: stored?.far ?? emptyPrescriptionTable(),
    near: stored?.near ?? emptyPrescriptionTable(),
    nearMode:
      stored == null
        ? "add"
        : stored.nearMode === "add" ||
            (stored.nearMode as string | undefined) === "dd"
          ? "add"
          : "table",
    nearAdd: normalizeNearAdd(stored?.nearAdd),
    glassesOnlyForNear: stored?.glassesOnlyForNear === true,
    acuity: normalizeRefractionAcuityPair(stored?.acuity),
    observation: stored?.observation ?? "",
  };
}

export const createEmptyClinicalRecord = (): ClinicalRecordPayload => ({
  paperSize: "a4",
  sections: defaultClinicalRecordSections(),
  header: {
    logoUrl: "",
    professionalName: "",
    professionalTitle: "",
    registration: "",
    phone: "",
  },
  patient: {
    fullName: "",
    birthDate: "",
    phone: "",
    occupation: "",
    cpf: "",
    city: "",
  },
  anamnesis: {
    lastExamDate: "",
    lensesInUse: "",
    chiefComplaint: "",
    leisometria: "",
    ocularHistory: "",
    generalHistory: "",
  },
  visualAcuity: defaultVisualAcuitySection(),
  retinoscopy: {
    far: emptyPrescriptionTable(),
    near: emptyPrescriptionTable(),
    nearAdd: emptyNearAdd(),
    acuity: emptyRefractionAcuityPair(),
  },
  refraction: {
    far: emptyPrescriptionTable(),
    near: emptyPrescriptionTable(),
    nearAdd: emptyNearAdd(),
    acuity: emptyRefractionAcuityPair(),
  },
  finalRx: normalizeClinicalFinalRx(),
  dnpDp: normalizeClinicalDnpDp(),
  ophthalmicExam: defaultOphthalmicExamModule(),
  exam: {
    iopOd: "",
    iopOe: "",
    other: "",
  },
  conclusion: {
    diagnosis: "",
    conduct: "",
  },
  footer: {
    city: "",
    date: new Date().toISOString().slice(0, 10),
  },
});
