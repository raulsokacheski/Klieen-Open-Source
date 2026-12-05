"use client";

import {
  ClinicalDateWheels,
  formatClinicalDateDisplay,
  maskClinicalDateBr,
  parseClinicalDateBr,
} from "@/components/clinical-documents/ClinicalDateWheels";
import { Calendar, ChevronDown, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";

type ClinicalDateFieldProps = {
  value: string;
  onChange: (isoDate: string) => void;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  dialogTitle?: string;
  /** Anos para trás (nascimento ~120; consulta ~40). */
  yearSpan?: number;
  /** Anos à frente quando `disallowFuture` é false. */
  futureYearSpan?: number;
  disallowFuture?: boolean;
  className?: string;
  /** Permite limpar a data. */
  allowClear?: boolean;
};

function todayIsoLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function buildYearOptions(
  centerYear: number,
  pastSpan: number,
  futureSpan = 0,
): string[] {
  const years: string[] = [];
  for (let y = centerYear + futureSpan; y >= centerYear - pastSpan; y -= 1) {
    years.push(String(y));
  }
  return years;
}

/** Campo de data com roleta dia/mês/ano + digitação livre no desktop. */
export function ClinicalDateField({
  value,
  onChange,
  id,
  disabled = false,
  placeholder = "Selecionar data…",
  dialogTitle = "Selecionar data",
  yearSpan = 40,
  futureYearSpan = 2,
  disallowFuture = true,
  className = "",
  allowClear = false,
}: ClinicalDateFieldProps) {
  const dialogId = useId();
  const typedId = useId();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [typedDate, setTypedDate] = useState(
    () => formatClinicalDateDisplay(value) || "",
  );
  const [typedError, setTypedError] = useState<string | null>(null);

  const label = formatClinicalDateDisplay(value);
  const display = label || placeholder;

  const yearOptions = useMemo(() => {
    const center = new Date().getFullYear();
    return buildYearOptions(
      center,
      yearSpan,
      disallowFuture ? 0 : futureYearSpan,
    );
  }, [yearSpan, futureYearSpan, disallowFuture]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setTypedDate(formatClinicalDateDisplay(value) || "");
    setTypedError(null);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const close = () => setOpen(false);

  const openPicker = () => {
    if (disabled) return;
    setOpen(true);
  };

  const commitTyped = (raw: string): boolean => {
    const masked = maskClinicalDateBr(raw);
    setTypedDate(masked);
    if (masked.length === 0) {
      setTypedError(null);
      if (allowClear) onChange("");
      return allowClear;
    }
    if (masked.length < 10) {
      setTypedError(null);
      return false;
    }
    const iso = parseClinicalDateBr(masked, {
      yearOptions,
      disallowFuture,
      todayIso: todayIsoLocal(),
    });
    if (!iso) {
      setTypedError(
        disallowFuture ? "Data inválida ou no futuro" : "Data inválida",
      );
      return false;
    }
    setTypedError(null);
    onChange(iso);
    return true;
  };

  const triggerClass =
    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-left text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-on-surface-variant";

  return (
    <div className={className}>
      {/* Mobile: abre a roleta */}
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={openPicker}
        className={`sm:hidden ${triggerClass}`}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Calendar
            className="h-4 w-4 shrink-0 text-on-surface-variant"
            aria-hidden
          />
          <span
            className={
              label
                ? "truncate font-medium tabular-nums text-on-surface"
                : "text-on-surface-variant/70"
            }
          >
            {display}
          </span>
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-on-surface-variant/70"
          aria-hidden
        />
      </button>

      {/* Desktop: campo livre para digitar + botão da roleta */}
      <div className="hidden sm:flex sm:items-stretch sm:gap-1.5">
        <label htmlFor={id ?? typedId} className="sr-only">
          {dialogTitle}
        </label>
        <input
          id={id ?? typedId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder === "Selecionar data…" ? "dd/mm/aaaa" : placeholder}
          value={typedDate}
          onChange={(e) => {
            const masked = maskClinicalDateBr(e.target.value);
            setTypedDate(masked);
            setTypedError(null);
            if (masked.length === 10) {
              commitTyped(masked);
            }
          }}
          onBlur={() => {
            if (typedDate.length === 0) {
              setTypedDate(formatClinicalDateDisplay(value) || "");
              setTypedError(null);
              return;
            }
            if (typedDate.length < 10) {
              setTypedError("Use o formato dd/mm/aaaa");
              setTypedDate(formatClinicalDateDisplay(value) || "");
              return;
            }
            if (!commitTyped(typedDate)) {
              setTypedDate(formatClinicalDateDisplay(value) || "");
            }
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            commitTyped(typedDate);
          }}
          className="min-w-0 flex-1 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-sm tabular-nums text-on-surface outline-none placeholder:text-on-surface-variant/50 focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-on-surface-variant"
          aria-invalid={typedError ? true : undefined}
          aria-describedby={typedError ? `${typedId}-err` : undefined}
        />
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          aria-label={dialogTitle}
          onClick={openPicker}
          className="inline-flex h-auto shrink-0 cursor-pointer items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest px-3 text-on-surface-variant outline-none hover:bg-surface-container focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Calendar className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {typedError ? (
        <p
          id={`${typedId}-err`}
          className="mt-1 hidden text-xs text-error sm:block"
        >
          {typedError}
        </p>
      ) : null}

      {allowClear && value.trim() && !disabled ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="mt-1.5 cursor-pointer text-xs text-on-surface-variant underline hover:text-on-surface"
        >
          Limpar data
        </button>
      ) : null}

      {mounted && open
        ? createPortal(
            <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center">
              <button
                type="button"
                className="absolute inset-0 cursor-default bg-inverse-surface/50 backdrop-blur-[2px]"
                aria-label="Fechar"
                onClick={close}
              />
              <div
                id={dialogId}
                role="dialog"
                aria-modal="true"
                aria-label={dialogTitle}
                className="relative z-10 flex w-full max-w-sm flex-col rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl sm:rounded-3xl pb-[max(1rem,env(safe-area-inset-bottom))]"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div
                  className="flex flex-col items-center pt-2 sm:hidden"
                  aria-hidden
                >
                  <span className="h-1 w-10 rounded-full bg-outline-variant/70" />
                </div>
                <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
                  <h2 className="text-base font-bold text-on-surface">
                    {dialogTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={close}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container"
                    aria-label="Fechar"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="px-4 pb-4 pt-1">
                  <ClinicalDateWheels
                    value={value}
                    yearSpan={yearSpan}
                    futureYearSpan={futureYearSpan}
                    disallowFuture={disallowFuture}
                    onConfirm={(iso) => {
                      onChange(iso);
                      close();
                    }}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
