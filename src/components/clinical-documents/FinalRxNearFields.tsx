"use client";

import { GlassesOnlyForNearToggle } from "@/components/clinical-documents/GlassesOnlyForNearToggle";
import { NearAddFields } from "@/components/clinical-documents/NearAddFields";
import { PrescriptionTableFields } from "@/components/clinical-documents/PrescriptionTableFields";
import {
  resolveEffectiveNearMode,
  resolveNearAdd,
  resolveNearMode,
  syncNearCylinderAxisFromFar,
} from "@/lib/clinical-documents/format/prescription-near";
import type { ClinicalFinalRx } from "@/lib/clinical-documents/types/clinical-record";
import type { PrescriptionTable } from "@/lib/clinical-documents/types/prescription";

type FinalRxNearFieldsProps = {
  finalRx: ClinicalFinalRx;
  farTable: PrescriptionTable;
  onChange: (next: ClinicalFinalRx) => void;
};

/** Para perto na RX final — mesmas opções da receita (tabela ou ADD). */
export function FinalRxNearFields({
  finalRx,
  farTable,
  onChange,
}: FinalRxNearFieldsProps) {
  const glassesOnlyForNear = Boolean(finalRx.glassesOnlyForNear);
  const nearMode = resolveEffectiveNearMode(finalRx);
  const nearAdd = resolveNearAdd(finalRx);

  return (
    <div className="space-y-4">
      <GlassesOnlyForNearToggle
        checked={glassesOnlyForNear}
        onCheckedChange={(checked) => {
          const next: ClinicalFinalRx = {
            ...finalRx,
            glassesOnlyForNear: checked,
          };
          if (checked && resolveNearMode(finalRx.nearMode) === "add") {
            next.nearMode = "table";
            next.near = syncNearCylinderAxisFromFar(finalRx.near, farTable);
          }
          if (!checked) {
            next.nearMode = "add";
          }
          onChange(next);
        }}
      />
      <div className="flex flex-wrap gap-3" role="group" aria-label="Modo de grau para perto">
        {(
          [
            { id: "add" as const, label: "ADD (adição)" },
            { id: "table" as const, label: "Grau (tabela)" },
          ] as const
        ).map((option) => {
          const addDisabled = option.id === "add" && glassesOnlyForNear;
          const selected = nearMode === option.id && !addDisabled;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              disabled={addDisabled}
              title={
                addDisabled
                  ? "ADD indisponível em óculos somente para perto — use a tabela de grau"
                  : undefined
              }
              onClick={() => {
                if (addDisabled) return;
                if (option.id === "table") {
                  onChange({
                    ...finalRx,
                    nearMode: "table",
                    near: syncNearCylinderAxisFromFar(finalRx.near, farTable),
                  });
                  return;
                }
                onChange({ ...finalRx, nearMode: "add" });
              }}
              className={`rounded-md border px-4 py-2 text-sm font-medium transition-colors ${
                addDisabled
                  ? "cursor-not-allowed border-outline-variant/40 bg-surface-container text-on-surface-variant/50"
                  : selected
                    ? "cursor-pointer border-on-surface bg-on-surface text-surface"
                    : "cursor-pointer border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {glassesOnlyForNear ? (
        <p className="text-xs text-on-surface-variant">
          Em óculos somente para perto, preencha o grau completo na tabela — ADD
          fica indisponível.
        </p>
      ) : null}
      {nearMode === "table" || glassesOnlyForNear ? (
        <PrescriptionTableFields
          table={finalRx.near}
          inheritCylinderAxisFrom={glassesOnlyForNear ? undefined : farTable}
          hideDnpColumn
          onTableChange={(near) =>
            onChange({
              ...finalRx,
              near: glassesOnlyForNear
                ? near
                : syncNearCylinderAxisFromFar(near, farTable),
            })
          }
        />
      ) : (
        <NearAddFields
          value={nearAdd}
          onChange={(nextNearAdd) =>
            onChange({
              ...finalRx,
              nearMode: "add",
              nearAdd: nextNearAdd,
            })
          }
        />
      )}
    </div>
  );
}
