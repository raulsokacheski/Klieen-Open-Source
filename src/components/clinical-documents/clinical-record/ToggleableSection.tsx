"use client";

import { Loader2, Save } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";

type SectionAccent = "default" | "objective" | "subjective";

type ToggleableSectionProps = {
  title: string;
  /** Nome técnico do exame (ex.: Afinamento, Retinoscopia). */
  subtitle?: string;
  /** Rótulo curto no chip (ex.: Objetiva / Subjetiva). */
  kicker?: string;
  accent?: SectionAccent;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  children: React.ReactNode;
  className?: string;
  /** Quando true, oculta o toggle e não renderiza seções desativadas. */
  locked?: boolean;
  icon?: LucideIcon;
  onSave?: () => void;
  isSaving?: boolean;
  saveDisabled?: boolean;
  /** Limpa só os campos deste módulo. */
  onClear?: () => void;
  /** Âncora para menu lateral / scroll. */
  id?: string;
  /** Voltar/Avançar no final do módulo (mobile). */
  mobilePager?: React.ReactNode;
};

const ACCENT = {
  default: {
    header:
      "border-surface-container-highest bg-surface-bright",
    icon: "border-outline-variant bg-surface-container-low text-primary",
    kicker:
      "bg-surface-container text-on-surface-variant",
    shell: "border-surface-container-highest",
  },
  objective: {
    header:
      "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/40",
    icon: "border-slate-700 bg-slate-700 text-white dark:border-slate-500 dark:bg-slate-500",
    kicker:
      "bg-slate-700 text-white dark:bg-slate-500 dark:text-slate-950",
    shell: "border-slate-200 dark:border-slate-700",
  },
  subjective: {
    header:
      "border-primary/20 bg-primary/[0.07]",
    icon: "border-primary bg-primary text-on-primary",
    kicker: "bg-primary text-on-primary",
    shell: "border-primary/25",
  },
} as const;

export function ModuleSaveButton({
  onSave,
  isSaving = false,
  saveDisabled = false,
}: {
  onSave: () => void;
  isSaving?: boolean;
  saveDisabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onSave}
      disabled={isSaving || saveDisabled}
      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary shadow-[0_4px_14px_rgba(0,80,97,0.25)] transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isSaving ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <Save className="h-4 w-4" aria-hidden />
      )}
      Salvar módulo
    </button>
  );
}

export function SectionSaveFooter({
  onSave,
  isSaving,
  saveDisabled,
}: {
  onSave: () => void;
  isSaving?: boolean;
  saveDisabled?: boolean;
}) {
  return (
    <div className="mt-0 flex justify-start border-t border-surface-container-highest bg-surface-container-low/80 px-4 py-3 sm:px-8">
      <ModuleSaveButton onSave={onSave} isSaving={isSaving} saveDisabled={saveDisabled} />
    </div>
  );
}

function SectionHeading({
  title,
  subtitle,
  kicker,
  icon: Icon,
  accent,
}: {
  title: string;
  subtitle?: string;
  kicker?: string;
  icon?: LucideIcon;
  accent: SectionAccent;
}) {
  const tone = ACCENT[accent];
  return (
    <div className="flex min-w-0 items-center gap-3">
      {Icon ? (
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${tone.icon}`}
        >
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      ) : null}
      <div className="min-w-0">
        {kicker ? (
          <p
            className={`mb-1 inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${tone.kicker}`}
          >
            {kicker}
          </p>
        ) : null}
        <h2 className="text-base font-semibold uppercase tracking-wide text-on-surface">
          {title}
        </h2>
        {subtitle ? (
          <p className="text-xs font-medium tracking-wide text-on-surface-variant">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function SectionHeaderActions({
  title,
  enabled,
  locked,
  onEnabledChange,
  onClear,
}: {
  title: string;
  enabled: boolean;
  locked: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onClear?: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
      {onClear ? (
        <ClearFieldsButton
          onClear={onClear}
          label="Limpar módulo"
          aria-label={`Limpar módulo ${title}`}
        />
      ) : null}
      {locked ? null : (
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={`${enabled ? "Desativar" : "Ativar"} módulo ${title}`}
          onClick={() => onEnabledChange(!enabled)}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
            enabled
              ? "border-primary/30 bg-primary/10 text-primary"
              : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-outline"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              enabled ? "bg-primary" : "bg-outline"
            }`}
            aria-hidden
          />
          {enabled ? "Ativo" : "Inativo"}
        </button>
      )}
    </div>
  );
}

function sectionShellClass(
  enabled: boolean,
  className: string,
  accent: SectionAccent,
) {
  return [
    "relative min-w-0 w-full scroll-mt-28 overflow-hidden rounded-2xl border bg-surface-container-lowest shadow-sm lg:scroll-mt-24",
    ACCENT[accent].shell,
    enabled ? "" : "opacity-75",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Bloco da ficha com interruptor ativo/inativo (oculta campos e impressão quando inativo). */
export function ToggleableSection({
  title,
  subtitle,
  kicker,
  accent = "default",
  enabled,
  onEnabledChange,
  children,
  className = "",
  locked = false,
  icon,
  onSave,
  isSaving = false,
  saveDisabled = false,
  onClear,
  id,
  mobilePager = null,
}: ToggleableSectionProps) {
  if (locked && !enabled) return null;

  const saveFooter =
    onSave != null ? (
      <SectionSaveFooter onSave={onSave} isSaving={isSaving} saveDisabled={saveDisabled} />
    ) : null;

  const shell = `${sectionShellClass(enabled || locked, className, accent)} scroll-mt-24`;

  return (
    <section id={id} className={shell}>
      <div
        className={`flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-8 sm:py-6 ${ACCENT[accent].header}`}
      >
        <SectionHeading
          title={title}
          subtitle={subtitle}
          kicker={kicker}
          icon={icon}
          accent={accent}
        />
        <SectionHeaderActions
          title={title}
          enabled={enabled}
          locked={locked}
          onEnabledChange={onEnabledChange}
          onClear={onClear}
        />
      </div>
      {locked || enabled ? (
        <div className="px-4 py-4 sm:px-8 sm:py-8">{children}</div>
      ) : (
        <p className="px-4 py-4 text-xs text-on-surface-variant sm:px-8">
          Módulo desativado — não aparece na pré-visualização nem na impressão.
          Os dados preenchidos anteriormente são mantidos.
        </p>
      )}
      {saveFooter}
      {mobilePager}
    </section>
  );
}
