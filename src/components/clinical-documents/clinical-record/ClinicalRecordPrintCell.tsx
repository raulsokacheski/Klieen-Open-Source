type ClinicalRecordPrintCellProps = {
  text: string;
  lines?: 1 | 2 | 3 | 4 | 6;
};

function minHeightClass(lines: 1 | 2 | 3 | 4 | 6, empty: boolean): string {
  if (empty) return "min-h-[0.75rem]";
  if (lines === 6) return "min-h-[4.8rem]";
  if (lines === 4) return "min-h-[3.2rem]";
  if (lines === 3) return "min-h-[2.4rem]";
  if (lines === 2) return "min-h-[1.6rem]";
  return "min-h-[1rem]";
}

/** Célula de texto na pré-visualização — vazio com traço tracejado (só tela). */
export function ClinicalRecordPrintCell({
  text,
  lines = 1,
}: ClinicalRecordPrintCellProps) {
  const empty = !text.trim();

  return (
    <div
      className={`clinical-cell clinical-text max-w-full overflow-hidden break-words border px-1 py-0.5 text-[9px] leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${minHeightClass(lines, empty)} ${
        empty
          ? "clinical-cell--empty border-dashed border-slate-300/80 bg-transparent text-slate-400"
          : "border-black/80"
      }`}
    >
      {empty ? "—" : text}
    </div>
  );
}

export function isClinicalPreviewTableCellEmpty(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || trimmed === "\u00a0";
}

export function clinicalPreviewTableCellClass(empty: boolean): string {
  return `h-[14px] border px-0.5 py-0 text-center tabular-nums leading-none ${
    empty
      ? "clinical-table-cell--empty border-dashed border-slate-300/80 text-slate-400"
      : "border-black"
  }`;
}

export function clinicalPreviewTableCellDisplay(value: string): string {
  return isClinicalPreviewTableCellEmpty(value) ? "—" : value.trim();
}
