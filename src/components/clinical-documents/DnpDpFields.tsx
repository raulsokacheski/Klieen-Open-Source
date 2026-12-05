"use client";

import {
  ClinicalOptionBottomSheet,
  clinicalSheetOptionClass,
} from "@/components/clinical-documents/ClinicalOptionBottomSheet";
import { DnpMmPicker } from "@/components/clinical-documents/DnpMmPicker";
import {
  EyeBadge,
  eyeBadgeToneClass,
  eyeInputFocus,
  eyeRowTint,
} from "@/components/clinical-documents/eye-ui";
import {
  DNP_MM_WHEEL_OPTIONS,
  DP_MM_WHEEL_OPTIONS,
  parseDnpNumeric,
  patchDnpDp,
} from "@/lib/clinical-documents/format/clinical-dnp-sync";
import type { ClinicalDnpDp } from "@/lib/clinical-documents/types/clinical-record";
import { AlertTriangle, Check, ChevronDown } from "lucide-react";
import { useState } from "react";

type DnpDpFieldsProps = {
  value: ClinicalDnpDp;
  onChange: (next: ClinicalDnpDp) => void;
};

type PrescriptionDisplayMode = "include" | "to_measure" | "omit";

const PRESCRIPTION_DISPLAY_OPTIONS: {
  id: PrescriptionDisplayMode;
  label: string;
}[] = [
  { id: "include", label: "Incluir DNP/DP na receita" },
  { id: "to_measure", label: "Marcar como A medir" },
  { id: "omit", label: "Não informar na receita" },
];

function prescriptionDisplayMode(value: ClinicalDnpDp): PrescriptionDisplayMode {
  if (value.toMeasure) return "to_measure";
  if (value.showOnPrescription) return "include";
  return "omit";
}

function patchFromDisplayMode(
  mode: PrescriptionDisplayMode,
): Partial<ClinicalDnpDp> {
  if (mode === "include") {
    return { showOnPrescription: true, toMeasure: false };
  }
  if (mode === "to_measure") {
    return { toMeasure: true, showOnPrescription: true };
  }
  return { showOnPrescription: false, toMeasure: false };
}

function DnpRow({
  title,
  od,
  oe,
  dp,
  onOdChange,
  onOeChange,
  onDpChange,
}: {
  title: string;
  od: string;
  oe: string;
  dp: string;
  onOdChange: (value: string) => void;
  onOeChange: (value: string) => void;
  onDpChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
        {title}
      </p>
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        <div className={`min-w-0 rounded-md px-1 py-1.5 sm:px-1.5 sm:py-2 ${eyeRowTint("od")}`}>
          <div className="mb-1.5 flex justify-center">
            <EyeBadge eye="od" />
          </div>
          <DnpMmPicker
            value={od}
            onChange={onOdChange}
            options={DNP_MM_WHEEL_OPTIONS}
            title="DNP OD"
            ariaLabel="DNP olho direito"
            inputClassName={eyeInputFocus("od")}
            defaultWheelValue="30"
          />
        </div>
        <div className={`min-w-0 rounded-md px-1 py-1.5 sm:px-1.5 sm:py-2 ${eyeRowTint("oe")}`}>
          <div className="mb-1.5 flex justify-center">
            <EyeBadge eye="oe" />
          </div>
          <DnpMmPicker
            value={oe}
            onChange={onOeChange}
            options={DNP_MM_WHEEL_OPTIONS}
            title="DNP OE"
            ariaLabel="DNP olho esquerdo"
            inputClassName={eyeInputFocus("oe")}
            defaultWheelValue="30"
          />
        </div>
        <div className={`min-w-0 rounded-md px-1 py-1.5 sm:px-1.5 sm:py-2 ${eyeRowTint("ao")}`}>
          <div className="mb-1.5 flex justify-center">
            <span
              className={`inline-flex h-6 min-w-[1.875rem] items-center justify-center rounded-md px-1.5 text-[11px] font-bold tracking-wide ${eyeBadgeToneClass("ao")}`}
              title="Distância pupilar (ambos os olhos)"
            >
              DP
            </span>
          </div>
          <DnpMmPicker
            value={dp}
            onChange={onDpChange}
            options={DP_MM_WHEEL_OPTIONS}
            title="DP"
            ariaLabel="Distância pupilar"
            inputClassName={eyeInputFocus("ao")}
            defaultWheelValue="60"
          />
        </div>
      </div>
    </div>
  );
}

