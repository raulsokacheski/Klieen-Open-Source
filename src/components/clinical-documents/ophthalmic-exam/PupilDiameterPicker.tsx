"use client";

import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import { WheelPickerPopover } from "@/components/clinical-documents/WheelPickerPopover";
import {
  formatPupilDiameterMm,
  formatPupilDiameterWheelLabel,
  normalizePupilDiameterMm,
  PUPIL_DIAMETER_WHEEL_OPTIONS,
} from "@/lib/clinical-documents/types/ophthalmic-exam";
import { useCallback, useId, useRef, useState } from "react";

const cellInputClass =
  "w-full min-w-0 rounded border border-outline-variant/40 bg-surface-container-lowest px-2 py-1.5 text-center text-sm tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

const WHEEL_POPOVER_WIDTH_PX = 100;

type PupilDiameterPickerProps = {
  value: string;
  onChange: (value: string) => void;
};

export function PupilDiameterPicker({ value, onChange }: PupilDiameterPickerProps) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  const commitSelection = useCallback(
    (raw: string) => {
      const next = normalizePupilDiameterMm(raw);
      setDraft(next);
      onChange(next);
      setOpen(false);
    },
    [onChange],
  );

  const closePicker = useCallback(() => {
    commitSelection(draft);
  }, [commitSelection, draft]);

  const openPicker = () => {
    setDraft(value);
    setOpen(true);
  };

  const stepWheel = useCallback(
    (delta: -1 | 1) => {
      if (!open) {
        setDraft(value);
        setOpen(true);
      }
      const current = normalizePupilDiameterMm(open ? draft : value);
      const idx = PUPIL_DIAMETER_WHEEL_OPTIONS.indexOf(current);
      const base = idx >= 0 ? idx : 0;
      const nextIdx = Math.max(
        0,
        Math.min(PUPIL_DIAMETER_WHEEL_OPTIONS.length - 1, base + delta),
      );
      const next = PUPIL_DIAMETER_WHEEL_OPTIONS[nextIdx] ?? "";
      setDraft(next);
    },
    [draft, open, value],
  );

  const normalized = normalizePupilDiameterMm(open ? draft : value);
  const wheelValue = PUPIL_DIAMETER_WHEEL_OPTIONS.includes(normalized)
    ? normalized
    : "";
  const inputValue = open ? draft : formatPupilDiameterMm(value);

  return (
    <div ref={anchorRef} className="relative">
      <input
        type="text"
        inputMode="decimal"
        value={inputValue}
        className={`${cellInputClass} cursor-text`}
        onFocus={openPicker}
        onClick={openPicker}
        onChange={(e) => setDraft(e.target.value)}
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
          if (e.key === "Enter") {
            e.preventDefault();
            closePicker();
            return;
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setDraft(value);
            setOpen(false);
          }
        }}
      />
      <WheelPickerPopover
        open={open}
        anchorRef={anchorRef}
        onClose={closePicker}
        widthPx={WHEEL_POPOVER_WIDTH_PX}
        popoverId={popoverId}
        ariaLabel="Diâmetro pupilar em milímetros"
        title="Diâmetro pupilar"
      >
        <WheelPicker
          options={PUPIL_DIAMETER_WHEEL_OPTIONS}
          value={wheelValue}
          onValueChange={(next) =>
            setDraft(normalizePupilDiameterMm(next))
          }
          onSelect={(next) => commitSelection(next)}
          formatLabel={formatPupilDiameterWheelLabel}
        />
      </WheelPickerPopover>
    </div>
  );
}
