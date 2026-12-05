"use client";

import { CLINICAL_DISTANCE_ICONS } from "@/components/clinical-documents/clinical-record/clinical-record-section-icons";
import { BrushCleaning } from "lucide-react";

type ClearFieldsButtonProps = {
  onClear: () => void;
  "aria-label"?: string;
  /** Texto visível (padrão: Limpar). */
  label?: string;
  /** Cabeçalho escuro (ex.: submódulos do exame oftalmológico). */
  variant?: "default" | "onDark";
};

/** Limpa um bloco de campos sem afetar o restante da ficha. */
export function ClearFieldsButton({
  onClear,
  "aria-label": ariaLabel = "Limpar campos",
  label = "Limpar",
  variant = "default",
}: ClearFieldsButtonProps) {
  const tone =
    variant === "onDark"
      ? "border-surface/30 bg-surface/10 text-surface/90 hover:border-error/50 hover:bg-error/20 hover:text-surface"
      : "border-outline-variant/70 bg-surface-container-low text-on-surface-variant hover:border-error/40 hover:bg-error/5 hover:text-error";

  return (
    <button
      type="button"
      onClick={onClear}
      aria-label={ariaLabel}
      className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${tone}`}
    >
      <BrushCleaning className="h-3.5 w-3.5" aria-hidden />
      {label}
    </button>
  );
}

type DegreeFieldsHeaderProps = {
  title: string;
  onClear: () => void;
  /** Ícone alinhado à acuidade (longe/perto). */
  distance?: "far" | "near";
  subtitle?: string;
};

/** Título de subseção de grau + ação Limpar à direita. */
export function DegreeFieldsHeader({
  title,
  onClear,
  distance,
  subtitle,
}: DegreeFieldsHeaderProps) {
  const Icon = distance ? CLINICAL_DISTANCE_ICONS[distance] : null;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        {Icon ? (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
        <p className="min-w-0 flex-1 text-sm font-semibold tracking-wide text-on-surface">
          {title}
        </p>
        <ClearFieldsButton
          onClear={onClear}
          aria-label={`Limpar ${title.toLowerCase()}`}
        />
      </div>
      {subtitle ? (
        <p
          className={`text-[11px] leading-snug text-on-surface-variant ${
            Icon ? "pl-10" : ""
          }`}
        >
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}
