"use client";

import { useCallback, useId, useRef, useState } from "react";
import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import {
  useIsMobileWheelSheet,
  WheelPickerPopover,
} from "@/components/clinical-documents/WheelPickerPopover";
import {
  indexInWheelOptions,
  JAEGER_WHEEL_OPTIONS,
  normalizeJaegerInput,
  normalizeSnellenInput,
  snellenOptionLabel,
  snellenWheelOptions,
  stepWheelOption,
} from "@/lib/clinical-documents/format/visual-acuity-format";

const baseTriggerClass =
  "w-full min-w-0 rounded-md border border-outline-variant bg-surface-container-lowest px-1.5 py-2 text-center text-sm tabular-nums outline-none cursor-pointer md:px-2.5 md:py-2.5";

const defaultFocusClass =
  "focus:border-primary focus:ring-1 focus:ring-primary/40";

const WHEEL_POPOVER_WIDTH_PX = 120;

type PickerKind = "snellen" | "jaeger";

type VisualAcuityCellInputProps = {
  value: string;
  onChange: (value: string) => void;
  kind: PickerKind;
  /** PH: roleta com opção vazia (—). */
  allowEmpty?: boolean;
  placeholder?: string;
  className?: string;
};

export function VisualAcuityCellInput({
  value,
  onChange,
  kind,
  allowEmpty = false,
  placeholder,
  className = "",
}: VisualAcuityCellInputProps) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobileWheelSheet();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  const wheelOptions =
    kind === "jaeger"
      ? JAEGER_WHEEL_OPTIONS
      : snellenWheelOptions(allowEmpty);

  const normalize =
    kind === "jaeger" ? normalizeJaegerInput : normalizeSnellenInput;

  const formatLabel =
    kind === "jaeger"
      ? (o: string) => o
      : (o: string) => snellenOptionLabel(o);

  const commitSelection = useCallback(
    (raw: string) => {
      const next = normalize(raw);
      setDraft(next);
      onChange(next);
      setOpen(false);
    },
    [normalize, onChange],
  );

  /** Valor efetivo da roleta (vazio → 20/20 ou J1 quando não há opção "—"). */
  const wheelValueFor = useCallback(
    (raw: string) => {
      const idx = indexInWheelOptions(wheelOptions, raw);
      return wheelOptions[idx] ?? "";
    },
    [wheelOptions],
  );

  const closePicker = useCallback(() => {
    // Confirma o que a roleta mostra: draft vazio não pode gravar "" se a UI está em 20/20.
    const raw = normalize(draft) ? draft : wheelValueFor(draft);
    commitSelection(raw);
  }, [commitSelection, draft, normalize, wheelValueFor]);

  const openPicker = () => {
    setDraft(wheelValueFor(value));
    setOpen(true);
  };

  const applyDraft = useCallback(
    (next: string) => {
      setDraft(next);
      onChange(normalize(next));
    },
    [normalize, onChange],
  );

  const stepWheel = useCallback(
    (delta: -1 | 1) => {
      if (!open) {
        setDraft(wheelValueFor(value));
        setOpen(true);
      }
      const current = normalize(open ? draft : value) || wheelValueFor(value);
      const next = stepWheelOption(wheelOptions, current, delta);
      applyDraft(next);
    },
    [applyDraft, draft, normalize, open, value, wheelOptions, wheelValueFor],
  );

  const wheelValue = wheelValueFor(open ? draft : value);

  const displayRaw = open ? draft : value;
  const displayLabel = displayRaw
    ? formatLabel(normalize(displayRaw))
    : placeholder || "—";

  const triggerClass = `${baseTriggerClass} ${className || defaultFocusClass}`;

  return (
    <div ref={anchorRef} className="relative">
      {isMobile ? (
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
          className={`${triggerClass} ${
            displayRaw ? "text-on-surface" : "text-on-surface-variant/70"
          }`}
          onClick={openPicker}
        >
          {displayLabel}
        </button>
      ) : (
        <input
          type="text"
          value={displayRaw}
          placeholder={placeholder}
          className={triggerClass}
          onFocus={openPicker}
          onClick={openPicker}
          onChange={(e) => applyDraft(e.target.value)}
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
      )}
      <WheelPickerPopover
        open={open}
        anchorRef={anchorRef}
        onClose={closePicker}
        widthPx={WHEEL_POPOVER_WIDTH_PX}
        popoverId={popoverId}
        title={kind === "jaeger" ? "Acuidade (Jaeger)" : "Acuidade visual"}
        ariaLabel={kind === "jaeger" ? "Selecionar Jaeger" : "Selecionar Snellen"}
        manualEntry={
          isMobile
            ? {
                value: open ? draft : value,
                onChange: applyDraft,
                inputMode: "text",
                placeholder: kind === "jaeger" ? "Ex.: J3" : "Ex.: 20/20",
              }
            : undefined
        }
      >
        <WheelPicker
          options={wheelOptions}
          value={wheelValue}
          onValueChange={(next) => applyDraft(normalize(next))}
          onSelect={(next) => commitSelection(next)}
          formatLabel={formatLabel}
        />
      </WheelPickerPopover>
    </div>
  );
}
