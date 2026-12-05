"use client";

import { useMemo, useState } from "react";
import { CylinderAxisValidationAlert } from "@/components/clinical-documents/CylinderAxisValidationAlert";
import { EyeBadge, eyeEditableInputClass, eyeRowTint } from "@/components/clinical-documents/eye-ui";
import { RxAxisInput } from "@/components/clinical-documents/RxAxisInput";
import { RxDiopterInput } from "@/components/clinical-documents/RxDiopterInput";
import type { EyeRow, PrescriptionTable } from "@/lib/clinical-documents/types/prescription";
import {
  findCylinderAxisIssuesInTable,
  hasSignificantCylindrical,
  hasAxisValue,
} from "@/lib/clinical-documents/validate/validate-cylinder-axis";

const readOnlyClass =
  "w-full min-w-0 rounded-md border border-dashed border-outline-variant/40 bg-surface-container-lowest px-1.5 py-2 text-center text-sm tabular-nums text-on-surface-variant md:px-2.5 md:py-2.5";

type PrescriptionTableFieldsProps = {
  table: PrescriptionTable;
  onTableChange: (next: PrescriptionTable) => void;
  /** Cilíndrico e eixo exibidos do grau de longe (somente leitura). */
  inheritCylinderAxisFrom?: PrescriptionTable;
  /** Ficha clínica: DNP fica na seção dedicada. */
  hideDnpColumn?: boolean;
  /** Receita vinculada à ficha: grau somente leitura. */
  fieldsLocked?: boolean;
  /** Objetiva/afinamento: aceita ? e notas curtas nas células. */
  allowClinicalNotes?: boolean;
};

function cellKey(eye: "od" | "oe", field: keyof EyeRow) {
  return `${eye}-${field}`;
}

