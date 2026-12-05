/** Par O.D. / O.E. */
export type EyePair = {
  od: string;
  oe: string;
};

/** Regra ISNT preservada (I &gt; S &gt; N &gt; T). */
export type IsntRuleAnswer = "" | "sim" | "nao";

export type OphthalmoscopyEye = {
  bruckner: string;
  papila: string;
  escavacao: string;
  isntRule: IsntRuleAnswer;
  relacaoAv: string;
  macula: string;
  fixacao: string;
  aspectoFo: string;
  lente: string;
};

export type OphthalmoscopyTextField = Exclude<
  keyof OphthalmoscopyEye,
  "isntRule"
>;

export const OPHTHALMOSCOPY_ROWS: {
  key: OphthalmoscopyTextField;
  label: string;
}[] = [
  { key: "bruckner", label: "Bruckner" },
  { key: "papila", label: "Papila" },
  { key: "escavacao", label: "Escavação" },
  { key: "relacaoAv", label: "Relação A/V" },
  { key: "macula", label: "Mácula" },
  { key: "fixacao", label: "Fixação" },
  { key: "aspectoFo", label: "Aspecto FO" },
  { key: "lente", label: "Lente" },
];

export const BIOMICROSCOPY_ROWS: { key: BiomicroscopyKey; label: string }[] = [
  { key: "sobrancelha", label: "Sobrancelha" },
  { key: "palpebras", label: "Pálpebras" },
  { key: "cilios", label: "Cílios" },
  { key: "cornea", label: "Córnea" },
  { key: "conjuntiva", label: "Conjuntiva" },
  { key: "esclera", label: "Esclera" },
  { key: "cristalino", label: "Cristalino" },
  { key: "pupila", label: "Pupila" },
  { key: "butTrfl", label: "BUT (TRFL)" },
  { key: "schirmer", label: "Schirmer" },
  { key: "tonometria", label: "Tonometria" },
  { key: "amsler", label: "AMSLER" },
];

/** Campos estruturais da biomicroscopia (roleta). Medidas ficam em texto livre. */
export const BIOMICROSCOPY_PICKER_KEYS = [
  "sobrancelha",
  "palpebras",
  "cilios",
  "cornea",
  "conjuntiva",
  "esclera",
  "cristalino",
  "pupila",
  "amsler",
] as const satisfies readonly BiomicroscopyKey[];

export type BiomicroscopyPickerKey = (typeof BIOMICROSCOPY_PICKER_KEYS)[number];

/** Opções da roleta por campo (vazio + S/A + achados comuns; ainda permite digitar). */
export const BIOMICROSCOPY_FINDING_OPTIONS: Record<
  BiomicroscopyPickerKey,
  readonly string[]
> = {
  sobrancelha: ["", "S/A", "Madarose", "Dermatite"],
  palpebras: [
    "",
    "S/A",
    "Blefarite",
    "Edema",
    "Ptose",
    "Entrópio",
    "Ectrópio",
    "Calázio",
    "Hordéolo",
  ],
  cilios: ["", "S/A", "Triquíase", "Distiquíase", "Madarose"],
  cornea: [
    "",
    "S/A",
    "Transparente",
    "Pterígio",
    "Leucoma",
    "Úlcera",
    "Edema",
    "Neovascularização",
  ],
  conjuntiva: [
    "",
    "S/A",
    "Sem hiperemia",
    "Hiperemia +",
    "Hiperemia ++",
    "Secreção",
    "Pterígio",
    "Pinguecula",
  ],
  esclera: ["", "S/A", "Esclerite", "Episclerite", "Icterícia"],
  cristalino: [
    "",
    "S/A",
    "Transparente",
    "Opacidade +",
    "Opacidade ++",
    "Pseudofácico",
    "Afácico",
  ],
  pupila: ["", "S/A", "Isocóricas", "Anisocoria", "Midríase", "Miose"],
  amsler: ["", "S/A", "Negativo", "Positivo", "Metamorfopsia", "Escotoma"],
};

/** Opções da roleta — oftalmoscopia (texto; ISNT continua em Sim/Não). */
export const OPHTHALMOSCOPY_FINDING_OPTIONS: Record<
  OphthalmoscopyTextField,
  readonly string[]
