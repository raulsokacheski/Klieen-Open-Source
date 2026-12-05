"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import {
  useIsMobileWheelSheet,
  WheelPickerPopover,
} from "@/components/clinical-documents/WheelPickerPopover";
import {
  CLINICAL_UNCERTAIN_MARK,
  diopterWheelOptions,
  formatCylindricalDisplay,
  formatDiopterFocusedDisplay,
  formatDiopterWheelLabel,
  formatSphericalDisplay,
  hasUncertainMark,
  indexInDiopterWheelOptions,
  joinUncertainMark,
  normalizeAdd,
  normalizeCylindrical,
  normalizeSpherical,
  sanitizeDiopterWhileTyping,
  stepDiopterValue,
  toggleDiopterSign,
  toggleUncertainMark,
  type DiopterInputMode,
} from "@/lib/clinical-documents/format/prescription-format";
import { useCallback, useId, useMemo, useRef, useState } from "react";

const defaultInputClass =
  "min-w-0 flex-1 rounded-md border border-outline-variant bg-surface-container-lowest px-1.5 py-2 text-center text-sm tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 md:px-2.5 md:py-2.5";

const arrowBtnClass =
  "flex h-1/2 w-6 shrink-0 items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 sm:w-7 md:w-8";

const WHEEL_POPOVER_WIDTH_PX = 112;

type RxDiopterInputProps = {
  value: string;
  onChange: (value: string) => void;
  mode: DiopterInputMode;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  placeholder?: string;
  readOnly?: boolean;
  readOnlyClass?: string;
  inputClass?: string;
  title?: string;
  /** Objetiva/afinamento: aceita ? e notas curtas além da dioptria. */
  allowClinicalNotes?: boolean;
};

function normalizeForMode(
  mode: DiopterInputMode,
  raw: string,
  allowClinicalNotes: boolean,
): string {
  if (mode === "cylindrical") {
    return normalizeCylindrical(raw, allowClinicalNotes);
  }
  if (mode === "add") return normalizeAdd(raw, allowClinicalNotes);
  return normalizeSpherical(raw, allowClinicalNotes);
}

function formatDisplayForMode(
  mode: DiopterInputMode,
  stored: string,
): string {
  if (mode === "cylindrical") return formatCylindricalDisplay(stored);
  return formatSphericalDisplay(stored);
}

function ariaLabelForMode(mode: DiopterInputMode): string {
  if (mode === "cylindrical") return "Cilíndrico";
  if (mode === "add") return "ADD (adição)";
  return "Esférico";
}