function DnpPrescriptionDisplayField({
  value,
  onChange,
}: {
  value: ClinicalDnpDp;
  onChange: (partial: Partial<ClinicalDnpDp>) => void;
}) {
  const [open, setOpen] = useState(false);
  const mode = prescriptionDisplayMode(value);
  const selected = PRESCRIPTION_DISPLAY_OPTIONS.find((o) => o.id === mode);

  return (
    <div>
      <span className="text-xs font-medium text-on-surface-variant">
        Como informar DNP/DP na receita?
      </span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="mt-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-left text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
      >
        <span className="min-w-0 font-medium text-on-surface">
          {selected?.label ?? "Selecionar…"}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-on-surface-variant/70" aria-hidden />
      </button>

      <ClinicalOptionBottomSheet
        open={open}
        title="Como informar DNP/DP na receita?"
        onClose={() => setOpen(false)}
        allBreakpoints
      >
        <ul className="space-y-1">
          {PRESCRIPTION_DISPLAY_OPTIONS.map((option) => {
            const isSelected = mode === option.id;
            return (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(patchFromDisplayMode(option.id));
                    setOpen(false);
                  }}
                  className={clinicalSheetOptionClass(isSelected)}
                >
                  <span>{option.label}</span>
                  {isSelected ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </ClinicalOptionBottomSheet>

      {value.toMeasure ? (
        <p className="mt-2 text-xs text-amber-800">
          Na RX final impressa constará{" "}
          <span className="font-semibold">A medir</span> no lugar dos números de
          DNP (longe e perto).
        </p>
      ) : !value.showOnPrescription ? (
        <p className="mt-2 text-xs text-on-surface-variant">
          A coluna DNP/DP não aparecerá na RX final da ficha (dados internos
          permanecem acima).
        </p>
      ) : null}
    </div>
  );
}

export function DnpDpFields({ value, onChange }: DnpDpFieldsProps) {
  const patch = (partial: Partial<ClinicalDnpDp>) => {
    onChange(patchDnpDp(value, partial));
  };

  const farDp = parseDnpNumeric(value.dp);
  const nearDp = parseDnpNumeric(value.nearDp);
  const farDpSmallerThanNear =
    farDp !== null && nearDp !== null && farDp < nearDp;

  return (
    <div className="min-w-0 space-y-3">
      <DnpRow
        title="Para longe"
        od={value.od}
        oe={value.oe}
        dp={value.dp}
        onOdChange={(od) => patch({ od })}
        onOeChange={(oe) => patch({ oe })}
        onDpChange={(dp) => patch({ dp })}
      />

      <DnpRow
        title="Para perto"
        od={value.nearOd}
        oe={value.nearOe}
        dp={value.nearDp}
        onOdChange={(nearOd) => patch({ nearOd })}
        onOeChange={(nearOe) => patch({ nearOe })}
        onDpChange={(nearDp) => patch({ nearDp })}
      />

      {farDpSmallerThanNear ? (
        <p
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
          role="status"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
            aria-hidden
          />
          <span>
            A DP de longe ({value.dp} mm) está menor que a DP de perto (
            {value.nearDp} mm). Em geral a DP de perto é menor que a de longe —
            confira os valores.
          </span>
        </p>
      ) : null}

      <DnpPrescriptionDisplayField value={value} onChange={patch} />
    </div>
  );
}