> = {
  bruckner: ["", "S/A", "Simétrico", "Assimétrico", "Leucocoria"],
  papila: [
    "",
    "S/A",
    "Rósea, bordas nítidas",
    "Pálida",
    "Edema",
    "Bordas borradas",
  ],
  escavacao: [
    "",
    "S/A",
    "0,2",
    "0,3",
    "0,4",
    "0,5",
    "0,6",
    "0,7",
    "Fisiológica",
    "Aumentada",
  ],
  relacaoAv: ["", "S/A", "2/3", "1/2", "1/3", "Cruzamentos S/A"],
  macula: [
    "",
    "S/A",
    "Brilho foveal +",
    "Brilho foveal ausente",
    "Drusas",
    "Edema",
    "Hemorragia",
  ],
  fixacao: ["", "S/A", "Central", "Excêntrica", "Instável"],
  aspectoFo: [
    "",
    "S/A",
    "Sem hemorragias",
    "Hemorragias",
    "Exsudatos",
    "Neovasos",
  ],
  lente: ["", "S/A", "Transparente", "Opacidade +", "Pseudofácico"],
};

export type BiomicroscopyKey =
  | "sobrancelha"
  | "palpebras"
  | "cilios"
  | "cornea"
  | "conjuntiva"
  | "esclera"
  | "cristalino"
  | "pupila"
  | "butTrfl"
  | "schirmer"
  | "tonometria"
  | "amsler";

export type BiomicroscopyTable = Record<BiomicroscopyKey, EyePair>;

export type PupillaryReflexKey =
  | "fotomotor"
  | "consensual"
  | "acomodativo"
  | "swingingTest"
  | "diametro";

export type PupillaryReflexEye = Record<PupillaryReflexKey, string>;

export const PUPILLARY_REFLEX_COLUMNS: {
  key: PupillaryReflexKey;
  label: string;
  printLabel?: string;
}[] = [
  { key: "fotomotor", label: "Fotomotor" },
  { key: "consensual", label: "Consensual" },
  { key: "acomodativo", label: "Acomodativo" },
  { key: "swingingTest", label: "Swinging test", printLabel: "Swinging" },
  { key: "diametro", label: "Diâmetro" },
];

/** Valores de 1 a 15 (mm), armazenados como string numérica. */
export const PUPIL_DIAMETER_MM_VALUES = Array.from({ length: 15 }, (_, i) =>
  String(i + 1),
);

/** Roleta: vazio + 1–15 mm. */
export const PUPIL_DIAMETER_WHEEL_OPTIONS = ["", ...PUPIL_DIAMETER_MM_VALUES];

/** Opções comuns nos reflexos pupilares (roleta + digitação livre). */
export const PUPILLARY_REFLEX_WHEEL_OPTIONS = [
  "",
  "+",
  "-",
  "Normal",
  "Lento",
  "Ausente",
  "Reduzido",
  "HIPER",
] as const;

export function normalizePupilDiameterMm(raw: string | undefined): string {
  if (!raw?.trim()) return "";
  const cleaned = raw
    .trim()
    .replace(/\s*mm\s*/gi, "")
    .replace(",", ".");
  const n = Number.parseInt(cleaned, 10);
  if (Number.isFinite(n) && n >= 1 && n <= 15) return String(n);
  return "";
}

export function formatPupilDiameterMm(value: string | undefined): string {
  const n = normalizePupilDiameterMm(value);
  return n ? `${n} mm` : "";
}

export function formatPupilDiameterWheelLabel(option: string): string {
  if (!option) return "—";
  return `${option} mm`;
}

/** Gravidade no diagrama de versões (hiper/hipo). */
export type VersionSeverity = "" | "leve" | "moderado" | "severo";

export type VersionEye = "od" | "oe";

export type VersionMuscle = "rl" | "rs" | "oi" | "ri" | "os" | "rm";

export type VersionDiagramKey =
  | "odRl"
  | "odRs"
  | "odOi"
  | "odRi"
  | "odOs"
  | "odRm"
  | "oeRl"
  | "oeOi"
  | "oeRs"
  | "oeOs"
  | "oeRi"
  | "oeRm";

export type VersionsDiagram = Record<VersionDiagramKey, VersionSeverity>;

