import {
  clinicalPreviewTableCellClass,
  clinicalPreviewTableCellDisplay,
  isClinicalPreviewTableCellEmpty,
} from "@/components/clinical-documents/clinical-record/ClinicalRecordPrintCell";
import {
  formatSnellenWithModifier,
  normalizeJaegerInput,
  normalizeLineModifier,
  splitSnellenAndModifier,
} from "@/lib/clinical-documents/format/visual-acuity-format";
import {
  normalizeVisualAcuityNotation,
  type RefractionAcuity,
  type RefractionAcuityPair,
} from "@/lib/clinical-documents/types/clinical-record";

type ClinicalRecordRefractionAcuityPrintProps = {
  acuity: RefractionAcuity;
  title?: string;
};

function formatAcuityCell(
  value: string,
  mod: string,
  notation: ReturnType<typeof normalizeVisualAcuityNotation>,
): string {
  const m = normalizeLineModifier(mod);
  if (notation === "jaeger") {
    const j = normalizeJaegerInput(value);
    if (!j) return "";
    return m ? `${j}${m}` : j;
  }
  if (m) return formatSnellenWithModifier(value, m);
  const split = splitSnellenAndModifier(value);
  return formatSnellenWithModifier(split.base, split.mod);
}

/** Acuidade compacta (1 coluna) na impressão da refração. */
export function ClinicalRecordRefractionAcuityPrint({
  acuity,
  title = "Acuidade",
}: ClinicalRecordRefractionAcuityPrintProps) {
  const notation = normalizeVisualAcuityNotation(acuity.notation);
  const colLabel = notation === "jaeger" ? "J" : "20/";
  const rows = [
    { label: "OD", value: acuity.od.value, mod: acuity.od.mod },
    { label: "OE", value: acuity.oe.value, mod: acuity.oe.mod },
    { label: "AO", value: acuity.ao.value, mod: acuity.ao.mod },
  ];

  return (
    <div className="min-w-0 flex-1">
      <p className="clinical-subtitle mb-0.5 text-center text-[8px] font-semibold uppercase">
        {title}
      </p>
      <table className="clinical-table w-full border-collapse border border-black text-[8px]">
        <thead>
          <tr>
            <th className="w-7 border border-black px-0.5 py-0" />
            <th className="border border-black px-0.5 py-0 text-center font-semibold leading-none">
              {colLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const raw = formatAcuityCell(row.value, row.mod, notation);
            const empty = isClinicalPreviewTableCellEmpty(raw);
            return (
              <tr key={row.label}>
                <td className="border border-black px-0.5 py-0 text-center font-semibold leading-none">
                  {row.label}
                </td>
                <td className={clinicalPreviewTableCellClass(empty)}>
                  {clinicalPreviewTableCellDisplay(raw)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Longe + perto, abaixo das tabelas de grau na impressão. */
export function ClinicalRecordRefractionAcuityPairPrint({
  acuity,
}: {
  acuity: RefractionAcuityPair;
}) {
  return (
    <div className="mt-1 border-t border-dashed border-black/50 pt-1">
      <p className="clinical-subtitle mb-0.5 text-center text-[7px] font-semibold uppercase tracking-wide text-black/70">
        Acuidade visual
      </p>
      <div className="grid grid-cols-2 gap-1">
        <ClinicalRecordRefractionAcuityPrint
          title="Longe"
          acuity={acuity.far}
        />
        <ClinicalRecordRefractionAcuityPrint
          title="Perto"
          acuity={acuity.near}
        />
      </div>
    </div>
  );
}

