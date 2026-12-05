/** Texto sempre em maiúsculas (ex.: registro CBOO). */
export function normalizeUppercase(raw: string): string {
  return raw.toUpperCase();
}

/** Máscara de telefone BR: (11) 99999-9999 ou (11) 3333-3333 */
export function formatPhoneMask(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";

  // Persistência pode incluir DDI 55; exibição usa só DDD + número local.
  if (digits.startsWith("55") && digits.length > 11) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);
  if (!digits) return "";

  if (digits.length <= 2) {
    return digits.length === 2 ? `(${digits}) ` : `(${digits}`;
  }

  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);

  if (digits.length <= 10) {
    return `(${ddd}) ${rest.slice(0, 4)}${rest.length > 4 ? `-${rest.slice(4)}` : ""}`;
  }

  return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
}

export const DIOPTER_STEP = 0.25;

/** Esférico (refração): −25,00 a +25,00. */
export const SPHERICAL_DIOPTER_MIN = -25;
export const SPHERICAL_DIOPTER_MAX = 25;

export const CYLINDRICAL_DIOPTER_MIN = -8;
/** Cilíndrico BR: zero ou negativo (sem valores positivos). */
export const CYLINDRICAL_DIOPTER_MAX = 0;

/** ADD (adição): +0,25 a +6,00 em passos de 0,25. */
export const ADD_DIOPTER_MIN = 0.25;
export const ADD_DIOPTER_MAX = 6;

export type DiopterInputMode = "spherical" | "cylindrical" | "add";

function clampSphericalDiopter(num: number): number {
  const stepped = roundToDiopterStep(num);
  return Math.min(
    SPHERICAL_DIOPTER_MAX,
    Math.max(SPHERICAL_DIOPTER_MIN, stepped),
  );
}

function clampCylindricalDiopter(num: number): number {
  const stepped = roundToDiopterStep(num > 0 ? -num : num);
  return Math.min(0, Math.max(CYLINDRICAL_DIOPTER_MIN, stepped));
}

function clampAddDiopter(num: number): number | null {
  const stepped = roundToDiopterStep(Math.abs(num));
  if (stepped < ADD_DIOPTER_MIN - 0.001) return null;
  return Math.min(ADD_DIOPTER_MAX, Math.max(ADD_DIOPTER_MIN, stepped));
}

function hasLetters(value: string): boolean {
  return /[a-zA-Z]/.test(value);
}

function isPartialNumeric(value: string): boolean {
  return value === "-" || value === "." || value === "+" || value === ",";
}

function isDiopterDraft(value: string): boolean {
  return (
    isPartialNumeric(value) ||
    value === "-." ||
    value === "+." ||
    value === "-," ||
    value === "+,"
  );
}

/** Texto curto em célula de grau (ex.: ?, NI) — objetiva/afinamento. */
export const CLINICAL_CELL_NOTE_MAX = 16;

/** Marca de medida incerta na objetiva/afinamento. */
export const CLINICAL_UNCERTAIN_MARK = "?";

export function splitUncertainMark(raw: string): {
  base: string;
  uncertain: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed.endsWith(CLINICAL_UNCERTAIN_MARK)) {
    return { base: trimmed, uncertain: false };
  }
  return {
    base: trimmed.replace(/\?+$/, "").trim(),
    uncertain: true,
  };
}

export function joinUncertainMark(base: string, uncertain: boolean): string {
  if (!base) return uncertain ? CLINICAL_UNCERTAIN_MARK : "";
  return uncertain ? `${base}${CLINICAL_UNCERTAIN_MARK}` : base;
}

export function hasUncertainMark(stored: string): boolean {
  return splitUncertainMark(stored).uncertain;
}

/** Liga ou tira o ? do valor atual (ex.: -1.00 ↔ -1.00?). */
export function toggleUncertainMark(stored: string): string {
  const { base, uncertain } = splitUncertainMark(stored);
  return joinUncertainMark(base, !uncertain);
}

/**
 * Inverte o sinal da dioptria (teclado decimal de tablet/iOS não tem −).
 * Vazio vira "-" (rascunho); "-" volta a vazio.
 */
