"use client";

import { useState } from "react";
import {
  EyeBadge,
  eyeEditableInputClass,
  eyeRowTint,
} from "@/components/clinical-documents/eye-ui";
import { RxDiopterInput } from "@/components/clinical-documents/RxDiopterInput";
import type { NearAdd } from "@/lib/clinical-documents/types/prescription";

const readOnlyClass =
  "w-full min-w-0 rounded-md border border-dashed border-outline-variant/40 bg-surface-container-lowest px-1.5 py-2 text-center text-sm tabular-nums text-on-surface-variant";

type NearAddFieldsProps = {
  value: NearAdd;
  onChange: (next: NearAdd) => void;
  readOnly?: boolean;
  /** Objetiva/afinamento: aceita ? e notas curtas na ADD. */
  allowClinicalNotes?: boolean;
};

type AddFieldKey = "ao" | "od" | "oe";

function cellKey(field: AddFieldKey) {
  return `add-${field}`;
}

export function NearAddFields({
  value,
  onChange,
  readOnly = false,
  allowClinicalNotes = false,
}: NearAddFieldsProps) {
  const [focusedCell, setFocusedCell] = useState<string | null>(null);

  const updateField = (field: AddFieldKey, nextValue: string) => {
    if (readOnly) return;
    if (field === "ao") {
      onChange({
        ...value,
        ao: nextValue,
        od: nextValue,
        oe: nextValue,
      });
      return;
    }
    onChange({ ...value, [field]: nextValue });
  };

  const setSeparateEyes = (separateEyes: boolean) => {
    if (readOnly) return;
    if (separateEyes) {
      const base = value.ao || value.od || value.oe;
      onChange({
        ...value,
        separateEyes: true,
        od: value.od || base,
        oe: value.oe || base,
        ao: base,
      });
      return;
    }

    const unified = value.ao || value.od || value.oe;
    onChange({
      ...value,
      separateEyes: false,
      ao: unified,
      od: unified,
      oe: unified,
    });
  };

  const perEyeRows: { key: "od" | "oe" }[] = [{ key: "od" }, { key: "oe" }];

  return (
    <div className="space-y-4">
      <label
        className={`flex items-center gap-2 text-sm text-on-surface ${
          readOnly ? "cursor-default" : "cursor-pointer"
        }`}
      >
        <input
          type="checkbox"
          checked={value.separateEyes}
          disabled={readOnly}
          onChange={(e) => setSeparateEyes(e.target.checked)}
          className="h-4 w-4 rounded border-outline-variant cursor-pointer disabled:cursor-not-allowed"
        />
        ADD diferente para cada olho (OD / OE)
      </label>

      <div className="min-w-0 w-full overflow-x-auto overscroll-x-contain">
        <table className="w-full max-w-full table-fixed border-collapse text-sm">
          <colgroup>
            <col className="w-[2.75rem] md:w-14" />
            <col />
          </colgroup>
          <thead>
            <tr className="text-left text-xs text-on-surface-variant">
              <th className="pb-2 pr-1 md:pb-2.5 md:pr-2" />
              <th className="min-w-0 px-0.5 pb-2 text-center text-[11px] font-semibold uppercase tracking-wide md:px-1.5 md:pb-2.5 md:text-xs">
                ADD
              </th>
            </tr>
          </thead>
          <tbody>
            {value.separateEyes ? (
              perEyeRows.map((eye) => (
                <tr key={eye.key} className={eyeRowTint(eye.key)}>
                  <td className="py-1.5 pr-1 align-middle md:py-2.5 md:pr-2">
                    <EyeBadge eye={eye.key} />
                  </td>
                  <td className="min-w-0 px-0.5 py-1.5 align-middle md:px-1.5 md:py-2.5">
                    <RxDiopterInput
                      mode="add"
                      value={value[eye.key]}
                      focused={!readOnly && focusedCell === cellKey(eye.key)}
                      onFocus={() => {
                        if (!readOnly) setFocusedCell(cellKey(eye.key));
                      }}
                      onBlur={() => setFocusedCell(null)}
                      onChange={(next) => updateField(eye.key, next)}
                      readOnly={readOnly}
                      readOnlyClass={readOnlyClass}
                      inputClass={eyeEditableInputClass(eye.key)}
                      allowClinicalNotes={allowClinicalNotes}
                      title={
                        allowClinicalNotes
                          ? "ADD, ? ou nota curta"
                          : "ADD de +0,25 a +6,00 (passos de 0,25)"
                      }
                    />
                  </td>
                </tr>
              ))
            ) : (
              <tr className={eyeRowTint("ao")}>
                <td className="py-1.5 pr-1 align-middle md:py-2.5 md:pr-2">
                  <EyeBadge eye="ao" />
                </td>
                <td className="min-w-0 px-0.5 py-1.5 align-middle md:px-1.5 md:py-2.5">
                  <RxDiopterInput
                    mode="add"
                    value={value.ao}
                    focused={!readOnly && focusedCell === cellKey("ao")}
                    onFocus={() => {
                      if (!readOnly) setFocusedCell(cellKey("ao"));
                    }}
                    onBlur={() => setFocusedCell(null)}
                    onChange={(next) => updateField("ao", next)}
                    readOnly={readOnly}
                    readOnlyClass={readOnlyClass}
                    inputClass={eyeEditableInputClass("ao")}
                    allowClinicalNotes={allowClinicalNotes}
                    title={
                      allowClinicalNotes
                        ? "ADD, ? ou nota curta"
                        : "ADD de +0,25 a +6,00 (passos de 0,25)"
                    }
                  />
                  <p className="mt-1 text-[11px] text-on-surface-variant">
                    Ambos os olhos — +0,25 a +6,00
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
