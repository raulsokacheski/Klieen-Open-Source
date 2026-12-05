"use client";

import {
  EyeBadge,
  eyeEditableInputClass,
  type ClinicalEye,
} from "@/components/clinical-documents/eye-ui";
import { ClinicalDraftTextarea } from "@/components/clinical-documents/clinical-record/ClinicalDraftText";

type ClinicalRecordIopFieldsProps = {
  iopOd: string;
  iopOe: string;
  other: string;
  onChange: (patch: { iopOd?: string; iopOe?: string; other?: string }) => void;
};

const otherTextareaClass =
  "min-h-[112px] w-full resize-y rounded-md border-2 border-transparent bg-surface-container-low px-3 py-2.5 text-sm leading-relaxed text-on-surface outline-none transition-colors focus:border-primary focus:bg-surface-container-lowest focus:ring-0";

function IopEyeCard({
  eye,
  label,
  value,
  onChange,
}: {
  eye: Extract<ClinicalEye, "od" | "oe">;
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <section
      className={`space-y-3 rounded-xl p-3 sm:p-4 ${
        eye === "od"
          ? "border border-amber-200/90 bg-amber-50/40 dark:border-amber-700/40 dark:bg-amber-950/30"
          : "border border-primary/20 bg-primary/[0.04]"
      }`}
    >
      <header className="flex items-center gap-2">
        <EyeBadge eye={eye} size="md" />
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-wide text-on-surface">
            {label}
          </p>
          <p className="text-[11px] leading-snug text-on-surface-variant">
            PIO em mmHg
          </p>
        </div>
      </header>
      <div className="relative">
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="—"
          className={eyeEditableInputClass(eye, "px-3 pr-14 text-left")}
          aria-label={`PIO ${label} em mmHg`}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-medium text-on-surface-variant">
          mmHg
        </span>
      </div>
    </section>
  );
}

export function ClinicalRecordIopFields({
  iopOd,
  iopOe,
  other,
  onChange,
}: ClinicalRecordIopFieldsProps) {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <IopEyeCard
          eye="od"
          label="Olho direito"
          value={iopOd}
          onChange={(iopOd) => onChange({ iopOd })}
        />
        <IopEyeCard
          eye="oe"
          label="Olho esquerdo"
          value={iopOe}
          onChange={(iopOe) => onChange({ iopOe })}
        />
      </div>

      <section className="space-y-3 rounded-xl border border-outline-variant/45 bg-surface-container-lowest p-3 sm:p-4">
        <header className="border-b border-outline-variant/30 pb-2">
          <p className="text-sm font-semibold tracking-wide text-on-surface">
            Outros achados
          </p>
          <p className="text-[11px] leading-snug text-on-surface-variant">
            Método, colaboração ou observação da medida
          </p>
        </header>
        <ClinicalDraftTextarea
          uppercase
          value={other}
          onChangeValue={(next) => onChange({ other: next })}
          rows={4}
          placeholder="Ex.: Goldmann, sopro, paciente pouco colaborativo…"
          className={otherTextareaClass}
          aria-label="Outros achados da PIO"
        />
      </section>
    </div>
  );
}
