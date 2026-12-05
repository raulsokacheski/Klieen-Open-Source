"use client";

import { ExamFindingCellPicker } from "@/components/clinical-documents/ophthalmic-exam/ExamFindingCellPicker";
import { ExamModuleHeader } from "@/components/clinical-documents/ophthalmic-exam/form-primitives";
import {
  COVER_TEST_FINDING_OPTIONS,
  COVER_TEST_ROWS,
  type CoverTestKey,
  type CoverTestModule,
  type CoverTestScCc,
} from "@/lib/clinical-documents/types/ophthalmic-exam";

type CoverTestFieldsProps = {
  value: CoverTestModule;
  onChange: (value: CoverTestModule) => void;
  hideHeader?: boolean;
};

export function CoverTestFields({
  value,
  onChange,
  hideHeader = false,
}: CoverTestFieldsProps) {
  const patch = (
    distance: CoverTestKey,
    field: keyof CoverTestScCc,
    text: string,
  ) => {
    onChange({
      ...value,
      [distance]: { ...value[distance], [field]: text },
    });
  };

  return (
    <div
      className={
        hideHeader ? "bg-surface-container-lowest" : "overflow-hidden rounded-lg border border-outline-variant/40"
      }
    >
      {hideHeader ? null : <ExamModuleHeader title="Cover test" />}
      <div className="bg-surface-container-lowest p-2">
        <div className="grid grid-cols-[minmax(4.5rem,auto)_1fr_1fr] gap-2 border-b border-outline-variant/40 bg-surface-container-low px-1.5 py-2 text-center text-sm font-bold tracking-wide text-on-surface">
          <span />
          <span>SC</span>
          <span>CC</span>
        </div>
        {COVER_TEST_ROWS.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-[minmax(4.5rem,auto)_1fr_1fr] items-center gap-2 border-b border-outline-variant/25 px-1.5 py-1.5 last:border-b-0"
          >
            <span className="text-xs font-semibold text-on-surface sm:text-sm">
              {row.label}
            </span>
            {(["sc", "cc"] as const).map((field) => (
              <ExamFindingCellPicker
                key={field}
                value={value[row.key][field]}
                onChange={(t) => patch(row.key, field, t)}
                options={COVER_TEST_FINDING_OPTIONS}
                title={`Cover test ${row.label} ${field.toUpperCase()}`}
                widthPx={140}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
