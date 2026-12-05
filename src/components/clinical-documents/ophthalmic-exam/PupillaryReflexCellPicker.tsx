"use client";

import { ExamFindingCellPicker } from "@/components/clinical-documents/ophthalmic-exam/ExamFindingCellPicker";
import { PUPILLARY_REFLEX_WHEEL_OPTIONS } from "@/lib/clinical-documents/types/ophthalmic-exam";

type PupillaryReflexCellPickerProps = {
  value: string;
  onChange: (value: string) => void;
};

export function PupillaryReflexCellPicker({
  value,
  onChange,
}: PupillaryReflexCellPickerProps) {
  return (
    <ExamFindingCellPicker
      value={value}
      onChange={onChange}
      options={PUPILLARY_REFLEX_WHEEL_OPTIONS}
      title="Reflexo pupilar"
      widthPx={120}
    />
  );
}
