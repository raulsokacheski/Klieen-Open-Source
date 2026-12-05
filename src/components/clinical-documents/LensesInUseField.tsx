"use client";

import {
  ClinicalOptionBottomSheet,
  clinicalSheetOptionClass,
} from "@/components/clinical-documents/ClinicalOptionBottomSheet";
import {
  formatLensesInUse,
  LENSES_IN_USE_OPTIONS,
  normalizeLensesInUseOption,
  type LensesInUse,
} from "@/lib/clinical-documents/types/clinical-record";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";

type LensesInUseFieldProps = {
  value: LensesInUse | string;
  onChange: (next: LensesInUse) => void;
};

const chipClass = (selected: boolean) =>
  `cursor-pointer rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
    selected
      ? "border-on-surface bg-on-surface text-surface"
      : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
  }`;

export function LensesInUseField({ value, onChange }: LensesInUseFieldProps) {
  const [open, setOpen] = useState(false);
  const selectedId = normalizeLensesInUseOption(value);
  const label = formatLensesInUse(value);
  const display = label || "Selecionar…";

  return (
    <div>
      <span className="text-xs font-medium text-on-surface-variant">Lentes em uso</span>

      <div className="mt-1 md:hidden">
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

      <div className="mt-1 hidden md:block">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Lentes em uso"
        >
          {LENSES_IN_USE_OPTIONS.map((option) => {
            const selected = selectedId === option.id;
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
        title="Lentes em uso"
        onClose={() => setOpen(false)}
      >
        <ul className="space-y-1">
          {LENSES_IN_USE_OPTIONS.map((option) => {
            const selected = selectedId === option.id;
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