export const VERSION_MUSCLE_OPTIONS: { value: VersionMuscle; label: string }[] =
  [
    { value: "rl", label: "RL" },
    { value: "rs", label: "RS" },
    { value: "oi", label: "OI" },
    { value: "ri", label: "RI" },
    { value: "os", label: "OS" },
    { value: "rm", label: "RM" },
  ];

export const VERSION_EYE_OPTIONS: { value: VersionEye; label: string }[] = [
  { value: "od", label: "O.D." },
  { value: "oe", label: "O.E." },
];

export function versionDiagramKey(
  eye: VersionEye,
  muscle: VersionMuscle,
): VersionDiagramKey {
  const musclePart = muscle.charAt(0).toUpperCase() + muscle.slice(1);
  return `${eye}${musclePart}` as VersionDiagramKey;
}

export const VERSION_DIAGRAM_KEYS: VersionDiagramKey[] = [
  "odRl",
  "odRs",
  "odOi",
  "odRi",
  "odOs",
  "odRm",
  "oeRl",
  "oeOi",
  "oeRs",
  "oeOs",
  "oeRi",
  "oeRm",
];

/** Chaves antigas (diagrama único) → por olho. */
const VERSION_DIAGRAM_KEY_MIGRATION: Record<string, VersionDiagramKey> = {
  rlLeft: "odRl",
  rsCol1: "odRs",
  oiCol2: "odOi",
  riCol1: "odRi",
  osCol2: "odOs",
  oiCol3: "oeOi",
  osCol3: "oeOs",
  rsCol4: "oeRs",
  riCol4: "oeRi",
  rlRight: "oeRl",
};

export const VERSION_SEVERITY_OPTIONS: {
  value: Exclude<VersionSeverity, "">;
  label: string;
  short: string;
}[] = [
  { value: "leve", label: "+ leve", short: "+" },
  { value: "moderado", label: "++ moderado", short: "++" },
  { value: "severo", label: "+++ severo", short: "+++" },
];

export type VersionsModule = {
  diagram: VersionsDiagram;
  obs: string;
};

export function emptyVersionsDiagram(): VersionsDiagram {
  return VERSION_DIAGRAM_KEYS.reduce(
    (acc, key) => {
      acc[key] = "";
      return acc;
    },
    {} as VersionsDiagram,
  );
}

export function normalizeVersionSeverity(
  raw: string | undefined,
): VersionSeverity {
  if (!raw?.trim()) return "";
  const t = raw.trim().toLowerCase();
  if (t === "leve" || t === "+" || t === "+ leve" || t === "lve") return "leve";
  if (t === "moderado" || t === "++" || t.includes("moderado")) {
    return "moderado";
  }
  if (t === "severo" || t === "+++" || t.includes("severo")) return "severo";
  return "";
}

export function formatVersionSeverityLabel(
  value: VersionSeverity | string,
): string {
  const n = normalizeVersionSeverity(value);
  if (n === "leve") return "+ leve";
  if (n === "moderado") return "++ moderado";
  if (n === "severo") return "+++ severo";
  return "";
}

export function formatVersionSeverityShort(
  value: VersionSeverity | string,
): string {
  const n = normalizeVersionSeverity(value);
  if (n === "leve") return "+";
  if (n === "moderado") return "++";
  if (n === "severo") return "+++";
  return "";
}

export function normalizeVersionsModule(
  stored: Partial<VersionsModule> | null | undefined,
): VersionsModule {
  const base: VersionsModule = {
    diagram: emptyVersionsDiagram(),
    obs: "",
  };
  if (!stored) return base;
  if (typeof stored.obs === "string") base.obs = stored.obs;
  if (stored.diagram) {
    for (const [rawKey, rawValue] of Object.entries(stored.diagram)) {
      if (typeof rawValue !== "string") continue;
      const key = (
        VERSION_DIAGRAM_KEY_MIGRATION[rawKey] ?? rawKey
      ) as VersionDiagramKey;
      if (!VERSION_DIAGRAM_KEYS.includes(key)) continue;
      base.diagram[key] = normalizeVersionSeverity(rawValue);
    }
  }
  return base;
}

export type KappaHirschbergTable = {
  kappa: EyePair;
  hirschberg: EyePair;
};

