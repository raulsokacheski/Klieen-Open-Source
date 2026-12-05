"use client";

import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import { WheelPickerPopover } from "@/components/clinical-documents/WheelPickerPopover";
import {
  indexInWheelOptions,
  LINE_MODIFIER_OPTIONS,
  lineModifierOptionLabel,
  normalizeLineModifier,
  stepWheelOption,
} from "@/lib/clinical-documents/format/visual-acuity-format";
import { useCallback, useId, useRef, useState } from "react";

const inputClass =
  "w-full min-w-0 rounded-md border border-outline-variant bg-surface-container-lowest px-1 py-2 text-center text-sm tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 md:py-2.5";

const WHEEL_POPOVER_WIDTH_PX = 72;

type VisualAcuityLineModifierPickerProps = {
  value: string;
  onChange: (value: string) => void;
  /** Em coluna estreita (mobile): largura total abaixo do Snellen. */
  compact?: boolean;
};

export function VisualAcuityLineModifierPicker({
  value,
  onChange,
  compact = false,
}: VisualAcuityLineModifierPickerProps) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => normalizeLineModifier(value));

  const wheelOptions = [...LINE_MODIFIER_OPTIONS];
  const wheelIndex = indexInWheelOptions(
    wheelOptions,
    normalizeLineModifier(open ? draft : value),
  );
  const wheelValue = wheelOptions[wheelIndex] ?? "";

  const commitSelection = useCallback(
    (raw: string) => {
      const next = normalizeLineModifier(raw);
      setDraft(next);
      onChange(next);
      setOpen(false);
    },
    [onChange],
  );

  const closePicker = useCallback(() => {
    commitSelection(draft);
  }, [commitSelection, draft]);

  const stepWheel = useCallback(
    (delta: -1 | 1) => {
      if (!open) {
        setDraft(normalizeLineModifier(value));
        setOpen(true);
      }
      const current = normalizeLineModifier(open ? draft : value);
      const next = stepWheelOption(wheelOptions, current, delta);
      setDraft(normalizeLineModifier(next));
    },
    [draft, open, value, wheelOptions],
  );

  const display = normalizeLineModifier(open ? draft : value);
  const displayLabel = display ? lineModifierOptionLabel(display) : "—";

  return (
    <div
      ref={anchorRef}
      className={`relative shrink-0 ${
        compact ? "w-full sm:w-11 md:w-12" : "w-11 sm:w-12 md:w-14"
      }`}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        className={`${inputClass} cursor-pointer text-on-surface`}
        onClick={() => {
          setDraft(normalizeLineModifier(value));
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            stepWheel(-1);
            return;
          }
          if (e.key === "ArrowDown") {
            e.preventDefault();
            stepWheel(1);
            return;
          }
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (open) closePicker();
            else {
              setDraft(normalizeLineModifier(value));
              setOpen(true);
            }
            return;
          }
          if (e.key === "Escape" && open) {
            e.preventDefault();
            setDraft(normalizeLineModifier(value));
            setOpen(false);
          }
        }}
      >
        {displayLabel}
      </button>
      <WheelPickerPopover
        open={open}
        anchorRef={anchorRef}
        onClose={closePicker}
        widthPx={WHEEL_POPOVER_WIDTH_PX}
        popoverId={popoverId}
        ariaLabel="Modificador de linha"
        title="Modificador"
        manualEntry={{
          value: normalizeLineModifier(open ? draft : value),
          onChange: (raw) => setDraft(normalizeLineModifier(raw)),
          inputMode: "text",
          placeholder: "Ex.: +2",
        }}
      >
        <WheelPicker
          options={wheelOptions}
          value={wheelValue}
          onValueChange={(next) =>
            setDraft(normalizeLineModifier(next))
          }
          onSelect={(next) => commitSelection(next)}
          formatLabel={lineModifierOptionLabel}
        />
      </WheelPickerPopover>
    </div>
  );
}
