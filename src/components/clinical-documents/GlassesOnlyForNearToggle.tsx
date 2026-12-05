"use client";

import { BookOpen, Check } from "lucide-react";

type GlassesOnlyForNearToggleProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

/** Toggle em card para “óculos somente para perto”. */
export function GlassesOnlyForNearToggle({
  checked,
  onCheckedChange,
  disabled = false,
  className = "",
}: GlassesOnlyForNearToggleProps) {
  return (
    <label
      className={[
        "group relative grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 overflow-hidden rounded-2xl border px-3.5 py-3 transition-all",
        checked
          ? "border-primary/40 bg-primary/8 shadow-sm shadow-primary/10"
          : "border-outline-variant/60 bg-surface-container-lowest hover:border-outline hover:bg-surface-container-low/80",
        disabled ? "cursor-not-allowed opacity-60" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          if (disabled) return;
          onCheckedChange(e.target.checked);
        }}
        className="peer sr-only"
      />

      {/* Altura alinhada à linha do título (h-7) */}
      <span className="flex h-7 items-center justify-center" aria-hidden>
        <span
          className={[
            "flex h-5 w-5 items-center justify-center rounded-md border-2 transition-all",
            checked
              ? "border-primary bg-primary text-on-primary"
              : "border-outline-variant bg-surface-container-lowest text-transparent group-hover:border-outline",
          ].join(" ")}
        >
          <Check
            className={`h-3.5 w-3.5 transition-transform ${
              checked ? "scale-100" : "scale-75"
            }`}
            strokeWidth={3}
          />
        </span>
      </span>

      <span className="flex h-7 min-w-0 items-center gap-2">
        <span
          className={[
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors",
            checked
              ? "bg-primary/15 text-primary"
              : "bg-surface-container text-on-surface-variant",
          ].join(" ")}
          aria-hidden
        >
          <BookOpen className="h-3.5 w-3.5" />
        </span>
        <span
          className={`truncate text-sm font-semibold leading-none ${
            checked ? "text-primary" : "text-on-surface"
          }`}
        >
          Óculos somente para perto
        </span>
      </span>

      <span className="col-start-2 text-xs leading-snug text-on-surface-variant">
        O grau de longe não aparece na receita impressa
      </span>
    </label>
  );
}