export function emptyKappaHirschberg(): KappaHirschbergTable {
  return {
    kappa: { od: "", oe: "" },
    hirschberg: { od: "", oe: "" },
  };
}

export function normalizeKappaHirschberg(
  stored:
    | (Partial<KappaHirschbergTable> & Partial<EyePair>)
    | null
    | undefined,
): KappaHirschbergTable {
  const base = emptyKappaHirschberg();
  if (!stored) return base;

  if (stored.kappa) {
    base.kappa = {
      od: stored.kappa.od ?? "",
      oe: stored.kappa.oe ?? "",
    };
  }
  if (stored.hirschberg) {
    base.hirschberg = {
      od: stored.hirschberg.od ?? "",
      oe: stored.hirschberg.oe ?? "",
    };
  }

  /** Formato antigo: um valor por olho (kappa + hirschberg juntos). */
  if (typeof stored.od === "string" && stored.od && !base.kappa.od) {
    base.kappa.od = stored.od;
  }
  if (typeof stored.oe === "string" && stored.oe && !base.kappa.oe) {
    base.kappa.oe = stored.oe;
  }

  return base;
}

/** Resultado + método (Estereopsia, AC/A). */
export type ResultMethodTest = {
  resultado: string;
  metodo: string;
};

export type IshiharaTest = {
  resultado: string;
};

export const emptyResultMethodTest = (): ResultMethodTest => ({
  resultado: "",
  metodo: "",
});

export const emptyIshiharaTest = (): IshiharaTest => ({
  resultado: "",
});

export function normalizeResultMethodTest(
  stored: Partial<ResultMethodTest> | null | undefined,
): ResultMethodTest {
  const base = emptyResultMethodTest();
  if (!stored) return base;
  if (typeof stored.resultado === "string") base.resultado = stored.resultado;
  if (typeof stored.metodo === "string") base.metodo = stored.metodo;
  return base;
}

export function normalizeIshiharaTest(
  stored: Partial<IshiharaTest> | null | undefined,
): IshiharaTest {
  const base = emptyIshiharaTest();
  if (!stored) return base;
  if (typeof stored.resultado === "string") base.resultado = stored.resultado;
  return base;
}

export type CoverTestScCc = { sc: string; cc: string };

export type CoverTestKey = "longe" | "near40cm" | "near20cm";

export type CoverTestModule = Record<CoverTestKey, CoverTestScCc>;

export const COVER_TEST_ROWS: { key: CoverTestKey; label: string }[] = [
  { key: "longe", label: "Longe" },
  { key: "near40cm", label: "40 cm" },
  { key: "near20cm", label: "20 cm" },
];

/** Cover test SC/CC — ortoforia e desvios comuns (+ digitação). */
export const COVER_TEST_FINDING_OPTIONS = [
  "",
  "S/A",
  "Ortodoria",
  "XP",
  "EP",
  "XT",
  "ET",
  "X(T)",
  "E(T)",
  "HT",
  "HoT",
  "Ortho",
] as const;

/** Ceratometria (miras). */
export const KERATOMETRY_FINDING_OPTIONS = [
  "",
  "S/A",
  "Regulares",
  "Irregulares",
  "Miopização",
  "Astigmatismo irregular",
] as const;

/** Ishihara — resultado. */
export const ISHIHARA_RESULT_OPTIONS = [
  "",
  "S/A",
  "Normal",
  "12/12",
  "Discromatopsia",
  "Deuteranopia",
  "Protanopia",
  "Tritanopia",
] as const;

/** Estereopsia / AC/A — resultado. */
export const STEREOPSIS_RESULT_OPTIONS = [
  "",
  "S/A",
  "Normal",
  "40\"",
  "60\"",
  "100\"",
  "200\"",
  "400\"",
  "Ausente",
  "Reduzido",
] as const;

export const STEREOPSIS_METHOD_OPTIONS = [
  "",
  "Titmus",
  "Randot",
  "TNO",
  "Lang",
  "Frisby",
] as const;

export const ACA_RESULT_OPTIONS = [
  "",
  "S/A",
  "Normal",
  "Alto",
  "Baixo",
  "3/1",
  "4/1",
  "5/1",
  "6/1",
  "7/1",
] as const;

