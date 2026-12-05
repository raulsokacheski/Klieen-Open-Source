"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import {
  useIsMobileWheelSheet,
  WheelPickerPopover,
} from "@/components/clinical-documents/WheelPickerPopover";
import {
  axisWheelOptions,
  CLINICAL_UNCERTAIN_MARK,
  formatAxisDisplay,
  formatAxisFocusedDisplay,
  formatAxisWheelLabel,
  hasUncertainMark,
  indexInAxisWheelOptions,
  joinUncertainMark,
  normalizeAxis,
  sanitizeAxisWhileTyping,
  stepAxisValue,
  toggleUncertainMark,
} from "@/lib/clinical-documents/format/prescription-format";
import { useCallback, useId, useMemo, useRef, useState } from "react";

const defaultInputClass =
  "min-w-0 flex-1 rounded-md border border-outline-variant bg-surface-container-lowest px-1.5 py-2 text-center text-sm tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 md:px-2.5 md:py-2.5";

const arrowBtnClass =
  "flex h-1/2 w-6 shrink-0 items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 sm:w-7 md:w-8";

const WHEEL_POPOVER_WIDTH_PX = 96;

type RxAxisInputProps = {
  value: string;
  onChange: (value: string) => void;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  placeholder?: string;
  readOnly?: boolean;
  readOnlyClass?: string;
  inputClass?: string;
  title?: string;
  invalid?: boolean;
  /** Objetiva/afinamento: aceita ? e notas curtas além do eixo em graus. */
  allowClinicalNotes?: boolean;
};

