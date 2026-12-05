"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useCallback, useEffect, useRef, type KeyboardEvent } from "react";

const ITEM_HEIGHT_PX = 36;
const VISIBLE_COUNT = 5;

type WheelPickerProps = {
  options: string[];
  value: string;
  /** Navegação (setas / rolagem) — não confirma. */
  onValueChange: (value: string) => void;
  /** Confirmação (clique ou Enter). */
  onSelect: (value: string) => void;
  formatLabel?: (option: string) => string;
  autoFocus?: boolean;
};

const stepBtnClass =
  "flex flex-1 cursor-pointer items-center justify-center text-on-surface-variant transition-colors hover:bg-primary/10 hover:text-primary active:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-35";

export function WheelPicker({
  options,
  value,
  onValueChange,
  onSelect,
  formatLabel = (o) => o,
  autoFocus = false,
}: WheelPickerProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const scrollEndRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncingRef = useRef(false);

  const scrollToIndex = useCallback((index: number, smooth: boolean) => {
    const el = listRef.current;
    if (!el) return;
    syncingRef.current = true;
    el.scrollTo({
      top: index * ITEM_HEIGHT_PX,
      behavior: smooth ? "smooth" : "auto",
    });
    window.setTimeout(() => {
      syncingRef.current = false;
    }, smooth ? 280 : 0);
  }, []);

  const readIndexFromScroll = useCallback((): number => {
    const el = listRef.current;
    if (!el || options.length === 0) return 0;
    const idx = Math.round(el.scrollTop / ITEM_HEIGHT_PX);
    return Math.max(0, Math.min(options.length - 1, idx));
  }, [options.length]);

  useEffect(() => {
    const idx = options.indexOf(value);
    scrollToIndex(idx >= 0 ? idx : 0, false);
  }, [options, value, scrollToIndex]);

  useEffect(() => {
    if (!autoFocus) return;
    listRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const handleScroll = () => {
    if (syncingRef.current) return;
    if (scrollEndRef.current) clearTimeout(scrollEndRef.current);
    scrollEndRef.current = setTimeout(() => {
      const idx = readIndexFromScroll();
      const next = options[idx];
      if (next !== undefined && next !== value) onValueChange(next);
    }, 80);
  };

  const handleItemClick = (index: number) => {
    const next = options[index];
    if (next === undefined) return;
    scrollToIndex(index, true);
    onSelect(next);
  };

  const stepBy = useCallback(
    (delta: -1 | 1) => {
      const idx = options.indexOf(value);
      const base = idx >= 0 ? idx : 0;
      const nextIdx = Math.max(0, Math.min(options.length - 1, base + delta));
      const next = options[nextIdx];
      if (next === undefined || next === value) return;
      scrollToIndex(nextIdx, true);
      onValueChange(next);
    },
    [options, value, onValueChange, scrollToIndex],
  );

  const handleListKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      stepBy(-1);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      stepBy(1);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      onSelect(value);
    }
  };

  const pad = Math.floor(VISIBLE_COUNT / 2);
  const wheelHeight = ITEM_HEIGHT_PX * VISIBLE_COUNT;
  const currentIdx = options.indexOf(value);
  const atStart = currentIdx <= 0;
  const atEnd = currentIdx < 0 || currentIdx >= options.length - 1;

  return (
    <div
      className="flex w-full select-none"
      style={{ height: wheelHeight }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="relative min-w-0 flex-1">
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 border-y border-outline-variant bg-surface-container-low/80"
          style={{ height: ITEM_HEIGHT_PX }}
          aria-hidden
        />
        <ul
          ref={listRef}
          tabIndex={0}
          className="h-full touch-pan-y overflow-y-auto overscroll-y-contain outline-none [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{
            scrollSnapType: "y mandatory",
            paddingTop: pad * ITEM_HEIGHT_PX,
            paddingBottom: pad * ITEM_HEIGHT_PX,
          }}
          onScroll={handleScroll}
          onKeyDown={handleListKeyDown}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
        >
          {options.map((option, index) => {
            const label = formatLabel(option);
            const selected = option === value;
            return (
              <li key={`${option}-${index}`}>
                <button
                  type="button"
                  className={`flex w-full cursor-pointer items-center justify-center text-sm tabular-nums transition-colors ${
                    selected
                      ? "font-semibold text-on-surface"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                  style={{
                    height: ITEM_HEIGHT_PX,
                    scrollSnapAlign: "center",
                  }}
                  onClick={() => handleItemClick(index)}
                >
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Barra lateral com setas — alvo de clique maior no desktop */}
      <div className="flex w-9 shrink-0 flex-col overflow-hidden border-l border-outline-variant/50 bg-surface-container-low sm:w-10">
        <button
          type="button"
          aria-label="Valor anterior"
          disabled={atStart}
          className={`${stepBtnClass} border-b border-outline-variant/40`}
          onClick={() => stepBy(-1)}
        >
          <ChevronUp className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.5} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Próximo valor"
          disabled={atEnd}
          className={stepBtnClass}
          onClick={() => stepBy(1)}
        >
          <ChevronDown className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.5} aria-hidden />
        </button>
      </div>
    </div>
  );
}