export const ACA_METHOD_OPTIONS = [
  "",
  "Gradiente",
  "Heteroforia",
  "Cálculo",
] as const;

/** PCC (habitual). */
export const PCC_OR_OPTIONS = [
  "",
  "S/A",
  "Normal",
  "Reduzido",
  "Ausente",
  "Aumentado",
] as const;

export const PCC_LUZ_OPTIONS = [
  "",
  "S/A",
  "Normal",
  "Reduzido",
  "Ausente",
  "Fotofobia",
] as const;

export const PCC_FILTRO_OPTIONS = [
  "",
  "S/A",
  "Negativo",
  "Positivo",
  "Normal",
] as const;

/** Kappa / Hirschberg. */
export const KAPPA_FINDING_OPTIONS = [
  "",
  "S/A",
  "Positivo",
  "Negativo",
  "Zero",
  "+",
  "-",
] as const;

export const HIRSCHBERG_FINDING_OPTIONS = [
  "",
  "S/A",
  "Centrado",
  "Nasal",
  "Temporal",
  "Superior",
  "Inferior",
  "1 mm",
  "2 mm",
  "3 mm",
] as const;

/** Duções (por olho). */
export const DUCTION_FINDING_OPTIONS = [
  "",
  "S/A",
  "Completas",
  "Limitadas",
  "Restritas",
  "Dor",
  "Diplopia",
] as const;

const emptyCoverTestScCc = (): CoverTestScCc => ({ sc: "", cc: "" });

export const emptyCoverTest = (): CoverTestModule => ({
  longe: emptyCoverTestScCc(),
  near40cm: emptyCoverTestScCc(),
  near20cm: emptyCoverTestScCc(),
});

const defaultNormalCoverTestScCc = (): CoverTestScCc => ({
  sc: "Ortodoria",
  cc: "Ortodoria",
});

export const defaultNormalCoverTest = (): CoverTestModule => ({
  longe: defaultNormalCoverTestScCc(),
  near40cm: defaultNormalCoverTestScCc(),
  near20cm: defaultNormalCoverTestScCc(),
});

export const defaultNormalStereopsis = (): ResultMethodTest => ({
  resultado: "Normal",
  metodo: "Titmus",
});

export const defaultNormalAca = (): ResultMethodTest => ({
  resultado: "Normal",
  metodo: "Gradiente",
});

export const defaultNormalIshihara = (): IshiharaTest => ({
  resultado: "Normal",
});

export const defaultNormalKeratometry = (): EyePair => ({
  od: "S/A",
  oe: "S/A",
});

export const defaultNormalPccHabitual = (): {
  or: string;
  luz: string;
  filtro: string;
} => ({
  or: "S/A",
  luz: "S/A",
  filtro: "S/A",
});

export const defaultNormalDuctions = (): {
  od: string;
  oe: string;
  obs: string;
} => ({
  od: "S/A",
  oe: "S/A",
  obs: "",
});

export const defaultNormalKappaHirschberg = (): KappaHirschbergTable => ({
  kappa: { od: "S/A", oe: "S/A" },
  hirschberg: { od: "S/A", oe: "S/A" },
});

export function normalizeCoverTest(
  stored:
    | (Partial<CoverTestModule> & {
        longe?: string | CoverTestScCc;
        near40cm?: string | CoverTestScCc;
        near20cm?: string | CoverTestScCc;
      })
    | null
    | undefined,
): CoverTestModule {
  const base = emptyCoverTest();
  if (!stored) return base;

  for (const row of COVER_TEST_ROWS) {
    const v = stored[row.key];
    if (typeof v === "string") {
      base[row.key].sc = v;
    } else if (v && typeof v === "object") {
      base[row.key] = {
        sc: v.sc ?? "",
        cc: v.cc ?? "",
      };
    }
  }
  return base;
}

/** Subconjuntos do exame oftalmológico (ativáveis na ficha). */
export const OPHTHALMIC_EXAM_SECTION_IDS = [
  "ophthalmoscopy",
  "biomicroscopy",
  "pupillaryReflexes",
  "ductions",
  "kappaHirschberg",
  "versions",
  "stereopsis",
  "aca",
  "ishihara",
  "coverTest",
  "keratometry",
  "pccHabitual",
] as const;

