"use client";

import type { OphthalmicExamSectionId } from "@/lib/clinical-documents/types/ophthalmic-exam";
import { OPHTHALMIC_EXAM_SECTION_ICONS } from "@/components/clinical-documents/ophthalmic-exam/ophthalmic-exam-section-icons";
import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";

type ToggleableExamBlockProps = {
  title: string;
  italic?: boolean;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  children: React.ReactNode;
  hint?: string;
  locked?: boolean;
  sectionId?: OphthalmicExamSectionId;
  onClear?: () => void;
};

function BlockTitle({
  title,
  italic,
  sectionId,
}: {
  title: string;
  italic: boolean;
  sectionId?: OphthalmicExamSectionId;
}) {
  const Icon = sectionId ? OPHTHALMIC_EXAM_SECTION_ICONS[sectionId] : undefined;

  return (
    <p
      className={`flex flex-1 items-center justify-center gap-1.5 text-xs font-bold tracking-wide text-surface ${
        italic ? "italic" : "uppercase"
      }`}
    >
      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0 text-surface/90" aria-hidden /> : null}
      <span>{title}</span>
    </p>
  );
}

export function ToggleableExamBlock({
  title,
  italic = false,
  enabled,
  onEnabledChange,
  children,
  hint,
  locked = false,
  sectionId,
  onClear,
}: ToggleableExamBlockProps) {
  if (locked && !enabled) return null;

  if (locked) {
    return (
      <div className="overflow-hidden rounded-lg border border-outline-variant/40">
        <div className="flex items-center justify-between gap-2 rounded-t-lg bg-on-surface px-2 py-1.5">
          <BlockTitle title={title} italic={italic} sectionId={sectionId} />
          {onClear ? (
            <ClearFieldsButton
              onClear={onClear}
              aria-label={`Limpar ${title}`}
              variant="onDark"
            />
          ) : null}
        </div>
        {children}
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-lg border border-outline-variant/40 transition-opacity ${
        enabled ? "" : "opacity-75"
      }`}
    >
      <div className="flex items-center justify-between gap-2 rounded-t-lg bg-on-surface px-2 py-1.5">
        <BlockTitle title={title} italic={italic} sectionId={sectionId} />
        <div className="flex shrink-0 items-center gap-1.5">
          {onClear ? (
            <ClearFieldsButton
              onClear={onClear}
              aria-label={`Limpar ${title}`}
              variant="onDark"
            />
          ) : null}
          <label className="flex cursor-pointer items-center gap-1.5">
            <span className="text-[10px] font-medium text-surface/80">
              {enabled ? "On" : "Off"}
            </span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => onEnabledChange(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer rounded border-surface/40"
              aria-label={`${enabled ? "Desativar" : "Ativar"} ${title}`}
            />
          </label>
        </div>
      </div>
      {enabled ? (
        children
      ) : (
        <p className="bg-surface-container-lowest px-2 py-2 text-[10px] text-on-surface-variant">
          {hint ?? "Submódulo inativo na ficha e na impressão."}
        </p>
      )}
    </div>
  );
}