export function RxAxisInput({
  value,
  onChange,
  focused,
  onFocus,
  onBlur,
  placeholder,
  readOnly = false,
  readOnlyClass,
  inputClass = defaultInputClass,
  title,
  invalid = false,
  allowClinicalNotes = false,
}: RxAxisInputProps) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobileWheelSheet();
  const [wheelOpen, setWheelOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const axisOptions = useMemo(() => axisWheelOptions(), []);

  const defaultDraft = useCallback((stored: string) => stored.trim(), []);

  const displayValue =
    focused || wheelOpen
      ? formatAxisFocusedDisplay(draft, allowClinicalNotes)
      : formatAxisDisplay(value);

  const commitSelection = useCallback(
    (raw: string) => {
      const next = normalizeAxis(raw, allowClinicalNotes);
      setDraft(next);
      onChange(next);
      setWheelOpen(false);
      onBlur();
    },
    [allowClinicalNotes, onChange, onBlur],
  );

  const closeWheel = useCallback(() => {
    commitSelection(draft);
  }, [commitSelection, draft]);

  const openWheel = () => {
    setDraft(defaultDraft(value));
    setWheelOpen(true);
    onFocus();
    if (!isMobile) {
      window.requestAnimationFrame(() => {
        inputRef.current?.select();
      });
    }
  };

  const handleChange = (raw: string) => {
    const sanitized = sanitizeAxisWhileTyping(raw, allowClinicalNotes);
    setDraft(sanitized);
    onChange(sanitized);
  };

  const handleBlur = (raw: string) => {
    if (wheelOpen) return;
    onChange(normalizeAxis(raw, allowClinicalNotes));
    onBlur();
  };

  const handleStep = (direction: 1 | -1) => {
    onChange(stepAxisValue(value, direction));
  };

  const stepWheel = useCallback(
    (delta: -1 | 1) => {
      if (!wheelOpen) {
        setDraft(defaultDraft(value));
        setWheelOpen(true);
        onFocus();
      }
      const current = normalizeAxis(
        wheelOpen ? draft : value,
        allowClinicalNotes,
      );
      const idx = indexInAxisWheelOptions(current || "0", axisOptions);
      const nextIdx = Math.max(
        0,
        Math.min(axisOptions.length - 1, idx + delta),
      );
      const next = axisOptions[nextIdx] ?? "0";
      const combined = joinUncertainMark(next, hasUncertainMark(draft));
      const normalized = normalizeAxis(combined, allowClinicalNotes);
      setDraft(normalized);
      onChange(normalized);
    },
    [
      allowClinicalNotes,
      axisOptions,
      defaultDraft,
      draft,
      onChange,
      onFocus,
      value,
      wheelOpen,
    ],
  );

  // Roda centrada em 0º quando vazio — sem preencher o input.
  const wheelValue =
    axisOptions[
      indexInAxisWheelOptions(
        normalizeAxis(wheelOpen ? draft : value, allowClinicalNotes) || "0",
        axisOptions,
      )
    ] ?? "0";

  if (readOnly) {
    return (
      <input
        type="text"
        readOnly
        tabIndex={-1}
        value={formatAxisDisplay(value)}
        className={readOnlyClass ?? inputClass}
        title={title}
      />
    );
  }

  const invalidClass = invalid
    ? "border-amber-500 bg-amber-50 focus:border-amber-600 focus:ring-amber-500"
    : "";

  return (
    <div ref={anchorRef} className="flex w-full min-w-0 items-stretch gap-0.5">
      {isMobile ? (
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={wheelOpen}
          aria-label="Eixo em graus"
          aria-invalid={invalid || undefined}
          title={title}
          className={`${inputClass} cursor-pointer ${invalidClass} ${
            displayValue ? "text-on-surface" : "text-on-surface-variant/70"
          }`}
          onClick={openWheel}
        >
          {displayValue || placeholder || "—"}
        </button>
      ) : (
        <input
          ref={inputRef}
          type="text"
          inputMode={allowClinicalNotes ? "text" : "numeric"}
          value={displayValue}
          placeholder={
            placeholder ?? (allowClinicalNotes ? "Ex.: 180 ou ?" : undefined)
          }
          onFocus={() => {
            setDraft(value);
            if (allowClinicalNotes) {
              onFocus();
              return;
            }
            openWheel();
          }}
          onClick={allowClinicalNotes ? undefined : openWheel}
          onDoubleClick={allowClinicalNotes ? openWheel : undefined}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={(e) => handleBlur(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              if (wheelOpen) stepWheel(-1);
              else handleStep(1);
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (wheelOpen) stepWheel(1);
              else handleStep(-1);
              return;
            }
            if (e.key === "Enter" && wheelOpen) {
              e.preventDefault();
              closeWheel();
              return;
            }
            if (e.key === "Escape" && wheelOpen) {
              e.preventDefault();
              setDraft(value);
              setWheelOpen(false);
            }
          }}
          className={`${inputClass} ${allowClinicalNotes ? "" : "cursor-pointer"} ${invalidClass}`}
          aria-invalid={invalid || undefined}
          title={
            title ??
            (allowClinicalNotes
              ? "Digite o eixo, ? ou nota curta — duplo clique para roleta"
              : undefined)
          }
        />
      )}
      <div
        className={`flex w-6 shrink-0 flex-col overflow-hidden rounded-md border bg-surface-container-lowest sm:w-7 md:w-8 ${
          invalid ? "border-amber-500" : "border-outline-variant"
        }`}
      >
        <button
          type="button"
          aria-label="Aumentar 1º"
          className={`${arrowBtnClass} border-b border-outline-variant/40`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleStep(1)}
        >
          <ChevronUp className="h-3.5 w-3.5" strokeWidth={2.5} />
        </button>
        <button
          type="button"
          aria-label="Diminuir 1º"
          className={arrowBtnClass}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleStep(-1)}
        >
          <ChevronDown className="h-3.5 w-3.5" strokeWidth={2.5} />
        </button>
      </div>
      <WheelPickerPopover
        open={wheelOpen}
        anchorRef={anchorRef}
        onClose={closeWheel}
        widthPx={WHEEL_POPOVER_WIDTH_PX}
        popoverId={popoverId}
        ariaLabel="Eixo em graus"
        title="Eixo"
        manualEntry={
          isMobile
            ? {
                value: formatAxisFocusedDisplay(draft, allowClinicalNotes),
                onChange: (raw) => {
                  handleChange(raw);
                },
                inputMode: allowClinicalNotes ? "text" : "numeric",
                placeholder: allowClinicalNotes ? "Ex.: 180 ou ?" : "Ex.: 180",
              }
            : undefined
        }
        quickChoices={
          isMobile && allowClinicalNotes
            ? [{ value: CLINICAL_UNCERTAIN_MARK, label: "+ ?" }]
            : undefined
        }
        onQuickChoice={
          allowClinicalNotes
            ? () => {
                const toggled = toggleUncertainMark(draft || value);
                setDraft(toggled);
                onChange(toggled);
              }
            : undefined
        }
        selectedQuickValue={
          allowClinicalNotes && hasUncertainMark(draft || value)
            ? CLINICAL_UNCERTAIN_MARK
            : undefined
        }
      >
        <WheelPicker
          options={axisOptions}
          value={wheelValue}
          onValueChange={(next) => {
            const combined = joinUncertainMark(next, hasUncertainMark(draft));
            const normalized = normalizeAxis(combined, allowClinicalNotes);
            setDraft(normalized);
            onChange(normalized);
          }}
          onSelect={(next) => {
            commitSelection(joinUncertainMark(next, hasUncertainMark(draft)));
          }}
          formatLabel={formatAxisWheelLabel}
        />
      </WheelPickerPopover>
    </div>
  );
}
