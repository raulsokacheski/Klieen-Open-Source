"use client";

import {
  filterOccupations,
  normalizeOccupationSearch,
} from "@/lib/clinical-documents/occupations";
import { normalizeUppercase } from "@/lib/clinical-documents/format/prescription-format";
import { Check, ChevronDown, Search, X } from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

type OccupationFieldProps = {
  value: string;
  onChange: (next: string) => void;
  id?: string;
  disabled?: boolean;
};

/** Ignora o toque/clique que abriu o sheet (senão cai no backdrop e fecha na hora). */
const CLOSE_ARM_MS = 400;
/** Foco no busca só depois do arm — evita teclado abrir e fechar no mesmo gesto. */
const SEARCH_FOCUS_MS = 450;

export function OccupationField({
  value,
  onChange,
  id,
  disabled = false,
}: OccupationFieldProps) {
  const sheetId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const closeArmedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      closeArmedRef.current = false;
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeArmedRef.current = false;
    const armTimer = window.setTimeout(() => {
      closeArmedRef.current = true;
    }, CLOSE_ARM_MS);
    const focusTimer = window.setTimeout(() => {
      searchRef.current?.focus({ preventScroll: true });
    }, SEARCH_FOCUS_MS);
    return () => {
      document.body.style.overflow = prev;
      window.clearTimeout(armTimer);
      window.clearTimeout(focusTimer);
      closeArmedRef.current = false;
    };
  }, [open]);

  const results = useMemo(
    () => filterOccupations(deferredQuery),
    [deferredQuery],
  );

  const trimmedQuery = query.trim();
  const canUseCustom =
    trimmedQuery.length >= 2 &&
    !results.some(
      (r) =>
        normalizeOccupationSearch(r) === normalizeOccupationSearch(trimmedQuery),
    );

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const closeFromBackdrop = () => {
    if (!closeArmedRef.current) return;
    close();
  };

  const pick = (occupation: string) => {
    if (occupation === "Outra") {
      setQuery("");
      window.setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 0);
      return;
    }
    onChange(normalizeUppercase(occupation));
    close();
  };

  const display = value.trim() || "Selecionar…";

  return (
    <div>
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? sheetId : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (disabled || open) return;
          setOpen(true);
        }}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-left text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-on-surface-variant"
      >
        <span
          className={
            value.trim() ? "truncate font-medium text-on-surface" : "text-on-surface-variant/70"
          }
        >
          {display}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-on-surface-variant/70" aria-hidden />
      </button>
      {value.trim() && !disabled ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="mt-1.5 cursor-pointer text-xs text-on-surface-variant underline hover:text-on-surface"
        >
          Limpar seleção
        </button>
      ) : null}

      {mounted && open
        ? createPortal(
            <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center">
              <button
                type="button"
                className="absolute inset-0 cursor-default bg-inverse-surface/50 backdrop-blur-[2px]"
                aria-label="Fechar"
                onClick={closeFromBackdrop}
              />
              <div
                id={sheetId}
                role="dialog"
                aria-modal="true"
                aria-label="Profissão"
                className="relative z-10 flex max-h-[min(85dvh,36rem)] w-full max-w-md flex-col rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest uppercase shadow-xl sm:rounded-3xl pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex flex-col items-center pt-2 sm:hidden" aria-hidden>
                  <span className="h-1 w-10 rounded-full bg-outline-variant/70" />
                </div>
                <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
                  <h2 className="text-base font-bold text-on-surface">
                    Profissão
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

                <div className="px-4 pb-2">
                  <label className="relative block">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/70"
                      aria-hidden
                    />
                    <input
                      ref={searchRef}
                      type="text"
                      inputMode="search"
                      enterKeyHint="search"
                      value={query}
                      onChange={(e) => setQuery(normalizeUppercase(e.target.value))}
                      placeholder="Buscar profissão…"
                      autoComplete="off"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
                    />
                  </label>
                </div>

                <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-3 pb-3">
                  {canUseCustom ? (
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          onChange(normalizeUppercase(trimmedQuery));
                          close();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-3 text-left text-sm font-medium text-primary hover:bg-primary/10"
                      >
                        Usar “{trimmedQuery}”
                      </button>
                    </li>
                  ) : null}
                  {results.length === 0 && !canUseCustom ? (
                    <li className="px-3 py-6 text-center text-sm text-on-surface-variant">
                      Nenhuma profissão encontrada. Digite para usar um valor
                      personalizado.
                    </li>
                  ) : null}
                  {results.map((occupation) => {
                    const selected =
                      normalizeOccupationSearch(value) ===
                      normalizeOccupationSearch(occupation);
                    return (
                      <li key={occupation}>
                        <button
                          type="button"
                          onClick={() => pick(occupation)}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors ${
                            selected
                              ? "bg-primary/10 text-primary"
                              : "text-on-surface hover:bg-surface-container"
                          }`}
                        >
                          <span>{occupation}</span>
                          {selected ? (
                            <Check className="h-4 w-4 shrink-0" aria-hidden />
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