export function toggleDiopterSign(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "-";

  const { base, uncertain } = splitUncertainMark(trimmed);
  if (!base) return trimmed;

  const normalizedBase = base.replace(",", ".");
  if (!looksLikeDiopterNumber(normalizedBase)) return trimmed;

  if (
    normalizedBase === "-" ||
    normalizedBase === "-." ||
    normalizedBase === "-,"
  ) {
    return joinUncertainMark("", uncertain);
  }

  if (normalizedBase.startsWith("-")) {
    return joinUncertainMark(normalizedBase.slice(1), uncertain);
  }

  return joinUncertainMark(
    `-${normalizedBase.replace(/^\+/, "")}`,
    uncertain,
  );
}

/** True se o valor é (ou está virando) uma dioptria numérica. */
export function looksLikeDiopterNumber(raw: string): boolean {
  const cleaned = raw.trim().replace(/^\+/, "").replace(",", ".");
  if (!cleaned) return false;
  if (isDiopterDraft(cleaned)) return true;
  return /^-?\d*\.?\d*$/.test(cleaned) && /\d/.test(cleaned);
}

function keepClinicalCellNote(raw: string): string {
  return normalizeUppercase(raw.trim()).slice(0, CLINICAL_CELL_NOTE_MAX);
}

function isPureAxisNumericDraft(raw: string): boolean {
  return raw === "" || /^[\dº°\s]*$/.test(raw);
}

function roundToDiopterStep(num: number): number {
  return Math.round(num / DIOPTER_STEP) * DIOPTER_STEP;
}

/** Armazenamento interno com ponto; exibição sempre com vírgula. */
export function formatDiopterComma(num: number): string {
  return roundToDiopterStep(num).toFixed(2).replace(".", ",");
}

function parseStoredDiopter(stored: string): number | null {
  const trimmed = stored.trim();
  if (!trimmed || hasLetters(trimmed)) return null;
  const num = Number.parseFloat(trimmed.replace(",", "."));
  return Number.isNaN(num) ? null : num;
}

/** Durante digitação: aceita vírgula ou ponto; apenas valores numéricos. */
export function sanitizeDiopterWhileTyping(
  raw: string,
  allowClinicalNotes = false,
): string {
  if (allowClinicalNotes) {
    const clipped = raw.replace(/^\s+/, "").slice(0, CLINICAL_CELL_NOTE_MAX);
    if (!clipped) return "";
    const { base, uncertain } = splitUncertainMark(clipped);
    if (!base && uncertain) return CLINICAL_UNCERTAIN_MARK;
    if (looksLikeDiopterNumber(base)) {
      const withoutPlus = base.replace(/^\+/, "").replace(",", ".");
      return joinUncertainMark(withoutPlus, uncertain);
    }
    if (looksLikeDiopterNumber(clipped)) {
      const withoutPlus = clipped.replace(/^\+/, "");
      return withoutPlus.replace(",", ".");
    }
    return clipped;
  }

  const trimmed = raw.trim();
  if (!trimmed) return "";

  const withoutPlus = trimmed.replace(/^\+/, "");
  const normalized = withoutPlus.replace(",", ".");
  if (isPartialNumeric(normalized)) return normalized;

  if (!/^-?\d*\.?\d*$/.test(normalized)) {
    return raw.slice(0, -1).replace(/^\+/, "").replace(",", ".");
  }

  return normalized;
}

/** Valor esférico: número em passos de 0,25. */
export function normalizeSpherical(
  raw: string,
  allowClinicalNotes = false,
): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  const keepUncertain = allowClinicalNotes && uncertain;

  if (keepUncertain && !base) return CLINICAL_UNCERTAIN_MARK;

  if (allowClinicalNotes && !looksLikeDiopterNumber(base)) {
    return keepClinicalCellNote(trimmed);
  }

  if (isPartialNumeric(base.replace(/^\+/, "").replace(",", "."))) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  if (hasLetters(base)) {
    return allowClinicalNotes ? keepClinicalCellNote(trimmed) : "";
  }

  const cleaned = base.replace(/^\+/, "").replace(",", ".");
  if (isPartialNumeric(cleaned)) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  const num = roundToDiopterStep(Number.parseFloat(cleaned));
  if (Number.isNaN(num)) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  return joinUncertainMark(
    clampSphericalDiopter(num).toFixed(2),
    keepUncertain,
  );
}

