import {
  JAEGER_OPTIONS,
  SNELLEN_20_DENOMINATORS,
} from "@/lib/clinical-documents/types/clinical-record";

export function formatSnellen20(denominator: number): string {
  return `20/${denominator}`;
}

export const SNELLEN_20_OPTIONS = SNELLEN_20_DENOMINATORS.map((d) =>
  formatSnellen20(d),
);

export const JAEGER_WHEEL_OPTIONS = [...JAEGER_OPTIONS];

/** Opções da roleta Snellen; PH inclui vazio no topo. */
export function snellenWheelOptions(allowEmpty: boolean): string[] {
  return allowEmpty ? ["", ...SNELLEN_20_OPTIONS] : SNELLEN_20_OPTIONS;
}

export function parseSnellenDenominator(stored: string): number | null {
  const m = stored.trim().match(/^20\s*\/\s*(\d+)$/i);
  if (!m) return null;
  const n = Number.parseInt(m[1]!, 10);
  return Number.isFinite(n) ? n : null;
}

/** Aceita 20/200, 200 ou texto livre (mantém como digitado). */
export function normalizeSnellenInput(raw: string): string {
  const t = raw.trim();
  if (!t || t === "—" || t === "-") return "";

  const full = t.match(/^20\s*\/\s*(\d+)$/i);
  if (full) {
    const d = Number.parseInt(full[1]!, 10);
    if (Number.isFinite(d) && d > 0) return formatSnellen20(d);
  }

  if (/^\d+$/.test(t)) {
    const d = Number.parseInt(t, 10);
    if (d > 0) return formatSnellen20(d);
  }

  return t;
}

export function snellenOptionLabel(option: string): string {
  if (option === "") return "—";
  return option;
}

/** Sufixo de linha Snellen: −5 … +5 (vazio = não informado). */
export const LINE_MODIFIER_OPTIONS = [
  "",
  "-5",
  "-4",
  "-3",
  "-2",
  "-1",
  "0",
  "+1",
  "+2",
  "+3",
  "+4",
  "+5",
] as const;

export function lineModifierOptionLabel(option: string): string {
  if (option === "") return "—";
  return option;
}

export function normalizeLineModifier(raw: string): string {
  const t = raw.trim();
  if (!t || t === "—" || t === "-") return "";

  if (t === "0" || t === "+0" || t === "-0") return "0";

  const signed = t.match(/^([+-])(\d+)$/);
  if (signed) {
    const n = Number.parseInt(signed[2]!, 10);
    if (!Number.isFinite(n) || n < 0 || n > 5) return "";
    if (n === 0) return "0";
    return `${signed[1]}${n}`;
  }

  if (/^\d+$/.test(t)) {
    const n = Number.parseInt(t, 10);
    if (n >= -1 && n <= 5) {
      if (n === 0) return "0";
      return n > 0 ? `+${n}` : String(n);
    }
  }

  return "";
}

/** Ex.: 20/20 + +2 → 20/20+2 */
export function formatSnellenWithModifier(base: string, mod: string): string {
  const b = normalizeSnellenInput(base);
  if (!b) return "";
  const m = normalizeLineModifier(mod);
  if (!m) return b;
  return `${b}${m}`;
}

/** Separa 20/20+2 em base e modificador. */
export function splitSnellenAndModifier(raw: string): {
  base: string;
  mod: string;
} {
  const t = raw.trim();
  if (!t) return { base: "", mod: "" };

  const suffix = t.match(/^(.+?)([+-]\d+)$/);
  if (suffix) {
    return {
      base: normalizeSnellenInput(suffix[1]!),
      mod: normalizeLineModifier(suffix[2]!),
    };
  }

  return { base: normalizeSnellenInput(t), mod: "" };
}

export function normalizeJaegerInput(raw: string): string {
  const t = raw.trim().toUpperCase();
  if (!t || t === "—" || t === "-") return "";

  if (/^J[1-5]$/.test(t)) return t;
  if (/^[1-5]$/.test(t)) return `J${t}`;

  return t;
}

/** Próxima opção da roleta (−1 = sobe, +1 = desce na lista). */
export function stepWheelOption(
  options: readonly string[],
  currentValue: string,
  delta: -1 | 1,
): string {
  if (options.length === 0) return currentValue;
  let idx = options.indexOf(currentValue);
  if (idx < 0) idx = 0;
  const nextIdx = Math.max(0, Math.min(options.length - 1, idx + delta));
  return options[nextIdx] ?? currentValue;
}

export function indexInWheelOptions(options: string[], value: string): number {
  const isJaegerWheel = options.length > 0 && /^J\d/.test(options[0] ?? "");

  const normalized = isJaegerWheel
    ? normalizeJaegerInput(value)
    : normalizeSnellenInput(value);

  const exact = options.indexOf(normalized);
  if (exact >= 0) return exact;

  if (!normalized) {
    if (options.includes("")) return options.indexOf("");
    const idx20 = options.indexOf("20/20");
    if (idx20 >= 0) return idx20;
    return 0;
  }

  if (!isJaegerWheel) {
    const d = parseSnellenDenominator(normalized);
    if (d !== null) {
      const formatted = formatSnellen20(d);
      const byFormat = options.indexOf(formatted);
      if (byFormat >= 0) return byFormat;
    }
  }

  return 0;
}
