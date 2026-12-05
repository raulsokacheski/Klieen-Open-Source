"use client";

import { VisualAcuityCellInput } from "@/components/clinical-documents/VisualAcuityCellInput";
import { VisualAcuityLineModifierPicker } from "@/components/clinical-documents/VisualAcuityLineModifierPicker";
import { splitSnellenAndModifier } from "@/lib/clinical-documents/format/visual-acuity-format";

type VisualAcuitySnellenCellProps = {
  snellen: string;
  modifier: string;
  onSnellenChange: (value: string) => void;
  onModifierChange: (value: string) => void;
  allowEmpty?: boolean;
  placeholder?: string;
  /** SC/CC: roleta −5…+5; PH: omitir */
  showLineModifier?: boolean;
  inputClassName?: string;
};

export function VisualAcuitySnellenCell({
  snellen,
  modifier,
  onSnellenChange,
  onModifierChange,
  allowEmpty = false,
  placeholder,
  showLineModifier = false,
  inputClassName = "",
}: VisualAcuitySnellenCellProps) {
  const handleSnellenChange = (raw: string) => {
    if (!showLineModifier) {
      onSnellenChange(raw);
      return;
    }
    const { base, mod } = splitSnellenAndModifier(raw);
    onSnellenChange(base);
    if (mod) onModifierChange(mod);
  };

  return (
    <div
      className={`flex min-w-0 ${
        showLineModifier
          ? "flex-col gap-0.5 sm:flex-row sm:items-stretch sm:gap-0.5 md:gap-1"
          : "items-stretch"
      }`}
    >
      <div className="min-w-0 flex-1">
        <VisualAcuityCellInput
          value={snellen}
          onChange={handleSnellenChange}
          kind="snellen"
          allowEmpty={allowEmpty}
          placeholder={placeholder}
          className={inputClassName}
        />
      </div>
      {showLineModifier ? (
        <VisualAcuityLineModifierPicker
          value={modifier}
          onChange={onModifierChange}
          compact
        />
      ) : null}
    </div>
  );
}
