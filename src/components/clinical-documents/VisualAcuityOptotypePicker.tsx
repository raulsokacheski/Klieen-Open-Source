"use client";

import {
  ClinicalOptionBottomSheet,
  clinicalSheetOptionClass,
} from "@/components/clinical-documents/ClinicalOptionBottomSheet";
import {
  formatVisualAcuityOptotype,
  VISUAL_ACUITY_OPTOTYPE_OPTIONS,
  type VisualAcuityOptotype,
} from "@/lib/clinical-documents/types/clinical-record";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";

type VisualAcuityOptotypePickerProps = {
  value: VisualAcuityOptotype;
  onChange: (value: VisualAcuityOptotype) => void;
  hideLabel?: boolean;
};

const chipClass = (selected: boolean) =>
  `cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
    selected
      ? "border-on-surface bg-on-surface text-surface"
      : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
  }`;

export function VisualAcuityOptotypePicker({
  value,
  onChange,
  hideLabel = false,
}: VisualAcuityOptotypePickerProps) {
  const [open, setOpen] = useState(false);
  const label = formatVisualAcuityOptotype(value);
  const display = label || "Selecionar…";

  return (
    <div>
      {hideLabel ? null : (
        <span className="text-xs font-medium text-on-surface-variant">Optotipo</span>
      )}

      <div className={`${hideLabel ? "" : "mt-1 "}md:hidden`}>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-left text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
        >
          <span
            className={label ? "font-medium text-on-surface" : "text-on-surface-variant/70"}
          >
            {display}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-on-surface-variant/70" aria-hidden />
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="mt-1.5 cursor-pointer text-xs text-on-surface-variant underline hover:text-on-surface"
          >
            Limpar seleção
          </button>
        ) : null}
      </div>

      <div className={`${hideLabel ? "" : "mt-1 "}hidden md:block`}>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Optotipo"
        >
          {VISUAL_ACUITY_OPTOTYPE_OPTIONS.map((option) => {
            const selected = value === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange(selected ? "" : option.id)}
                className={chipClass(selected)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="mt-1.5 cursor-pointer text-xs text-on-surface-variant underline hover:text-on-surface"
          >
            Limpar seleção
          </button>
        ) : null}
      </div>

      <ClinicalOptionBottomSheet
        open={open}
        title="Optotipo"
        onClose={() => setOpen(false)}
      >
        <ul className="space-y-1">
          {VISUAL_ACUITY_OPTOTYPE_OPTIONS.map((option) => {
            const selected = value === option.id;
            return (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.id);
                    setOpen(false);
                  }}
                  className={clinicalSheetOptionClass(selected)}
                >
                  <span>{option.label}</span>
                  {selected ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </ClinicalOptionBottomSheet>
    </div>
  );
}
