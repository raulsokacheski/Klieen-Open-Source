import { getClinicalPaginationSafetyPx } from "./measure-element";

export const PAPER_SIZE_MM = {
  a4: { width: 210, height: 297 },
  a5: { width: 148, height: 210 },
} as const;

/** Converte mm em px (96dpi — padrão CSS). */
export function mmToPx(mm: number): number {
  return mm * (96 / 25.4);
}

/** Altura útil da folha clínica em px (altura total − padding vertical). */
export function getClinicalPageContentHeightPx(paperSize: "a4" | "a5"): number {
  const pageHeightMm = PAPER_SIZE_MM[paperSize].height;
  const padYMm = paperSize === "a5" ? 4 : 5;
  const innerMm = pageHeightMm - padYMm * 2;
  return Math.ceil(mmToPx(innerMm) - getClinicalPaginationSafetyPx(paperSize));
}