export type OphthalmicExamSectionId =
  (typeof OPHTHALMIC_EXAM_SECTION_IDS)[number];

export type OphthalmicExamSections = Record<OphthalmicExamSectionId, boolean>;

export function defaultOphthalmicExamSections(): OphthalmicExamSections {
  return OPHTHALMIC_EXAM_SECTION_IDS.reduce(
    (acc, id) => {
      acc[id] = true;
      return acc;
    },
    {} as OphthalmicExamSections,
  );
}

export function normalizeOphthalmicExamSections(
  stored?: Partial<OphthalmicExamSections> | null,
): OphthalmicExamSections {
  const defaults = defaultOphthalmicExamSections();
  if (!stored) return defaults;
  for (const id of OPHTHALMIC_EXAM_SECTION_IDS) {
    if (typeof stored[id] === "boolean") {
      defaults[id] = stored[id];
    }
  }
  return defaults;
}

export function isOphthalmicSectionEnabled(
  sections: OphthalmicExamSections | undefined,
  id: OphthalmicExamSectionId,
): boolean {
  return sections?.[id] !== false;
}

/** Exame oftalmológico estruturado (formulário + página 2 da ficha). */
export type OphthalmicExamModule = {
  sections: OphthalmicExamSections;
  ophthalmoscopy: { od: OphthalmoscopyEye; oe: OphthalmoscopyEye };
  biomicroscopy: BiomicroscopyTable;
  pupillaryReflexes: { od: PupillaryReflexEye; oe: PupillaryReflexEye };
  ductions: { od: string; oe: string; obs: string };
  kappaHirschberg: KappaHirschbergTable;
  versions: VersionsModule;
  stereopsis: ResultMethodTest;
  aca: ResultMethodTest;
  ishihara: IshiharaTest;
  coverTest: CoverTestModule;
  keratometry: EyePair;
  pccHabitual: { or: string; luz: string; filtro: string };
};

/** Achado normal padrão em biomicroscopia/oftalmoscopia — Sem Alterações. */
export const NORMAL_EXAM_FINDING = "S/A";

const eyePairBlank = (): EyePair => ({ od: "", oe: "" });

const eyePairNormal = (): EyePair => ({
  od: NORMAL_EXAM_FINDING,
  oe: NORMAL_EXAM_FINDING,
});

const emptyOphthalmoscopyEye = (): OphthalmoscopyEye => ({
  bruckner: "",
  papila: "",
  escavacao: "",
  isntRule: "",
  relacaoAv: "",
  macula: "",
  fixacao: "",
  aspectoFo: "",
  lente: "",
});

/** Oftalmoscopia com achados normais pré-selecionados. */
const defaultNormalOphthalmoscopyEye = (): OphthalmoscopyEye => ({
  bruckner: NORMAL_EXAM_FINDING,
  papila: NORMAL_EXAM_FINDING,
  escavacao: NORMAL_EXAM_FINDING,
  isntRule: "sim",
  relacaoAv: NORMAL_EXAM_FINDING,
  macula: NORMAL_EXAM_FINDING,
  fixacao: NORMAL_EXAM_FINDING,
  aspectoFo: NORMAL_EXAM_FINDING,
  lente: NORMAL_EXAM_FINDING,
});

const emptyBiomicroscopy = (): BiomicroscopyTable => ({
  sobrancelha: eyePairBlank(),
  palpebras: eyePairBlank(),
  cilios: eyePairBlank(),
  cornea: eyePairBlank(),
  conjuntiva: eyePairBlank(),
  esclera: eyePairBlank(),
  cristalino: eyePairBlank(),
  pupila: eyePairBlank(),
  butTrfl: eyePairBlank(),
  schirmer: eyePairBlank(),
  tonometria: eyePairBlank(),
  amsler: eyePairBlank(),
});

/**
 * Biomicroscopia com S/A nos achados estruturais.
 * BUT / Schirmer / Tonometria ficam vazios (são quantitativos).
 */