export function PrescriptionTableFields({
  table,
  onTableChange,
  inheritCylinderAxisFrom,
  hideDnpColumn = false,
  fieldsLocked = false,
  allowClinicalNotes = false,
}: PrescriptionTableFieldsProps) {
  const [focusedCell, setFocusedCell] = useState<string | null>(null);

  const allColumns: {
    key: keyof EyeRow;
    label: string;
    title: string;
  }[] = [
    { key: "spherical", label: "Esf", title: "Esférico" },
    { key: "cylindrical", label: "Cil", title: "Cilíndrico" },
    { key: "axis", label: "Eixo", title: "Eixo" },
    { key: "dnp", label: "DNP", title: "Distância naso-pupilar" },
  ];

  const columns = hideDnpColumn
    ? allColumns.filter((col) => col.key !== "dnp")
    : allColumns;

  const eyes: { key: "od" | "oe" }[] = [{ key: "od" }, { key: "oe" }];

  const isNearCylinderAxisField = (field: keyof EyeRow) =>
    Boolean(inheritCylinderAxisFrom) &&
    (field === "cylindrical" || field === "axis");

  const hasNearSpherical = (eye: "od" | "oe") =>
    Boolean(table[eye].spherical.trim());

  const isInherited = (eye: "od" | "oe", field: keyof EyeRow) =>
    isNearCylinderAxisField(field) && hasNearSpherical(eye);

  const isLockedUntilSpherical = (eye: "od" | "oe", field: keyof EyeRow) =>
    isNearCylinderAxisField(field) && !hasNearSpherical(eye);

  const effectiveRow = (eye: "od" | "oe"): EyeRow => {
    const row = table[eye];
    if (inheritCylinderAxisFrom && row.spherical.trim()) {
      return {
        ...row,
        cylindrical: inheritCylinderAxisFrom[eye].cylindrical,
        axis: inheritCylinderAxisFrom[eye].axis,
      };
    }
    return row;
  };

  const axisMissing = (eye: "od" | "oe") => {
    const row = effectiveRow(eye);
    return (
      hasSignificantCylindrical(row.cylindrical) && !hasAxisValue(row.axis)
    );
  };

  const tableIssues = useMemo(
    () => findCylinderAxisIssuesInTable(table, inheritCylinderAxisFrom),
    [table, inheritCylinderAxisFrom],
  );

  const updateCell = (
    eye: "od" | "oe",
    field: keyof EyeRow,
    cellValue: string,
  ) => {
    onTableChange({
      ...table,
      [eye]: { ...table[eye], [field]: cellValue },
    });
  };

  const handleChange = (
    eye: "od" | "oe",
    field: keyof EyeRow,
    raw: string,
  ) => {
    if (isInherited(eye, field) || isLockedUntilSpherical(eye, field)) return;
    updateCell(eye, field, raw);
  };

  const handleBlur = (eye: "od" | "oe", field: keyof EyeRow) => {
    if (isInherited(eye, field) || isLockedUntilSpherical(eye, field)) return;
    setFocusedCell(null);
  };

  const renderCell = (
    eye: "od" | "oe",
    col: (typeof columns)[number],
  ) => {
    const key = cellKey(eye, col.key);
    const inherited = isInherited(eye, col.key);
    const locked = isLockedUntilSpherical(eye, col.key);
    const readOnly = fieldsLocked || inherited || locked;
    const eyeInputClass = eyeEditableInputClass(eye);

    if (col.key === "spherical" || col.key === "cylindrical") {
      const mode = col.key === "spherical" ? "spherical" : "cylindrical";
      const cellValue = inherited
        ? (inheritCylinderAxisFrom?.[eye][col.key] ?? "")
        : table[eye][col.key];
      return (
        <RxDiopterInput
          value={cellValue}
          onChange={(v) => updateCell(eye, col.key, v)}
          mode={mode}
          focused={focusedCell === key}
          onFocus={() => {
            if (!readOnly) setFocusedCell(key);
          }}
          onBlur={() => handleBlur(eye, col.key)}
          readOnly={readOnly}
          readOnlyClass={readOnlyClass}
          inputClass={eyeInputClass}
          allowClinicalNotes={allowClinicalNotes}
          title={
            inherited
              ? "Mesmo valor do grau de longe"
              : locked
                ? "Preencha o esférico para copiar o cilíndrico de longe"
                : allowClinicalNotes
                  ? `${col.title} — valor, ? ou nota curta`
                  : col.title
          }
        />
      );
    }

    if (col.key === "axis") {
      const cellValue = inherited
        ? (inheritCylinderAxisFrom?.[eye][col.key] ?? "")
        : table[eye][col.key];
      return (
        <RxAxisInput
          value={cellValue}
          onChange={(v) => updateCell(eye, col.key, v)}
          focused={focusedCell === key}
          onFocus={() => {
            if (!readOnly) setFocusedCell(key);
          }}
          onBlur={() => handleBlur(eye, col.key)}
          readOnly={readOnly}
          readOnlyClass={readOnlyClass}
          inputClass={eyeInputClass}
          allowClinicalNotes={allowClinicalNotes}
          invalid={!readOnly && axisMissing(eye)}
          title={
            inherited
              ? "Mesmo valor do grau de longe"
              : locked
                ? "Preencha o esférico para copiar o eixo de longe"
                : axisMissing(eye)
                  ? "Informe o eixo quando houver valor cilíndrico"
                  : allowClinicalNotes
                    ? "Eixo — graus, ? ou nota curta"
                    : col.title
          }
        />
      );
    }

    return (
      <input
        type="text"
        readOnly={readOnly}
        tabIndex={readOnly ? -1 : undefined}
        inputMode="decimal"
        value={table[eye][col.key]}
        onFocus={() => {
          if (!readOnly) setFocusedCell(key);
        }}
        onChange={(e) => handleChange(eye, col.key, e.target.value)}
        onBlur={() => handleBlur(eye, col.key)}
        className={readOnly ? readOnlyClass : eyeInputClass}
        title={
          inherited
            ? "Mesmo valor do grau de longe"
            : locked
              ? "Preencha o esférico para copiar o eixo de longe"
              : col.title
        }
      />
    );
  };

  /** Larguras: mobile compacto; desktop preenche a largura útil (como acuidade). */
  const dataColClass: Record<keyof EyeRow, string> = {
    spherical: "w-[5.5rem] md:w-auto",
    cylindrical: "w-[5.5rem] md:w-auto",
    axis: "w-[4.75rem] md:w-auto",
    dnp: "w-[3.75rem] md:w-auto",
  };

  return (
    <div className="min-w-0 w-fit max-w-full overflow-x-auto overscroll-x-contain md:w-full">
      <CylinderAxisValidationAlert issues={tableIssues} className="mb-2" />
      <table className="w-auto max-w-full table-fixed border-collapse text-sm md:w-full">
        <colgroup>
          <col className="w-[2.75rem] md:w-14" />
          {columns.map((col) => (
            <col key={col.key} className={dataColClass[col.key]} />
          ))}
        </colgroup>
        <thead>
          <tr className="text-left text-xs text-on-surface-variant">
            <th className="pb-2 pr-1 md:pb-2.5 md:pr-2" />
            {columns.map((col) => (
              <th
                key={col.key}
                title={col.title}
                className="min-w-0 px-0.5 pb-2 text-center text-[11px] font-semibold uppercase tracking-wide md:px-1.5 md:pb-2.5 md:text-xs"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {eyes.map((eye) => (
            <tr key={eye.key} className={eyeRowTint(eye.key)}>
              <td className="py-1.5 pr-1 align-middle md:py-2.5 md:pr-2">
                <EyeBadge eye={eye.key} />
              </td>
              {columns.map((col) => (
                <td
                  key={col.key}
                  className="min-w-0 px-0.5 py-1.5 align-middle md:px-1.5 md:py-2.5"
                >
                  {renderCell(eye.key, col)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
