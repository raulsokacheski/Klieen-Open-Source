"use client";

import { VisualAcuityFields } from "@/components/clinical-documents/VisualAcuityFields";
import { VisualAcuityOptotypePicker } from "@/components/clinical-documents/VisualAcuityOptotypePicker";
import type { VisualAcuitySection } from "@/lib/clinical-documents/types/clinical-record";

type VisualAcuityModuleFieldsProps = {
  value: VisualAcuitySection;
  onChange: (next: VisualAcuitySection) => void;
};

/** Módulo de acuidade da ficha: optotipo + tabelas de longe e perto. */
export function VisualAcuityModuleFields({
  value,
  onChange,
}: VisualAcuityModuleFieldsProps) {
  const patch = (partial: Partial<VisualAcuitySection>) =>
    onChange({ ...value, ...partial });

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-xl border border-outline-variant/45 bg-surface-container-lowest p-3 sm:p-4">
        <header className="border-b border-outline-variant/30 pb-2">
          <p className="text-sm font-semibold tracking-wide text-on-surface">
            Optotipo
          </p>
          <p className="text-[11px] leading-snug text-on-surface-variant">
            Tabela usada no exame
          </p>
        </header>
        <VisualAcuityOptotypePicker
          hideLabel
          value={value.optotype}
          onChange={(optotype) => patch({ optotype })}
        />
      </section>

      <VisualAcuityFields
        title="Acuidade para longe"
        subtitle="SC sem correção · CC com correção · PH estenopeico"
        notation={value.farNotation}
        notationFieldName="visualAcuityFarNotation"
        onNotationChange={(farNotation) => patch({ farNotation })}
        value={value.far}
        onChange={(far) => patch({ far })}
      />

      <VisualAcuityFields
        title="Acuidade para perto"
        subtitle="SC sem correção · CC com correção"
        variant="near"
        notation={value.nearNotation}
        notationFieldName="visualAcuityNearNotation"
        onNotationChange={(nearNotation) => patch({ nearNotation })}
        value={value.near}
        onChange={(near) => patch({ near })}
      />
    </div>
  );
}