const defaultNormalBiomicroscopy = (): BiomicroscopyTable => ({
  sobrancelha: eyePairNormal(),
  palpebras: eyePairNormal(),
  cilios: eyePairNormal(),
  cornea: eyePairNormal(),
  conjuntiva: eyePairNormal(),
  esclera: eyePairNormal(),
  cristalino: eyePairNormal(),
  pupila: eyePairNormal(),
  butTrfl: eyePairBlank(),
  schirmer: eyePairBlank(),
  tonometria: eyePairBlank(),
  amsler: eyePairNormal(),
});

const emptyPupillaryReflex = (): PupillaryReflexEye => ({
  fotomotor: "",
  consensual: "",
  acomodativo: "",
  swingingTest: "",
  diametro: "",
});

/** Reflexos: “+” = presente (padrão clínico comum). */
const defaultNormalPupillaryReflex = (): PupillaryReflexEye => ({
  fotomotor: "+",
  consensual: "+",
  acomodativo: "+",
  swingingTest: "+",
  diametro: "",
});

/** Módulo vazio (merge de payloads salvos — não injeta S/A em fichas antigas). */
export const emptyOphthalmicExamModule = (): OphthalmicExamModule => ({
  sections: defaultOphthalmicExamSections(),
  ophthalmoscopy: { od: emptyOphthalmoscopyEye(), oe: emptyOphthalmoscopyEye() },
  biomicroscopy: emptyBiomicroscopy(),
  pupillaryReflexes: { od: emptyPupillaryReflex(), oe: emptyPupillaryReflex() },
  ductions: { od: "", oe: "", obs: "" },
  kappaHirschberg: emptyKappaHirschberg(),
  versions: { diagram: emptyVersionsDiagram(), obs: "" },
  stereopsis: emptyResultMethodTest(),
  aca: emptyResultMethodTest(),
  ishihara: emptyIshiharaTest(),
  coverTest: emptyCoverTest(),
  keratometry: { od: "", oe: "" },
  pccHabitual: { or: "", luz: "", filtro: "" },
});

/** Template de ficha nova: campos em branco (S/A e demais opções na roleta). */
export const defaultOphthalmicExamModule = (): OphthalmicExamModule =>
  emptyOphthalmicExamModule();

/** Limpa o submódulo (volta aos campos vazios). */
export function clearOphthalmicExamSection(
  module: OphthalmicExamModule,
  id: OphthalmicExamSectionId,
): OphthalmicExamModule {
  const blank = emptyOphthalmicExamModule();
  return { ...module, [id]: blank[id] };
}

/** Ficha antiga com 4 campos de texto livre. */
export type LegacyOphthalmicTextFields = {
  biomicroscopy?: string;
  directOphthalmoscopy?: string;
  pupillaryAssessment?: string;
  oculomotorAssessment?: string;
  fundoscopy?: string;
  motility?: string;
};

export function normalizeIsntRule(raw: string | undefined): IsntRuleAnswer {
  const t = (raw ?? "").trim().toLowerCase();
  if (!t) return "";
  if (t === "sim" || t === "s" || t.includes("preserv") || t === "yes") {
    return "sim";
  }
  if (
    t === "nao" ||
    t === "não" ||
    t === "n" ||
    t === "no" ||
    t.includes("viol") ||
    t.includes("alter")
  ) {
    return "nao";
  }
  return "";
}

export function formatIsntRuleLabel(value: IsntRuleAnswer | string): string {
  const n = normalizeIsntRule(value);
  if (n === "sim") return "Sim";
  if (n === "nao") return "Não";
  return "";
}

function normalizeStoredOphthalmoscopyEye(
  raw?: Partial<OphthalmoscopyEye> & {
    sketchNotes?: string;
    isntI?: string;
    isntS?: string;
    isntN?: string;
    isntT?: string;
  } | null,
): OphthalmoscopyEye {
  const eye = emptyOphthalmoscopyEye();
  if (!raw) return eye;
  for (const row of OPHTHALMOSCOPY_ROWS) {
    const v = raw[row.key];
    if (typeof v === "string") {
      eye[row.key] = v;
    }
  }
  eye.isntRule = normalizeIsntRule(
    typeof raw.isntRule === "string" ? raw.isntRule : "",
  );
  if (!eye.aspectoFo && raw.sketchNotes?.trim()) {
    eye.aspectoFo = raw.sketchNotes.trim();
  }
  return eye;
}