/** Cilíndrico: passos de 0,25; apenas valores negativos ou zero (optometria BR). */
export function normalizeCylindrical(
  raw: string,
  allowClinicalNotes = false,
): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  const keepUncertain = allowClinicalNotes && uncertain;

  if (keepUncertain && !base) return CLINICAL_UNCERTAIN_MARK;

  if (allowClinicalNotes && !looksLikeDiopterNumber(base)) {
    return keepClinicalCellNote(trimmed);
  }

  const cleaned = base.replace(/^\+/, "").replace(",", ".");
  if (isPartialNumeric(cleaned)) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  const parsed = Number.parseFloat(cleaned);
  if (Number.isNaN(parsed)) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  const clamped = clampCylindricalDiopter(parsed > 0 ? -parsed : parsed);
  return joinUncertainMark(clamped.toFixed(2), keepUncertain);
}

/** ADD: positivo, +0,25…+6,00 em passos de 0,25. */
export function normalizeAdd(
  raw: string,
  allowClinicalNotes = false,
): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  const keepUncertain = allowClinicalNotes && uncertain;

  if (keepUncertain && !base) return CLINICAL_UNCERTAIN_MARK;

  if (allowClinicalNotes && !looksLikeDiopterNumber(base)) {
    return keepClinicalCellNote(trimmed);
  }

  if (isPartialNumeric(base.replace(/^\+/, "").replace(",", "."))) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  if (hasLetters(base)) {
    return allowClinicalNotes ? keepClinicalCellNote(trimmed) : "";
  }

  const cleaned = base.replace(/^\+/, "").replace(",", ".");
  if (isPartialNumeric(cleaned)) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  const parsed = Number.parseFloat(cleaned);
  if (Number.isNaN(parsed)) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  const clamped = clampAddDiopter(parsed);
  if (clamped === null) return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  return joinUncertainMark(clamped.toFixed(2), keepUncertain);
}

/** Exibe esférico com "+" quando positivo; decimais com vírgula. */
export function formatSphericalDisplay(stored: string): string {
  const trimmed = stored.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  if (!base && uncertain) return CLINICAL_UNCERTAIN_MARK;
  if (!looksLikeDiopterNumber(base)) return trimmed;

  const num = parseStoredDiopter(base);
  if (num === null) return trimmed;

  const formatted = formatDiopterComma(num);
  const signed = num > 0 ? `+${formatted}` : formatted;
  return joinUncertainMark(signed, uncertain);
}

/** Exibe cilíndrico com vírgula e sinal negativo (ou zero). */
export function formatCylindricalDisplay(stored: string): string {
  const trimmed = stored.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  if (!base && uncertain) return CLINICAL_UNCERTAIN_MARK;
  if (!looksLikeDiopterNumber(base)) return trimmed;

  const num = parseStoredDiopter(base);
  if (num === null) return trimmed;

  if (num === 0) return joinUncertainMark("0,00", uncertain);
  const normalized = num > 0 ? -num : num;
  return joinUncertainMark(
    `-${formatDiopterComma(Math.abs(normalized))}`,
    uncertain,
  );
}

export function stepDiopterValue(
  stored: string,
  direction: 1 | -1,
  mode: DiopterInputMode,
): string {
  const { base, uncertain } = splitUncertainMark(stored);
  const parsed = parseStoredDiopter(base);

  if (mode === "add") {
    if (parsed === null) {
      const next =
        direction === 1 ? ADD_DIOPTER_MIN.toFixed(2) : "";
      return joinUncertainMark(next, uncertain);
    }
    const next = roundToDiopterStep(parsed + direction * DIOPTER_STEP);
    const clamped = clampAddDiopter(next);
    return joinUncertainMark(
      clamped === null ? "" : clamped.toFixed(2),
      uncertain,
    );
  }

  let num = parsed ?? 0;
  num = roundToDiopterStep(num + direction * DIOPTER_STEP);
  if (mode === "cylindrical") {
    num = clampCylindricalDiopter(num);
  } else {
    num = clampSphericalDiopter(num);
  }

  return joinUncertainMark(num.toFixed(2), uncertain);
}

/** Cilíndrico: 0,00 e valores negativos (−8 a 0). */
function cylindricalDiopterWheelOptions(): string[] {
  const negativeLowToHigh: string[] = [];
  for (
    let n = -DIOPTER_STEP;
    n >= CYLINDRICAL_DIOPTER_MIN - 0.001;
    n -= DIOPTER_STEP
  ) {
    negativeLowToHigh.push(roundToDiopterStep(n).toFixed(2));
  }
  return ["0.00", ...negativeLowToHigh];
}

