"use client";

import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import { WheelPickerPopover } from "@/components/clinical-documents/WheelPickerPopover";
import { eyeInputFocus, type ClinicalEye } from "@/components/clinical-documents/eye-ui";
import { useCallback, useId, useMemo, useRef, useState } from "react";

const cellInputClass =
  "w-full min-w-0 rounded border border-outline-variant/40 bg-surface-container-lowest px-2 py-1.5 text-center text-sm outline-none";

type ExamFindingCellPickerProps = {
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  title: string;
  /** Tinta OD/OE no foco do campo. */
  eye?: ClinicalEye;
  widthPx?: number;
};

/**
 * Roleta de achados clínicos (mesmo padrão dos reflexos pupilares):
 * opções rápidas + digitação livre via “Digitar valor” no mobile.
 */
export function ExamFindingCellPicker({
  value,
  onChange,
  options,
  title,
  eye,
  widthPx = 168,
}: ExamFindingCellPickerProps) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  const wheelOptions = useMemo(() => [...options], [options]);

  const commitSelection = useCallback(
    (raw: string) => {
      const next = raw.trim();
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
      const current = (open ? draft : value).trim();
      const idx = wheelOptions.indexOf(current);
      const base = idx >= 0 ? idx : 0;
      const nextIdx = Math.max(
        0,
        Math.min(wheelOptions.length - 1, base + delta),
      );
      setDraft(wheelOptions[nextIdx] ?? "");
    },
    [draft, open, value, wheelOptions],
  );

  const active = (open ? draft : value).trim();
  const wheelValue = wheelOptions.includes(active) ? active : "";
  const focusClass = eye
    ? eyeInputFocus(eye)
    : "focus:border-primary focus:ring-1 focus:ring-primary/40";

  return (
    <div ref={anchorRef} className="relative">
      <input
        type="text"
        value={open ? draft : value}
        className={`${cellInputClass} cursor-pointer ${focusClass}`}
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
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={title}
      />
      <WheelPickerPopover
        open={open}
        anchorRef={anchorRef}
        onClose={closePicker}
        widthPx={widthPx}
        popoverId={popoverId}
        ariaLabel={title}
        title={title}
        onArrowUp={() => stepWheel(-1)}
        onArrowDown={() => stepWheel(1)}
        onEnter={closePicker}
        manualEntry={{
          value: draft,
          onChange: setDraft,
          inputMode: "text",
          placeholder: "Digitar achado…",
        }}
      >
        <WheelPicker
          options={wheelOptions}
          value={wheelValue}
          onValueChange={(next) => setDraft(next)}
          onSelect={(next) => commitSelection(next)}
          formatLabel={(option) => option || "—"}
        />
      </WheelPickerPopover>
    </div>
  );
}
