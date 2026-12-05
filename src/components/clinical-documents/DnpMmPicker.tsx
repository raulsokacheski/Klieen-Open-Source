"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import {
  useIsMobileWheelSheet,
  WheelPickerPopover,
} from "@/components/clinical-documents/WheelPickerPopover";
import {
  formatDnpMmWheelLabel,
  normalizeDnpMmSelection,
  normalizeDpInput,
} from "@/lib/clinical-documents/format/clinical-dnp-sync";

const triggerBaseClass =
  "w-full min-w-0 rounded-md border border-outline-variant bg-surface-container-lowest px-2 py-2.5 text-center text-sm tabular-nums outline-none cursor-pointer";

const defaultFocusClass =
  "focus:border-primary focus:ring-1 focus:ring-primary/40";

const wheelBtnClass =
  "flex w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface-variant outline-none hover:bg-surface-container hover:text-on-surface focus:border-primary focus:ring-1 focus:ring-primary/40";

type DnpMmPickerProps = {
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  title: string;
  ariaLabel: string;
  inputClassName?: string;
  /** Valor inicial da roleta quando o campo está vazio. */
  defaultWheelValue?: string;
};

export function DnpMmPicker({
  value,
  onChange,
  options,
  title,
  ariaLabel,
  inputClassName = "",
  defaultWheelValue = "",
}: DnpMmPickerProps) {
  const popoverId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobileWheelSheet();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [typed, setTyped] = useState(value);
  const [focused, setFocused] = useState(false);

  const optionList = options as string[];
  const triggerClass = `${triggerBaseClass} ${inputClassName || defaultFocusClass}`;

  useEffect(() => {
    if (!focused && !open) setTyped(value);
  }, [value, focused, open]);

  const resolveWheelStart = useCallback(
    (raw: string) => {
      const normalized = normalizeDnpMmSelection(raw, optionList);
      if (normalized) return normalized;
      if (!defaultWheelValue) return "";
      return (
        normalizeDnpMmSelection(defaultWheelValue, optionList) ||
        defaultWheelValue
      );
    },
    [defaultWheelValue, optionList],
  );

  const commitSelection = useCallback(
    (raw: string) => {
      const next = normalizeDnpMmSelection(raw, optionList);
      setDraft(next);
      setTyped(next);
      onChange(next);
      setOpen(false);
    },
    [onChange, optionList],
  );

  const closePicker = useCallback(() => {
    commitSelection(draft);
  }, [commitSelection, draft]);

  const openPicker = () => {
    const startFrom = focused ? typed : value;
    setDraft(resolveWheelStart(startFrom));
    setOpen(true);
  };

  /** Digitação livre (vírgula/ponto); não arredonda ao passo 0,5 ainda. */
  const applyTypedDraft = useCallback(
    (raw: string) => {
      const soft = normalizeDpInput(raw);
      setDraft(soft);
      setTyped(soft);
      onChange(soft);
    },
    [onChange],
  );

  const commitTyped = useCallback(
    (raw: string) => {
      const next = normalizeDnpMmSelection(raw, optionList);
      setTyped(next);
      setDraft(next);
      onChange(next);
    },
    [onChange, optionList],
  );

  const stepWheel = useCallback(
    (delta: -1 | 1) => {
      if (!open) {
        setDraft(resolveWheelStart(focused ? typed : value));
        setOpen(true);
      }
      const current = resolveWheelStart(open ? draft : focused ? typed : value);
      const idx = optionList.indexOf(current);
      const base = idx >= 0 ? idx : 0;
      const nextIdx = Math.max(
        0,
        Math.min(optionList.length - 1, base + delta),
      );
      const next = optionList[nextIdx] ?? "";
      setDraft(next);
      setTyped(next);
      onChange(next);
    },
    [draft, focused, onChange, open, optionList, resolveWheelStart, typed, value],
  );

  const wheelValue = resolveWheelStart(open ? draft : value);
  const display = open ? draft : focused ? typed : value;
  const displayLabel = display ? display : "—";

  return (
    <div ref={anchorRef} className="relative min-w-0">
      {isMobile ? (
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          className={`${triggerClass} ${
            display ? "text-on-surface" : "text-on-surface-variant/70"
          }`}
          onClick={openPicker}
        >
          {displayLabel}
        </button>
      ) : (
        <div className="flex min-w-0 items-stretch gap-1">
          <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={display}
            aria-label={ariaLabel}
            placeholder="—"
            className={`${triggerClass} flex-1`}
            onFocus={() => {
              setFocused(true);
              setTyped(value);
            }}
            onChange={(e) => {
              const soft = normalizeDpInput(e.target.value);
              setTyped(soft);
              if (open) setDraft(soft);
            }}
            onBlur={() => {
              if (open) return;
              setFocused(false);
              commitTyped(typed);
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
              if (e.key === "Enter") {
                e.preventDefault();
                if (open) {
                  closePicker();
                  return;
                }
                commitTyped(typed);
                inputRef.current?.blur();
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                if (open) {
                  setDraft(value);
                  setTyped(value);
                  setOpen(false);
                  return;
                }
                setTyped(value);
                inputRef.current?.blur();
              }
            }}
          />
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={`Abrir roleta: ${ariaLabel}`}
            title="Roleta"
            className={wheelBtnClass}
            onMouseDown={(e) => e.preventDefault()}
            onClick={openPicker}
          >
            <ChevronDown className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
      <WheelPickerPopover
        open={open}
        anchorRef={anchorRef}
        onClose={closePicker}
        widthPx={112}
        popoverId={popoverId}
        title={title}
        ariaLabel={ariaLabel}
        manualEntry={
          isMobile
            ? {
                value: open ? draft : value,
                onChange: applyTypedDraft,
                inputMode: "decimal",
                placeholder: "Ex.: 32,5",
              }
            : undefined
        }
      >
        <WheelPicker
          options={optionList}
          value={wheelValue}
          onValueChange={(next) => {
            const normalized = normalizeDnpMmSelection(next, optionList);
            setDraft(normalized);
            setTyped(normalized);
            onChange(normalized);
          }}
          onSelect={(next) => commitSelection(next)}
          formatLabel={formatDnpMmWheelLabel}
        />
      </WheelPickerPopover>
    </div>
  );
}