/** Esférico: 0,00 no centro; ↑ positivo, ↓ negativo (−25 a +25). */
function sphericalDiopterWheelOptions(): string[] {
  const positiveHighToLow: string[] = [];
  for (
    let n = SPHERICAL_DIOPTER_MAX;
    n >= DIOPTER_STEP - 0.001;
    n -= DIOPTER_STEP
  ) {
    positiveHighToLow.push(roundToDiopterStep(n).toFixed(2));
  }
  const negativeLowToHigh: string[] = [];
  for (
    let n = -DIOPTER_STEP;
    n >= SPHERICAL_DIOPTER_MIN - 0.001;
    n -= DIOPTER_STEP
  ) {
    negativeLowToHigh.push(roundToDiopterStep(n).toFixed(2));
  }
  return [...positiveHighToLow, "0.00", ...negativeLowToHigh];
}

/** ADD: +6,00 → +0,25 (passos de 0,25). */
function addDiopterWheelOptions(): string[] {
  const highToLow: string[] = [];
  for (
    let n = ADD_DIOPTER_MAX;
    n >= ADD_DIOPTER_MIN - 0.001;
    n -= DIOPTER_STEP
  ) {
    highToLow.push(roundToDiopterStep(n).toFixed(2));
  }
  return highToLow;
}

function withUncertainMark(options: string[]): string[] {
  const zeroIdx = options.indexOf("0.00");
  if (zeroIdx >= 0) {
    return [
      ...options.slice(0, zeroIdx + 1),
      CLINICAL_UNCERTAIN_MARK,
      ...options.slice(zeroIdx + 1),
    ];
  }
  return [...options, CLINICAL_UNCERTAIN_MARK];
}

/** Opções da roleta (esférico −25…+25; cilíndrico 0…−8; ADD +0,25…+6). */
export function diopterWheelOptions(
  mode: DiopterInputMode,
  includeUncertain = false,
): string[] {
  const options =
    mode === "cylindrical"
      ? cylindricalDiopterWheelOptions()
      : mode === "add"
        ? addDiopterWheelOptions()
        : sphericalDiopterWheelOptions();
  return includeUncertain ? withUncertainMark(options) : options;
}

export function formatDiopterWheelLabel(option: string): string {
  if (!option) return "—";
  const num = parseStoredDiopter(option);
  if (num === null) return option;
  if (num === 0) return "0,00";
  const formatted = formatDiopterComma(Math.abs(num));
  return num > 0 ? `+${formatted}` : `-${formatted}`;
}

export function indexInDiopterWheelOptions(
  options: string[],
  stored: string,
  mode?: DiopterInputMode,
): number {
  const { base } = splitUncertainMark(stored);
  if (!base) {
    if (mode === "add") {
      const minIdx = options.indexOf(ADD_DIOPTER_MIN.toFixed(2));
      return minIdx >= 0 ? minIdx : Math.max(0, options.length - 1);
    }
    const zeroIdx = options.indexOf("0.00");
    return zeroIdx >= 0 ? zeroIdx : 0;
  }
  const exact = options.indexOf(base);
  if (exact >= 0) return exact;
  const normalized = roundToDiopterStep(
    Number.parseFloat(base.replace(",", ".")),
  );
  if (Number.isNaN(normalized)) return 0;
  const key =
    mode === "add"
      ? (clampAddDiopter(normalized)?.toFixed(2) ?? ADD_DIOPTER_MIN.toFixed(2))
      : normalized.toFixed(2);
  const idx = options.indexOf(key);
  return idx >= 0 ? idx : 0;
}

/** Valor para exibir no input enquanto focado (vírgula visual). */
export function formatDiopterFocusedDisplay(stored: string): string {
  const trimmed = stored.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  if (!base && uncertain) return CLINICAL_UNCERTAIN_MARK;
  if (!looksLikeDiopterNumber(base)) return trimmed;
  return joinUncertainMark(base.replace(".", ","), uncertain);
}

/** Eixo armazenado como inteiro 0–180 (string). */
export const AXIS_MIN = 0;
export const AXIS_MAX = 180;

