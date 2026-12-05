"use client";

import { ScanSearch } from "lucide-react";
import { RefractionAcuityFields } from "@/components/clinical-documents/RefractionAcuityFields";
import type { RefractionAcuityPair } from "@/lib/clinical-documents/types/clinical-record";

type RefractionAcuityPairFieldsProps = {
  value: RefractionAcuityPair;
  onChange: (next: RefractionAcuityPair) => void;
  /** Prefixo único do módulo (ex.: retinoscopy, refraction, finalRx). */
  notationFieldPrefix: string;
};

/** Acuidade para longe e para perto, após o grau do módulo. */
export function RefractionAcuityPairFields({
  value,
  onChange,
  notationFieldPrefix,
}: RefractionAcuityPairFieldsProps) {
  const headingId = `${notationFieldPrefix}-acuity-heading`;

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-5 rounded-xl border border-dashed border-outline-variant/70 bg-surface-container-low/70 p-3 sm:p-4"
    >
      <header className="flex items-center gap-2.5 border-b border-outline-variant/35 pb-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ScanSearch className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p
            id={headingId}
            className="text-sm font-semibold tracking-wide text-on-surface"
          >
            Acuidade visual
          </p>
          <p className="text-[11px] leading-snug text-on-surface-variant">
            Visão obtida com o grau acima
          </p>
        </div>
      </header>
      <RefractionAcuityFields
        title="Para longe"
        variant="far"
        value={value.far}
        notationFieldName={`${notationFieldPrefix}-acuity-far`}
        onChange={(far) => onChange({ ...value, far })}
      />
      <RefractionAcuityFields
        title="Para perto"
        variant="near"
        value={value.near}
        notationFieldName={`${notationFieldPrefix}-acuity-near`}
        onChange={(near) => onChange({ ...value, near })}
      />
    </section>
  );
}
