"use client";

export type ClinicalEye = "od" | "oe" | "ao";

const EYE_META: Record<
  ClinicalEye,
  { short: string; ariaLabel: string }
> = {
  od: { short: "OD", ariaLabel: "Olho direito" },
  oe: { short: "OE", ariaLabel: "Olho esquerdo" },
  ao: { short: "AO", ariaLabel: "Ambos os olhos" },
};

const badgeClass: Record<ClinicalEye, string> = {
  od: "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300/80 dark:bg-amber-950/55 dark:text-amber-100 dark:ring-amber-700/50",
  oe: "bg-primary/10 text-primary ring-1 ring-inset ring-primary/25",
  ao: "bg-sky-100 text-sky-800 ring-1 ring-inset ring-sky-300/80 dark:bg-sky-950/55 dark:text-sky-100 dark:ring-sky-700/50",
};

const rowTintClass: Record<ClinicalEye, string> = {
  od: "bg-amber-50/70 dark:bg-amber-950/25",
  oe: "bg-primary/[0.06]",
  ao: "bg-sky-50/80 dark:bg-sky-950/25",
};

const columnTintClass: Record<"od" | "oe", string> = {
  od: "bg-amber-50/50 dark:bg-amber-950/20",
  oe: "bg-primary/[0.05]",
};

const fieldShellClass: Record<"od" | "oe", string> = {
  od: "rounded-md border border-amber-200/90 bg-amber-50/40 p-2 dark:border-amber-700/40 dark:bg-amber-950/30",
  oe: "rounded-md border border-primary/20 bg-primary/[0.04] p-2",
};

/** Base input + focus ring tinted by eye (use instead of slate focus). */
const inputFocusClass: Record<ClinicalEye, string> = {
  od: "focus:border-amber-500 focus:ring-1 focus:ring-amber-400/70",
  oe: "focus:border-primary focus:ring-1 focus:ring-primary/40",
  ao: "focus:border-sky-500 focus:ring-1 focus:ring-sky-400/70",
};

const headerTextClass: Record<"od" | "oe", string> = {
  od: "text-amber-800 dark:text-amber-200",
  oe: "text-primary",
};

export function eyeShortLabel(eye: ClinicalEye): string {
  return EYE_META[eye].short;
}

export function eyeBadgeToneClass(eye: ClinicalEye): string {
  return badgeClass[eye];
}

export function eyeAriaLabel(eye: ClinicalEye): string {
  return EYE_META[eye].ariaLabel;
}

export function eyeRowTint(eye: ClinicalEye): string {
  return rowTintClass[eye];
}

export function eyeColumnTint(eye: "od" | "oe"): string {
  return columnTintClass[eye];
}

export function eyeFieldShell(eye: "od" | "oe"): string {
  return fieldShellClass[eye];
}

export function eyeInputFocus(eye: ClinicalEye): string {
  return inputFocusClass[eye];
}

export function eyeHeaderText(eye: "od" | "oe"): string {
  return headerTextClass[eye];
}

/** Standard editable cell/input classes with eye-colored focus. */
export function eyeEditableInputClass(eye: ClinicalEye, extra = ""): string {
  return [
    "w-full min-w-0 rounded-md border border-outline-variant bg-surface-container-lowest px-1.5 py-2 text-center text-sm tabular-nums outline-none md:px-2.5 md:py-2.5",
    eyeInputFocus(eye),
    extra,
  ]
    .filter(Boolean)
    .join(" ");
}

type EyeBadgeProps = {
  eye: ClinicalEye;
  className?: string;
  /** Compact chip for tight table rows */
  size?: "sm" | "md";
};

export function EyeBadge({ eye, className = "", size = "sm" }: EyeBadgeProps) {
  const meta = EYE_META[eye];
  const sizeClass =
    size === "md"
      ? "h-7 min-w-[2.25rem] px-2 text-xs"
      : "h-6 min-w-[1.875rem] px-1.5 text-[11px]";

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md font-bold tracking-wide ${badgeClass[eye]} ${sizeClass} ${className}`}
      aria-label={meta.ariaLabel}
      title={meta.ariaLabel}
    >
      {meta.short}
    </span>
  );
}

type EyeColumnHeaderProps = {
  eye: "od" | "oe";
  className?: string;
};

/** Centered column header with badge (for OD | OE grids). */
export function EyeColumnHeader({ eye, className = "" }: EyeColumnHeaderProps) {
  return (
    <div
      className={`flex items-center justify-center py-1 ${eyeColumnTint(eye)} ${className}`}
    >
      <EyeBadge eye={eye} size="md" />
    </div>
  );
}