export const AXIS_WHEEL_OPTIONS: string[] = Array.from(
  { length: AXIS_MAX - AXIS_MIN + 1 },
  (_, i) => String(AXIS_MIN + i),
);

export function normalizeAxis(
  raw: string,
  allowClinicalNotes = false,
): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  const keepUncertain = allowClinicalNotes && uncertain;

  if (keepUncertain && !base) return CLINICAL_UNCERTAIN_MARK;

  if (allowClinicalNotes && !isPureAxisNumericDraft(base)) {
    return keepClinicalCellNote(trimmed);
  }

  const digits = base.replace(/\D/g, "");
  if (!digits) return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";

  const value = Number.parseInt(digits, 10);
  if (Number.isNaN(value)) {
    return keepUncertain ? CLINICAL_UNCERTAIN_MARK : "";
  }

  return joinUncertainMark(
    String(Math.min(180, Math.max(0, value))),
    keepUncertain,
  );
}

/** Exibe eixo com símbolo de grau (ex.: "90º"). */
export function formatAxisDisplay(stored: string): string {
  const trimmed = stored.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  if (!base && uncertain) return CLINICAL_UNCERTAIN_MARK;
  if (!/^\d+$/.test(base)) return trimmed;
  return joinUncertainMark(`${base}º`, uncertain);
}

export function formatAxisWheelLabel(option: string): string {
  if (!option) return "—";
  if (option === CLINICAL_UNCERTAIN_MARK) return CLINICAL_UNCERTAIN_MARK;
  return `${option}º`;
}

export function formatAxisFocusedDisplay(
  stored: string,
  allowClinicalNotes = false,
): string {
  const trimmed = stored.trim();
  if (!trimmed) return "";
  const { base, uncertain } = splitUncertainMark(trimmed);
  if (!base && uncertain) return CLINICAL_UNCERTAIN_MARK;
  if (allowClinicalNotes && !isPureAxisNumericDraft(base)) return trimmed;
  const digits = base.replace(/\D/g, "").slice(0, 3);
  return joinUncertainMark(digits, uncertain);
}

export function sanitizeAxisWhileTyping(
  raw: string,
  allowClinicalNotes = false,
): string {
  if (allowClinicalNotes) {
    const { base, uncertain } = splitUncertainMark(raw);
    if (!base && uncertain) return CLINICAL_UNCERTAIN_MARK;
    if (isPureAxisNumericDraft(base)) {
      const digits = base.replace(/\D/g, "").slice(0, 3);
      return joinUncertainMark(digits, uncertain);
    }
    return normalizeUppercase(raw).slice(0, CLINICAL_CELL_NOTE_MAX);
  }
  return raw.replace(/\D/g, "").slice(0, 3);
}

export function axisWheelOptions(includeUncertain = false): string[] {
  if (!includeUncertain) return AXIS_WHEEL_OPTIONS;
  return [CLINICAL_UNCERTAIN_MARK, ...AXIS_WHEEL_OPTIONS];
}

export function indexInAxisWheelOptions(
  stored: string,
  options: readonly string[] = AXIS_WHEEL_OPTIONS,
): number {
  const { base } = splitUncertainMark(stored);
  const exact = options.indexOf(base);
  if (exact >= 0) return exact;
  const normalized = normalizeAxis(base);
  if (!normalized) {
    const zeroIdx = options.indexOf("0");
    return zeroIdx >= 0 ? zeroIdx : 0;
  }
  const idx = options.indexOf(normalized);
  return idx >= 0 ? idx : 0;
}

export function stepAxisValue(stored: string, direction: 1 | -1): string {
  const { base, uncertain } = splitUncertainMark(stored);
  const parsed = normalizeAxis(base);
  let num = parsed ? Number.parseInt(parsed, 10) : 0;
  num = Math.min(AXIS_MAX, Math.max(AXIS_MIN, num + direction));
  return joinUncertainMark(String(num), uncertain);
}

export function formatEyeCell(
  field: "spherical" | "cylindrical" | "axis" | "dnp",
  value: string,
): string {
  if (!value.trim()) return "";

  switch (field) {
    case "spherical":
      return formatSphericalDisplay(value);
    case "cylindrical":
      return formatCylindricalDisplay(value);
    case "axis":
      return formatAxisDisplay(value);
    default:
      return value;
  }
}
