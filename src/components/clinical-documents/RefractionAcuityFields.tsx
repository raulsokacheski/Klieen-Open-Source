"use client";

import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";
import { VisualAcuityCellInput } from "@/components/clinical-documents/VisualAcuityCellInput";
import { VisualAcuityLineModifierPicker } from "@/components/clinical-documents/VisualAcuityLineModifierPicker";
import { VisualAcuityNotationPicker } from "@/components/clinical-documents/VisualAcuityNotationPicker";
import { VisualAcuitySnellenCell } from "@/components/clinical-documents/VisualAcuitySnellenCell";
import {
  EyeBadge,
  eyeInputFocus,
  eyeRowTint,
  type ClinicalEye,
} from "@/components/clinical-documents/eye-ui";
import { CLINICAL_DISTANCE_ICONS } from "@/components/clinical-documents/clinical-record/clinical-record-section-icons";
import {
  emptyRefractionAcuity,
  type RefractionAcuity,
  type RefractionAcuityEye,
} from "@/lib/clinical-documents/types/clinical-record";

type RefractionAcuityFieldsProps = {
  value: RefractionAcuity;
  onChange: (next: RefractionAcuity) => void;
  /** Nome acessível do grupo de notação (único por módulo). */
  notationFieldName: string;
  title?: string;
  variant?: "far" | "near";
};

const eyes: ClinicalEye[] = ["od", "oe", "ao"];

function EyeAcuityInput({
  eye,
  value,
  notation,
  onUpdate,
}: {
  eye: ClinicalEye;
  value: RefractionAcuityEye;
  notation: RefractionAcuity["notation"];
  onUpdate: (patch: Partial<RefractionAcuityEye>) => void;
}) {
  const showLineModifier = eye !== "ao";

  if (notation === "jaeger") {
    if (!showLineModifier) {
      return (
        <VisualAcuityCellInput
          value={value.value}
          onChange={(next) => onUpdate({ value: next })}
          kind="jaeger"
          className={eyeInputFocus(eye)}
        />
      );
    }
    return (
      <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-stretch sm:gap-0.5 md:gap-1">
        <div className="min-w-0 flex-1">
          <VisualAcuityCellInput
            value={value.value}
            onChange={(next) => onUpdate({ value: next })}
            kind="jaeger"
            className={eyeInputFocus(eye)}
          />
        </div>
        <VisualAcuityLineModifierPicker
          value={value.mod}
          onChange={(mod) => onUpdate({ mod })}
          compact
        />
      </div>
    );
  }

  return (
    <VisualAcuitySnellenCell
      snellen={value.value}
      modifier={value.mod}
      onSnellenChange={(next) => onUpdate({ value: next })}
      onModifierChange={(mod) => onUpdate({ mod })}
      showLineModifier={showLineModifier}
      inputClassName={eyeInputFocus(eye)}
    />
  );
}

/**
 * Acuidade visual compacta para refração objetiva/subjetiva/RX:
 * OD | OE | AO lado a lado (20/ ou J + sinais ±) — sem SC/CC/PH.
 */
export function RefractionAcuityFields({
  value,
  onChange,
  notationFieldName,
  title = "Acuidade visual",
  variant,
}: RefractionAcuityFieldsProps) {
  const VariantIcon = variant ? CLINICAL_DISTANCE_ICONS[variant] : null;
  const updateEye = (
    eye: ClinicalEye,
    patch: Partial<RefractionAcuityEye>,
  ) => {
    onChange({
      ...value,
      [eye]: { ...value[eye], ...patch },
    });
  };

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {VariantIcon ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <VariantIcon className="h-3.5 w-3.5" aria-hidden />
          </span>
        ) : null}
        <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
          {title}
        </p>
        <ClearFieldsButton
          onClear={() => onChange(emptyRefractionAcuity(value.notation))}
          aria-label={`Limpar ${title.toLowerCase()}`}
        />
        <div className="ml-auto">
          <VisualAcuityNotationPicker
            value={value.notation}
            onChange={(notation) => onChange({ ...value, notation })}
            name={notationFieldName}
          />
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-3 gap-1.5 sm:gap-2">
        {eyes.map((eye) => (
          <div
            key={eye}
            className={`min-w-0 rounded-md px-1 py-1.5 sm:px-1.5 sm:py-2 ${eyeRowTint(eye)}`}
          >
            <div className="mb-1.5 flex justify-center">
              <EyeBadge eye={eye} />
            </div>
            <EyeAcuityInput
              eye={eye}
              value={value[eye]}
              notation={value.notation}
              onUpdate={(patch) => updateEye(eye, patch)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
