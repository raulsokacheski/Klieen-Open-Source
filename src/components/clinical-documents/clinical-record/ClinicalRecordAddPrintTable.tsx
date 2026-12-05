import {
  clinicalPreviewTableCellClass,
  clinicalPreviewTableCellDisplay,
  isClinicalPreviewTableCellEmpty,
} from "@/components/clinical-documents/clinical-record/ClinicalRecordPrintCell";
import { formatSphericalDisplay } from "@/lib/clinical-documents/format/prescription-format";
import { resolveNearAdd } from "@/lib/clinical-documents/format/prescription-near";
import type { NearAdd } from "@/lib/clinical-documents/types/prescription";

type ClinicalRecordAddPrintTableProps = {
  nearAdd: NearAdd;
  /** Rótulo do bloco (ex.: "Perto — ADD"). */
  title?: string;
};

/** Tabela compacta de ADD para impressão da ficha. */
export function ClinicalRecordAddPrintTable({
  nearAdd,
  title = "Perto — ADD",
}: ClinicalRecordAddPrintTableProps) {
  const add = resolveNearAdd({ nearAdd });
  const rows = add.separateEyes
    ? [
        { label: "OD", value: add.od },
        { label: "OE", value: add.oe },
      ]
    : [{ label: "AO", value: add.ao || add.od || add.oe }];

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
              ADD
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const raw = formatSphericalDisplay(row.value);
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
