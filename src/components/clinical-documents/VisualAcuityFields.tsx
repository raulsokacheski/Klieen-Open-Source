"use client";

import { VisualAcuityCellInput } from "@/components/clinical-documents/VisualAcuityCellInput";
import { VisualAcuityNotationPicker } from "@/components/clinical-documents/VisualAcuityNotationPicker";
import { VisualAcuitySnellenCell } from "@/components/clinical-documents/VisualAcuitySnellenCell";
import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";
import { CLINICAL_DISTANCE_ICONS } from "@/components/clinical-documents/clinical-record/clinical-record-section-icons";
import {
  EyeBadge,
  eyeInputFocus,
  eyeRowTint,
  type ClinicalEye,
} from "@/components/clinical-documents/eye-ui";
import {
  emptyVisualAcuityPair,
  type VisualAcuityEye,
  type VisualAcuityNotation,
  type VisualAcuityPair,
} from "@/lib/clinical-documents/types/clinical-record";

type VisualAcuityFieldsProps = {
  title: string;
  subtitle?: string;
  value: VisualAcuityPair;
  onChange: (next: VisualAcuityPair) => void;
  notation: VisualAcuityNotation;
  onNotationChange: (notation: VisualAcuityNotation) => void;
  notationFieldName: string;
  variant?: "far" | "near";
};

function columnsFor(
  variant: "far" | "near",
  notation: VisualAcuityNotation,
): ColumnDef[] {
  const base = notation === "jaeger" ? jaegerColumns : farColumns;
  if (variant === "near") {
    return base.filter((col) => col.key !== "ph");
  }
  return base;
}

type ColumnDef = {
  key: keyof VisualAcuityEye;
  modKey?: "scMod" | "ccMod";
  label: string;
  kind: "snellen" | "jaeger";
  allowEmpty?: boolean;
  lineModifier?: boolean;
};

const farColumns: ColumnDef[] = [
  {
    key: "sc",
    modKey: "scMod",
    label: "SC",
    kind: "snellen",
    lineModifier: true,
  },
  {
    key: "cc",
    modKey: "ccMod",
    label: "CC",
    kind: "snellen",
    lineModifier: true,
  },
  {
    key: "ph",
    label: "PH",
    kind: "snellen",
    allowEmpty: true,
  },
];

const jaegerColumns: ColumnDef[] = [
  { key: "sc", label: "SC", kind: "jaeger" },
  { key: "cc", label: "CC", kind: "jaeger" },
  {
    key: "ph",
    label: "PH",
    kind: "jaeger",
    allowEmpty: true,
  },
];

const eyes: { key: ClinicalEye }[] = [
  { key: "od" },
  { key: "oe" },
  { key: "ao" },
];

function AcuityCell({
  eye,
  col,
  value,
  updateEye,
}: {
  eye: ClinicalEye;
  col: ColumnDef;
  value: VisualAcuityPair;
  updateEye: (eye: ClinicalEye, patch: Partial<VisualAcuityEye>) => void;
}) {
  if (eye === "ao" && col.key === "ph") {
    return (
      <span
        className="flex h-9 w-full items-center justify-center rounded-md border border-dashed border-outline-variant/40 bg-transparent text-sm text-outline md:h-11"
        aria-hidden
      >
        —
      </span>
    );
  }

  if (col.kind === "snellen") {
    // AO: só o valor de acuidade (sem modificador de linha ±).
    // No mobile o modificador empilha e parecia um 2º campo; OD/OE mantêm ±.
    const showLineModifier = Boolean(col.lineModifier) && eye !== "ao";
    return (
      <VisualAcuitySnellenCell
        snellen={value[eye][col.key]}
        modifier={col.modKey ? value[eye][col.modKey] : ""}
        onSnellenChange={(cellValue) =>
          updateEye(eye, { [col.key]: cellValue })
        }
        onModifierChange={(modValue) =>
          col.modKey ? updateEye(eye, { [col.modKey]: modValue }) : undefined
        }
        allowEmpty={col.allowEmpty}
        showLineModifier={showLineModifier}
        inputClassName={eyeInputFocus(eye)}
      />
    );
  }

  return (
    <VisualAcuityCellInput
      value={value[eye][col.key]}
      onChange={(cellValue) => updateEye(eye, { [col.key]: cellValue })}
      kind={col.kind}
      className={eyeInputFocus(eye)}
    />
  );
}

export function VisualAcuityFields({
  title,
  subtitle,
  value,
  onChange,
  notation,
  onNotationChange,
  notationFieldName,
  variant = "far",
}: VisualAcuityFieldsProps) {
  const columns = columnsFor(variant, notation);
  const colCount = columns.length;
  const VariantIcon = CLINICAL_DISTANCE_ICONS[variant];

  const updateEye = (
    eye: ClinicalEye,
    patch: Partial<VisualAcuityEye>,
  ) => {
    onChange({
      ...value,
      [eye]: { ...value[eye], ...patch },
    });
  };

  // Mobile: colunas compactas (w-fit). Desktop: tabela preenche a largura útil.
  const dataColClass =
    notation === "snellen_20" && colCount === 3
      ? "w-[5.75rem] md:w-auto"
      : notation === "snellen_20"
        ? "w-[6.25rem] md:w-auto"
        : "w-[5.5rem] md:w-auto";

  return (
    <section className="min-w-0 space-y-3 rounded-xl border border-outline-variant/45 bg-surface-container-lowest p-3 sm:p-4">
      <header className="space-y-1 border-b border-outline-variant/30 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <VariantIcon className="h-4 w-4" aria-hidden />
          </span>
          <p className="min-w-0 text-sm font-semibold tracking-wide text-on-surface">
            {title}
          </p>
          <ClearFieldsButton
            onClear={() => onChange(emptyVisualAcuityPair())}
            aria-label={`Limpar acuidade ${title.toLowerCase()}`}
          />
          <div className="ml-auto">
            <VisualAcuityNotationPicker
              value={notation}
              onChange={onNotationChange}
              name={notationFieldName}
            />
          </div>
        </div>
        {subtitle ? (
          <p className="pl-10 text-[11px] leading-snug text-on-surface-variant">
            {subtitle}
          </p>
        ) : null}
      </header>

      <div className="min-w-0 w-fit max-w-full overflow-x-auto overscroll-x-contain md:w-full">
        <table className="w-auto table-fixed border-collapse text-sm md:w-full">
          <colgroup>
            <col className="w-[2.75rem] md:w-14" />
            {columns.map((col) => (
              <col key={col.key} className={dataColClass} />
            ))}
          </colgroup>
          <thead>
            <tr className="text-left text-xs text-on-surface-variant">
              <th className="pb-2 pr-1 md:pb-2.5 md:pr-2" />
              {columns.map((col) => (
                <th
                  key={col.key}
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
                    <AcuityCell
                      eye={eye.key}
                      col={col}
                      value={value}
                      updateEye={updateEye}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
