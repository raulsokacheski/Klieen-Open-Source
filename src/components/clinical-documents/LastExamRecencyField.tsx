"use client";

import {
  ClinicalOptionBottomSheet,
  clinicalSheetOptionClass,
} from "@/components/clinical-documents/ClinicalOptionBottomSheet";
import { ClinicalDateWheels } from "@/components/clinical-documents/ClinicalDateWheels";
import {
  formatLastExamRecency,
  LAST_EXAM_RECENCY_OPTIONS,
} from "@/lib/clinical-documents/types/clinical-record";
import { Calendar, Check, ChevronDown, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";

type LastExamRecencyFieldProps = {
  value: string;
  onChange: (next: string) => void;
};

function isoDateFromValue(value: string): string {
  const t = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  return "";
}

export function LastExamRecencyField({
  value,
  onChange,
}: LastExamRecencyFieldProps) {
  const desktopDialogId = useId();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [dateMode, setDateMode] = useState(false);

  const label = formatLastExamRecency(value);
  const display = label || "Selecionar…";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!desktopOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [desktopOpen]);

  const openDesktop = () => {
    setDateMode(Boolean(isoDateFromValue(value)));
    setDesktopOpen(true);
  };

  const closeDesktop = () => {
    setDesktopOpen(false);
    setDateMode(false);
  };

  const pickOption = (id: string) => {
    onChange(id);
    closeDesktop();
  };

  const pickDate = (iso: string) => {
    onChange(iso);
    closeDesktop();
  };

  const triggerClass =
    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-left text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

  return (
    <div>
      <span className="text-xs font-medium text-on-surface-variant">
        Último exame
      </span>

      <div className="mt-1 md:hidden">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(true)}
          className={triggerClass}
        >
          <span
            className={
              label ? "font-medium text-on-surface" : "text-on-surface-variant/70"
            }
          >
            {display}
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-on-surface-variant/70"
            aria-hidden
          />
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="mt-1.5 cursor-pointer text-xs text-on-surface-variant underline hover:text-on-surface"
          >
            Limpar seleção
          </button>
        ) : null}
      </div>

      <div className="mt-1 hidden md:block">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={desktopOpen}
          aria-controls={desktopOpen ? desktopDialogId : undefined}
          onClick={openDesktop}
          className={triggerClass}
        >
          <span
            className={
              label ? "font-medium text-on-surface" : "text-on-surface-variant/70"
            }
          >
            {display}
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-on-surface-variant/70"
            aria-hidden
          />
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="mt-1.5 cursor-pointer text-xs text-on-surface-variant underline hover:text-on-surface"
          >
            Limpar seleção
          </button>
        ) : null}
      </div>

      <ClinicalOptionBottomSheet
        open={mobileOpen}
        title="Último exame"
        onClose={() => setMobileOpen(false)}
      >
        <ul className="space-y-1">
          {LAST_EXAM_RECENCY_OPTIONS.map((option) => {
            const selected = value === option.id;
            return (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.id);
                    setMobileOpen(false);
                  }}
                  className={clinicalSheetOptionClass(selected)}
                >
                  <span>{option.label}</span>
                  {selected ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </ClinicalOptionBottomSheet>

      {mounted && desktopOpen
        ? createPortal(
            <div className="fixed inset-0 z-[200] hidden items-center justify-center md:flex">
              <button
                type="button"
                className="absolute inset-0 cursor-default bg-inverse-surface/50 backdrop-blur-[2px]"
                aria-label="Fechar"
                onClick={closeDesktop}
              />
              <div
                id={desktopDialogId}
                role="dialog"
                aria-modal="true"
                aria-label="Último exame"
                className="relative z-10 flex w-full max-w-sm flex-col rounded-3xl border border-outline-variant/40 bg-surface-container-lowest uppercase shadow-xl"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
                  <h2 className="text-base font-bold text-on-surface">
                    Último exame
                  </h2>
                  <button
                    type="button"
                    onClick={closeDesktop}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container"
                    aria-label="Fechar"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="px-4 pb-2">
                  <button
                    type="button"
                    onClick={() => setDateMode((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                  >
                    <Calendar className="h-4 w-4" aria-hidden />
                    {dateMode ? "Escolher faixa" : "Escolher data"}
                  </button>
                </div>

                {dateMode ? (
                  <div className="px-4 pb-4 pt-1">
                    <ClinicalDateWheels
                      value={isoDateFromValue(value)}
                      onConfirm={pickDate}
                      yearSpan={40}
                      disallowFuture
                    />
                  </div>
                ) : (
                  <ul className="max-h-[min(50dvh,20rem)] space-y-1 overflow-y-auto overscroll-contain px-3 pb-4">
                    {LAST_EXAM_RECENCY_OPTIONS.map((option) => {
                      const selected = value === option.id;
                      return (
                        <li key={option.id}>
                          <button
                            type="button"
                            onClick={() => pickOption(option.id)}
                            className={clinicalSheetOptionClass(selected)}
                          >
                            <span>{option.label}</span>
                            {selected ? (
                              <Check className="h-4 w-4 shrink-0" aria-hidden />
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
