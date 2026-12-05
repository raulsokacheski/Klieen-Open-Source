import { amountToWordsPtBr } from "@/lib/clinical-documents/format/receipt-amount-words";

/** Armazenamento interno: reais com ponto decimal e 2 casas (ex.: "150.00"). */
const INTERNAL_AMOUNT_RE = /^\d+\.\d{2}$/;

function isInternalStoredAmount(value: string): boolean {
  return INTERNAL_AMOUNT_RE.test(value.trim());
}

function parseCurrencyInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (isInternalStoredAmount(trimmed)) return trimmed;

  const allowed = trimmed.replace(/[^\d,.]/g, "");
  if (!allowed) return "";

  if (allowed.includes(",")) {
    const [intPart, decPart = ""] = allowed.split(",");
    const intDigits = intPart.replace(/\./g, "").replace(/\D/g, "");
    const decDigits = decPart.replace(/\D/g, "").slice(0, 2);
    if (!intDigits && !decDigits) return "";
    const num = Number.parseFloat(
      `${intDigits || "0"}.${decDigits.padEnd(2, "0")}`,
    );
    if (Number.isNaN(num) || num < 0) return "";
    return num.toFixed(2);
  }

  const dotParts = allowed.split(".");
  if (dotParts.length === 2 && dotParts[1].length <= 2) {
    const intDigits = dotParts[0].replace(/\D/g, "");
    const decDigits = dotParts[1].replace(/\D/g, "").slice(0, 2);
    if (!intDigits && !decDigits) return "";
    const num = Number.parseFloat(
      `${intDigits || "0"}.${decDigits.padEnd(2, "0")}`,
    );
    if (Number.isNaN(num) || num < 0) return "";
    return num.toFixed(2);
  }

  const digitsOnly = allowed.replace(/\./g, "").replace(/\D/g, "");
  if (!digitsOnly) return "";

  const num = Number.parseInt(digitsOnly, 10);
  if (Number.isNaN(num) || num < 0) return "";
  return num.toFixed(2);
}

/** Mantém rascunho parcial durante digitação (sem forçar ,00 a cada tecla). */
export function sanitizeCurrencyDraft(raw: string): string {
  let allowed = raw.replace(/[^\d,.]/g, "");
  const commaIdx = allowed.indexOf(",");
  if (commaIdx >= 0) {
    const intPart = allowed.slice(0, commaIdx).replace(/\./g, "");
    const decPart = allowed
      .slice(commaIdx + 1)
      .replace(/[^\d]/g, "")
      .slice(0, 2);
    allowed = decPart.length > 0 ? `${intPart},${decPart}` : `${intPart},`;
    if (allowed === ",") allowed = "";
  } else {
    allowed = allowed.replace(/\./g, "");
  }
  return allowed;
}

/** Converte rascunho para armazenamento interno (usar no blur). */
export function draftToStoredAmount(draft: string): string {
  return parseCurrencyInput(draft);
}

export function normalizeCurrency(raw: string): string {
  return parseCurrencyInput(raw);
}

export function formatCurrencyDisplay(stored: string): string {
  if (!stored.trim()) return "";

  const normalized = isInternalStoredAmount(stored)
    ? stored
    : parseCurrencyInput(stored);
  if (!normalized) return "";

  const num = Number.parseFloat(normalized);
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(num);
}

export function formatCurrencyFocusedDisplay(stored: string): string {
  if (!stored.trim()) return "";

  const normalized = isInternalStoredAmount(stored)
    ? stored
    : parseCurrencyInput(stored);
  if (!normalized) return stored.replace(/[^\d,.]/g, "");
  return normalized.replace(".", ",");
}

export function buildAmountInWords(stored: string): string {
  const normalized = isInternalStoredAmount(stored)
    ? stored
    : parseCurrencyInput(stored);
  if (!normalized) return "";
  return amountToWordsPtBr(Number.parseFloat(normalized));
}