export function normalizeOphthalmicExamModule(
  stored: Partial<OphthalmicExamModule> | null | undefined,
): OphthalmicExamModule {
  if (!stored) return defaultOphthalmicExamModule();

  const base = emptyOphthalmicExamModule();
  base.sections = normalizeOphthalmicExamSections(stored.sections);

  if (stored.ophthalmoscopy) {
    base.ophthalmoscopy = {
      od: normalizeStoredOphthalmoscopyEye(
        stored.ophthalmoscopy.od as OphthalmoscopyEye & {
          sketchNotes?: string;
        },
      ),
      oe: normalizeStoredOphthalmoscopyEye(
        stored.ophthalmoscopy.oe as OphthalmoscopyEye & {
          sketchNotes?: string;
        },
      ),
    };
  }

  if (stored.biomicroscopy) {
    const legacyBio = stored.biomicroscopy as Partial<BiomicroscopyTable> & {
      filmeLacrimal?: EyePair;
    };
    for (const row of BIOMICROSCOPY_ROWS) {
      const pair = legacyBio[row.key];
      if (pair) base.biomicroscopy[row.key] = { od: pair.od ?? "", oe: pair.oe ?? "" };
    }
    if (legacyBio.filmeLacrimal && !legacyBio.butTrfl) {
      base.biomicroscopy.butTrfl = {
        od: legacyBio.filmeLacrimal.od ?? "",
        oe: legacyBio.filmeLacrimal.oe ?? "",
      };
    }
  }

  if (stored.pupillaryReflexes) {
    const mergePupillaryEye = (
      side: "od" | "oe",
      eye: Partial<PupillaryReflexEye> | undefined,
    ): PupillaryReflexEye => ({
      ...base.pupillaryReflexes[side],
      ...eye,
      diametro: normalizePupilDiameterMm(eye?.diametro),
    });
    base.pupillaryReflexes = {
      od: mergePupillaryEye("od", stored.pupillaryReflexes.od),
      oe: mergePupillaryEye("oe", stored.pupillaryReflexes.oe),
    };
  }

  if (stored.ductions) base.ductions = { ...base.ductions, ...stored.ductions };
  if (stored.kappaHirschberg) {
    base.kappaHirschberg = normalizeKappaHirschberg(stored.kappaHirschberg);
  }
  if (stored.versions) base.versions = normalizeVersionsModule(stored.versions);
  if (stored.stereopsis) {
    base.stereopsis = normalizeResultMethodTest(stored.stereopsis);
  }
  if (stored.aca) base.aca = normalizeResultMethodTest(stored.aca);
  if (stored.ishihara) base.ishihara = normalizeIshiharaTest(stored.ishihara);
  if (stored.coverTest) base.coverTest = normalizeCoverTest(stored.coverTest);
  if (stored.keratometry) base.keratometry = { ...base.keratometry, ...stored.keratometry };
  if (stored.pccHabitual) base.pccHabitual = { ...base.pccHabitual, ...stored.pccHabitual };

  return base;
}

export function ophthalmicExamFromLegacy(
  legacy?: LegacyOphthalmicTextFields | OphthalmicExamModule | null,
): OphthalmicExamModule {
  if (!legacy) return defaultOphthalmicExamModule();
  if ("ophthalmoscopy" in legacy && legacy.ophthalmoscopy) {
    return normalizeOphthalmicExamModule(legacy as OphthalmicExamModule);
  }

  const base = defaultOphthalmicExamModule();
  const text = legacy as LegacyOphthalmicTextFields;
  if (text.biomicroscopy?.trim()) {
    base.biomicroscopy.cornea.od = text.biomicroscopy.trim();
  }
  const fo = text.directOphthalmoscopy?.trim() || text.fundoscopy?.trim();
  if (fo) base.ophthalmoscopy.od.aspectoFo = fo;
  if (text.pupillaryAssessment?.trim()) {
    base.pupillaryReflexes.od.fotomotor = text.pupillaryAssessment.trim();
  }
  const motility = text.oculomotorAssessment?.trim() || text.motility?.trim();
  if (motility) base.versions.obs = motility;
  return base;
}

export function ophthalmicExamHasContent(exam: OphthalmicExamModule): boolean {
  const json = JSON.stringify(exam);
  return json.replace(/""/g, "").length > 80;
}
