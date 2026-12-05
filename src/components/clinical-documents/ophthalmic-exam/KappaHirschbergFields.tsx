"use client";

import { EyeBadge, eyeRowTint } from "@/components/clinical-documents/eye-ui";
import { ExamFindingCellPicker } from "@/components/clinical-documents/ophthalmic-exam/ExamFindingCellPicker";
import {
  HIRSCHBERG_FINDING_OPTIONS,
  KAPPA_FINDING_OPTIONS,
  type KappaHirschbergTable,
} from "@/lib/clinical-documents/types/ophthalmic-exam";

type KappaHirschbergFieldsProps = {
  value: KappaHirschbergTable;
  onChange: (value: KappaHirschbergTable) => void;
};

export function KappaHirschbergFields({
  value,
  onChange,
}: KappaHirschbergFieldsProps) {
  const patch = (
    test: "kappa" | "hirschberg",
    eye: "od" | "oe",
    text: string,
  ) => {
    onChange({
      ...value,
      [test]: { ...value[test], [eye]: text },
    });
  };

  return (
    <div className="overflow-hidden rounded-lg border border-outline-variant/40 bg-surface-container-lowest">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-black text-white">
            <th className="w-14 border-r border-white/20 px-2 py-2" />
            <th className="border-r border-white/20 px-3 py-2 text-center text-sm font-bold italic">
              Kappa
            </th>
            <th className="px-3 py-2 text-center text-sm font-bold italic">
              Hirschberg
            </th>
          </tr>
        </thead>
        <tbody>
          {(["od", "oe"] as const).map((eye) => (
            <tr
              key={eye}
              className={`border-b border-outline-variant/25 last:border-b-0 ${eyeRowTint(eye)}`}
            >
              <td className="border-r border-outline-variant/40 px-2 py-1.5 text-center align-middle">
                <EyeBadge eye={eye} />
              </td>
              <td className="border-r border-outline-variant/40 px-1.5 py-1.5">
                <ExamFindingCellPicker
                  eye={eye}
                  value={value.kappa[eye]}
                  onChange={(t) => patch("kappa", eye, t)}
                  options={KAPPA_FINDING_OPTIONS}
                  title={`Kappa ${eye === "od" ? "O.D." : "O.E."}`}
                  widthPx={130}
                />
              </td>
              <td className="px-1.5 py-1.5">
                <ExamFindingCellPicker
                  eye={eye}
                  value={value.hirschberg[eye]}
                  onChange={(t) => patch("hirschberg", eye, t)}
                  options={HIRSCHBERG_FINDING_OPTIONS}
                  title={`Hirschberg ${eye === "od" ? "O.D." : "O.E."}`}
                  widthPx={130}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
