"use client";

import type { IsntRuleAnswer } from "@/lib/clinical-documents/types/ophthalmic-exam";

const chipClass =
  "cursor-pointer rounded-md border px-3 py-1.5 text-center text-sm font-medium transition-colors";

type IsntRuleToggleProps = {
  value: IsntRuleAnswer;
  onChange: (value: IsntRuleAnswer) => void;
};

export function IsntRuleToggle({ value, onChange }: IsntRuleToggleProps) {
  const select = (next: IsntRuleAnswer) => {
    onChange(value === next ? "" : next);
  };

  return (
    <div className="flex justify-center gap-1.5">
      <button
        type="button"
        className={`${chipClass} ${
          value === "sim"
            ? "border-on-surface bg-on-surface text-surface"
            : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
        }`}
        onClick={() => select("sim")}
      >
        Sim
      </button>
      <button
        type="button"
        className={`${chipClass} ${
          value === "nao"
            ? "border-on-surface bg-on-surface text-surface"
            : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
        }`}
        onClick={() => select("nao")}
      >
        Não
      </button>
    </div>
  );
}
