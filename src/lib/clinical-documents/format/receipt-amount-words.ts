const UNITS = [
  "zero",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];

const TENS = [
  "",
  "",
  "vinte",
  "trinta",
  "quarenta",
  "cinquenta",
  "sessenta",
  "setenta",
  "oitenta",
  "noventa",
];

const HUNDREDS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];

function joinParts(parts: string[]): string {
  const filtered = parts.filter(Boolean);
  if (filtered.length === 0) return "";
  if (filtered.length === 1) return filtered[0];
  if (filtered.length === 2) return `${filtered[0]} e ${filtered[1]}`;
  return `${filtered.slice(0, -1).join(", ")} e ${filtered.at(-1)}`;
}

function belowThousand(value: number): string {
  if (value === 0) return "";
  if (value === 100) return "cem";

  const parts: string[] = [];
  const hundred = Math.floor(value / 100);
  const rest = value % 100;

  if (hundred > 0) parts.push(HUNDREDS[hundred]);

  if (rest > 0) {
    if (rest < 20) {
      parts.push(UNITS[rest]);
    } else {
      const ten = Math.floor(rest / 10);
      const unit = rest % 10;
      parts.push(unit > 0 ? `${TENS[ten]} e ${UNITS[unit]}` : TENS[ten]);
    }
  }

  return joinParts(parts);
}

function integerToWords(value: number): string {
  if (value === 0) return "zero";

  const parts: string[] = [];
  const millions = Math.floor(value / 1_000_000);
  const thousands = Math.floor((value % 1_000_000) / 1000);
  const rest = value % 1000;

  if (millions > 0) {
    parts.push(
      millions === 1 ? "um milhão" : `${belowThousand(millions)} milhões`,
    );
  }

  if (thousands > 0) {
    parts.push(thousands === 1 ? "mil" : `${belowThousand(thousands)} mil`);
  }

  if (rest > 0) {
    parts.push(belowThousand(rest));
  }

  return joinParts(parts);
}

/** Converte valor monetário para extenso em português (reais e centavos). */
export function amountToWordsPtBr(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return "";
  if (amount === 0) return "zero reais";

  const reais = Math.floor(amount);
  const centavos = Math.round((amount - reais) * 100);

  const reaisText =
    reais === 1 ? "um real" : `${integerToWords(reais)} reais`;

  if (centavos === 0) return reaisText;

  const centavosText =
    centavos === 1
      ? "um centavo"
      : `${integerToWords(centavos)} centavos`;

  return `${reaisText} e ${centavosText}`;
}
