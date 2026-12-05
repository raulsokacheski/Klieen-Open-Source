"use client";

import {
  VISUAL_ACUITY_NOTATION_OPTIONS,
  type VisualAcuityNotation,
} from "@/lib/clinical-documents/types/clinical-record";

const chipClass =
  "cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors min-w-[3.25rem] justify-center";

type VisualAcuityNotationPickerProps = {
  value: VisualAcuityNotation;
  onChange: (value: VisualAcuityNotation) => void;
  name: string;
};

export function VisualAcuityNotationPicker({
  value,
  onChange,
  name,
}: VisualAcuityNotationPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-on-surface-variant">Notação</span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={name}>
        {VISUAL_ACUITY_NOTATION_OPTIONS.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.id)}
              className={`${chipClass} inline-flex ${
                selected
                  ? "border-on-surface bg-on-surface text-surface"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