export function RxDiopterInput({
  value,
  onChange,
  mode,
  focused,
  onFocus,
  onBlur,
  placeholder,
  readOnly = false,
  readOnlyClass,
  inputClass = defaultInputClass,
  title,
  allowClinicalNotes = false,
}: RxDiopterInputProps) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobileWheelSheet();
  const [wheelOpen, setWheelOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  const wheelOptions = useMemo(() => diopterWheelOptions(mode), [mode]);

  const normalize = useCallback(
    (raw: string) => normalizeForMode(mode, raw, allowClinicalNotes),
    [allowClinicalNotes, mode],
  );

  /** Digitação livre no desktop; roleta só quando aberta (mobile / duplo clique). */
  const displayValue =
    focused || wheelOpen
      ? formatDiopterFocusedDisplay(draft)
      : formatDisplayForMode(mode, value);

  const commitSelection = useCallback(
    (raw: string) => {
      const next = raw ? normalize(raw) : "";
      setDraft(next);
      onChange(next);
      setWheelOpen(false);
      onBlur();
    },
    [normalize, onChange, onBlur],
  );

  const closeWheel = useCallback(() => {
    commitSelection(draft);
  }, [commitSelection, draft]);

  /** Mantém o valor atual; se vazio, o input fica em branco para digitar. */
  const draftFromStored = useCallback((stored: string) => stored.trim(), []);

  const openWheel = () => {
    setDraft(draftFromStored(value));
    setWheelOpen(true);
    onFocus();
    if (!isMobile) {
      window.requestAnimationFrame(() => {
        inputRef.current?.select();
      });
    }
  };

  const handleChange = (raw: string) => {
    const soft = sanitizeDiopterWhileTyping(raw, allowClinicalNotes);
    setDraft(soft);
    onChange(soft);
  };

  const handleBlur = (raw: string) => {
    if (wheelOpen) return;
    const next = normalize(raw);
    setDraft(next);
    onChange(next);
    onBlur();
  };

  const handleStep = (direction: 1 | -1) => {
    const next = stepDiopterValue(value, direction, mode);
    setDraft(next);
    onChange(next);
  };

  const stepWheel = useCallback(
    (delta: -1 | 1) => {
      if (!wheelOpen) {
        setDraft(draftFromStored(value));
        setWheelOpen(true);
        onFocus();
      }
      const current = normalize(wheelOpen ? draft : value);
      const idx = indexInDiopterWheelOptions(wheelOptions, current, mode);
      const base = idx >= 0 ? idx : 0;
      const nextIdx = Math.max(
        0,
        Math.min(wheelOptions.length - 1, base + delta),
      );
      const next = wheelOptions[nextIdx] ?? "";
      const combined = joinUncertainMark(next, hasUncertainMark(draft));
      const normalized = combined ? normalize(combined) : "";
      setDraft(normalized);
      onChange(normalized);
    },
    [
      draft,
      draftFromStored,
      mode,
      normalize,
      onChange,
      onFocus,
      value,
      wheelOpen,
      wheelOptions,
    ],
  );

  const wheelValue =
    wheelOptions[
      indexInDiopterWheelOptions(
        wheelOptions,
        normalize(wheelOpen ? draft : value),
        mode,
      )
    ] ?? "";

  if (readOnly) {
    return (
      <input
        type="text"
        readOnly
        tabIndex={-1}
        value={formatDisplayForMode(mode, value)}
        className={readOnlyClass ?? inputClass}
        title={title}
      />
    );
  }

  return (
    <div ref={anchorRef} className="flex w-full min-w-0 items-stretch gap-0.5">
      {isMobile ? (
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={wheelOpen}
          aria-label={ariaLabelForMode(mode)}
          title={title}
          className={`${inputClass} cursor-pointer ${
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
          inputMode={allowClinicalNotes ? "text" : "decimal"}
          autoComplete="off"
          value={displayValue}
          placeholder={
            placeholder ??
            (allowClinicalNotes ? "Ex.: -1,00 ou -1,00?" : "Ex.: +0,50")
          }
          onFocus={() => {
            setDraft(value);
            onFocus();
          }}
          onDoubleClick={openWheel}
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
          className={inputClass}
          title={
            title ??
            (allowClinicalNotes
              ? "Digite o valor, ? ou nota curta — duplo clique para roleta"
              : "Digite o valor (ex.: +0,50) ou duplo clique para roleta")
          }
        />
      )}
      <div className="flex w-6 shrink-0 flex-col overflow-hidden rounded-md border border-outline-variant bg-surface-container-lowest sm:w-7 md:w-8">
        <button
          type="button"
          aria-label="Aumentar 0,25"
          className={`${arrowBtnClass} border-b border-outline-variant/40`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleStep(1)}
        >
          <ChevronUp className="h-3.5 w-3.5" strokeWidth={2.5} />
        </button>
        <button
          type="button"
          aria-label="Diminuir 0,25"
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
        ariaLabel={ariaLabelForMode(mode)}
        title={ariaLabelForMode(mode)}
        manualEntry={
          isMobile
            ? {
                value: formatDiopterFocusedDisplay(draft),
                onChange: (raw) => {
                  handleChange(raw);
                },
                inputMode: allowClinicalNotes ? "text" : "decimal",
                placeholder: allowClinicalNotes
                  ? "Ex.: -1,00 ou -1,00?"
                  : "Ex.: +0,50",
                onToggleSign:
                  mode === "add"
                    ? undefined
                    : () => {
                        const toggled = toggleDiopterSign(draft || value);
                        setDraft(toggled);
                        onChange(toggled);
                      },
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
          options={wheelOptions}
          value={wheelValue}
          onValueChange={(next) => {
            const combined = joinUncertainMark(next, hasUncertainMark(draft));
            const normalized = combined ? normalize(combined) : "";
            setDraft(normalized);
            onChange(normalized);
          }}
          onSelect={(next) => {
            commitSelection(joinUncertainMark(next, hasUncertainMark(draft)));
          }}
          formatLabel={formatDiopterWheelLabel}
        />
      </WheelPickerPopover>
    </div>
  );
}
