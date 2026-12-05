"use client";

import { WheelPicker } from "@/components/clinical-documents/WheelPicker";
import { useEffect, useId, useMemo, useState } from "react";

const MONTH_OPTIONS = [
  { id: "01", label: "jan" },
  { id: "02", label: "fev" },
  { id: "03", label: "mar" },
  { id: "04", label: "abr" },
  { id: "05", label: "mai" },
  { id: "06", label: "jun" },
  { id: "07", label: "jul" },
  { id: "08", label: "ago" },
  { id: "09", label: "set" },
  { id: "10", label: "out" },
  { id: "11", label: "nov" },
  { id: "12", label: "dez" },
] as const;

const MONTH_IDS = MONTH_OPTIONS.map((m) => m.id);
const MONTH_LABELS: Record<string, string> = Object.fromEntries(
  MONTH_OPTIONS.map((m) => [m.id, m.label]),
);

function todayParts(): { year: string; month: string; day: string } {
  const now = new Date();
  return {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, "0"),
    day: String(now.getDate()).padStart(2, "0"),
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function parseIsoParts(iso: string): {
  year: string;
  month: string;
  day: string;
} | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split("-") as [string, string, string];
  return { year, month, day };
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

function clampDay(year: string, month: string, day: string): string {
  const y = Number.parseInt(year, 10);
  const m = Number.parseInt(month, 10);
  const d = Number.parseInt(day, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return "01";
  }
  const max = daysInMonth(y, m);
  return String(Math.min(Math.max(1, d), max)).padStart(2, "0");
}

function toIso(year: string, month: string, day: string): string {
  return `${year}-${month}-${clampDay(year, month, day)}`;
}

export function formatClinicalDateDisplay(iso: string): string {
  const parts = parseIsoParts(iso.trim().slice(0, 10));
  if (!parts) return "";
  return `${parts.day}/${parts.month}/${parts.year}`;
}

/** Máscara progressiva dd/mm/aaaa a partir de dígitos. */
export function maskClinicalDateBr(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Converte dd/mm/aaaa (completo) em ISO AAAA-MM-DD, ou null se inválido.
 * Valida calendário real (ex.: 31/02 rejeitado).
 */
export function parseClinicalDateBr(
  typed: string,
  opts?: {
    yearOptions?: string[];
    disallowFuture?: boolean;
    todayIso?: string;
  },
): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(typed.trim());
  if (!m) return null;
  const day = m[1]!;
  const month = m[2]!;
  const year = m[3]!;
  const y = Number.parseInt(year, 10);
  const mo = Number.parseInt(month, 10);
  const d = Number.parseInt(day, 10);
  if (mo < 1 || mo > 12) return null;
  if (d < 1 || d > daysInMonth(y, mo)) return null;
  if (opts?.yearOptions && !opts.yearOptions.includes(year)) return null;
  const iso = toIso(year, month, day);
  if (opts?.disallowFuture && opts.todayIso && iso > opts.todayIso) return null;
  return iso;
}

type ClinicalDateWheelsProps = {
  /** ISO AAAA-MM-DD ou vazio. */
  value: string;
  onConfirm: (isoDate: string) => void;
  /** Quantos anos para trás a partir do ano atual (padrão 40). */
  yearSpan?: number;
  /** Anos à frente quando `disallowFuture` é false (padrão 2). */
  futureYearSpan?: number;
  /** Se true, bloqueia datas futuras (padrão true). */
  disallowFuture?: boolean;
  confirmLabel?: string;
};

/** Três rolos (dia / mês / ano) no estilo WheelPicker clínico. */
export function ClinicalDateWheels({
  value,
  onConfirm,
  yearSpan = 40,
  futureYearSpan = 2,
  disallowFuture = true,
  confirmLabel = "Confirmar data",
}: ClinicalDateWheelsProps) {
  const typedInputId = useId();
  const today = todayParts();
  const todayIso = `${today.year}-${today.month}-${today.day}`;
  const yearOptions = useMemo(
    () =>
      buildYearOptions(
        Number.parseInt(today.year, 10),
        yearSpan,
        disallowFuture ? 0 : futureYearSpan,
      ),
    [today.year, yearSpan, futureYearSpan, disallowFuture],
  );

  const initial = parseIsoParts(value) ?? today;
  const [year, setYear] = useState(
    yearOptions.includes(initial.year) ? initial.year : yearOptions[0]!,
  );
  const [month, setMonth] = useState(
    MONTH_IDS.includes(initial.month as (typeof MONTH_IDS)[number])
      ? initial.month
      : today.month,
  );
  const [day, setDay] = useState(initial.day);

  const dayOptions = useMemo(() => {
    const max = daysInMonth(
      Number.parseInt(year, 10),
      Number.parseInt(month, 10),
    );
    return Array.from({ length: max }, (_, i) =>
      String(i + 1).padStart(2, "0"),
    );
  }, [year, month]);

  const safeDay = dayOptions.includes(day)
    ? day
    : (dayOptions[dayOptions.length - 1] ?? "01");

  const draftIso = toIso(year, month, safeDay);
  const canConfirm = !disallowFuture || draftIso <= todayIso;
  const draftDisplay = `${safeDay}/${month}/${year}`;

  const [typedDate, setTypedDate] = useState(draftDisplay);
  const [typedError, setTypedError] = useState<string | null>(null);

  useEffect(() => {
    setTypedDate(draftDisplay);
    setTypedError(null);
  }, [draftDisplay]);

  const applyIsoToWheels = (iso: string) => {
    const parts = parseIsoParts(iso);
    if (!parts) return;
    if (yearOptions.includes(parts.year)) {
      setYear(parts.year);
    }
    if (MONTH_IDS.includes(parts.month as (typeof MONTH_IDS)[number])) {
      setMonth(parts.month);
    }
    setDay(parts.day);
  };

  const setYearSafe = (nextYear: string) => {
    setYear(nextYear);
    setDay(clampDay(nextYear, month, day));
  };

  const setMonthSafe = (nextMonth: string) => {
    setMonth(nextMonth);
    setDay(clampDay(year, nextMonth, day));
  };

  const tryApplyTyped = (raw: string): boolean => {
    const masked = maskClinicalDateBr(raw);
    setTypedDate(masked);
    if (masked.length < 10) {
      setTypedError(null);
      return false;
    }
    const iso = parseClinicalDateBr(masked, {
      yearOptions,
      disallowFuture,
      todayIso,
    });
    if (!iso) {
      setTypedError(
        disallowFuture
          ? "Data inválida ou no futuro"
          : "Data inválida",
      );
      return false;
    }
    setTypedError(null);
    applyIsoToWheels(iso);
    return true;
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Data">
        <div className="min-w-0">
          <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Dia
          </p>
          <WheelPicker
            options={dayOptions}
            value={safeDay}
            onValueChange={setDay}
            onSelect={setDay}
            formatLabel={(d) => String(Number.parseInt(d, 10))}
          />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Mês
          </p>
          <WheelPicker
            options={[...MONTH_IDS]}
            value={month}
            onValueChange={setMonthSafe}
            onSelect={setMonthSafe}
            formatLabel={(m) => MONTH_LABELS[m] ?? m}
          />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Ano
          </p>
          <WheelPicker
            options={yearOptions}
            value={yearOptions.includes(year) ? year : yearOptions[0]!}
            onValueChange={setYearSafe}
            onSelect={setYearSafe}
          />
        </div>
      </div>

      {/* Digitação livre — útil no desktop; disponível em qualquer viewport */}
      <div className="space-y-1.5">
        <label
          htmlFor={typedInputId}
          className="block text-center text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant"
        >
          Ou digite a data
        </label>
        <input
          id={typedInputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          value={typedDate}
          onChange={(e) => {
            tryApplyTyped(e.target.value);
          }}
          onBlur={() => {
            if (typedDate.length === 0) {
              setTypedDate(draftDisplay);
              setTypedError(null);
              return;
            }
            if (typedDate.length < 10) {
              setTypedError("Use o formato dd/mm/aaaa");
              return;
            }
            tryApplyTyped(typedDate);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (!tryApplyTyped(typedDate)) return;
            const iso = parseClinicalDateBr(maskClinicalDateBr(typedDate), {
              yearOptions,
              disallowFuture,
              todayIso,
            });
            if (iso) onConfirm(iso);
          }}
          className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-center text-sm tabular-nums text-on-surface outline-none placeholder:text-on-surface-variant/50 focus:border-primary focus:ring-1 focus:ring-primary/40"
          aria-invalid={typedError ? true : undefined}
          aria-describedby={typedError ? `${typedInputId}-err` : undefined}
        />
        {typedError ? (
          <p
            id={`${typedInputId}-err`}
            className="text-center text-xs text-error"
          >
            {typedError}
          </p>
        ) : null}
      </div>

      {!canConfirm ? (
        <p className="text-center text-xs text-error">
          Data não pode ser no futuro
        </p>
      ) : null}

      <button
        type="button"
        disabled={!canConfirm}
        onClick={() => onConfirm(draftIso)}
        className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-primary text-sm font-bold text-on-primary shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {confirmLabel}
      </button>
    </div>
  );
}

/** @deprecated Use ClinicalDateWheels */
export function LastExamDateWheels(
  props: Pick<ClinicalDateWheelsProps, "value" | "onConfirm">,
) {
  return <ClinicalDateWheels {...props} yearSpan={40} disallowFuture />;
}
