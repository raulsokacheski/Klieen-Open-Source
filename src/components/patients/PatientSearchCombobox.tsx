"use client";

import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { Loader2, Search, User } from "lucide-react";
import {
  listPatientsForProfessionalSearch,
  listPatientsForBusinessSearch,
  type BusinessPatientSearchItem,
} from "@/lib/actions/business-patient-search";
import { normalizePatientNameForKey } from "@/lib/patients/normalize-patient-name";

function formatPhoneDisplay(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return phone;
}

type SearchIndexEntry = {
  nameKey: string;
  phoneDigits: string;
  cpfDigits: string;
};

type PatientListCacheEntry = {
  loadedAt: number;
  patients: BusinessPatientSearchItem[];
  index: SearchIndexEntry[];
};

/** Soft TTL: abaixo disso, foco não dispara revalidação. */
const REVALIDATE_AFTER_MS = 30 * 1000;
const RESULT_LIMIT = 10;
const BUSINESS_CACHE_KEY = "__business__";

const patientListCache = new Map<string, PatientListCacheEntry>();
const patientListInflight = new Map<string, Promise<PatientListCacheEntry>>();

function buildSearchIndex(
  patients: BusinessPatientSearchItem[],
): SearchIndexEntry[] {
  return patients.map((p) => ({
    nameKey: normalizePatientNameForKey(p.canonical_name),
    phoneDigits: p.canonical_phone.replace(/\D/g, ""),
    cpfDigits: p.cpf_digits ?? "",
  }));
}

/**
 * Invalida o cache da busca local.
 * Chamar após criar/agendar/unir paciente para o próximo open já buscar lista nova.
 */
export function invalidatePatientSearchListCache(
  professionalId?: string | null,
) {
  const id = professionalId?.trim();
  if (id) {
    patientListCache.delete(id);
    patientListInflight.delete(id);
    patientListCache.delete(BUSINESS_CACHE_KEY);
    patientListInflight.delete(BUSINESS_CACHE_KEY);
    return;
  }
  patientListCache.clear();
  patientListInflight.clear();
}

async function fetchPatientListCache(
  cacheKey: string,
  scope: "professional" | "business",
  professionalId: string,
): Promise<PatientListCacheEntry> {
  const inflight = patientListInflight.get(cacheKey);
  if (inflight) return inflight;

  const loader =
    scope === "business"
      ? listPatientsForBusinessSearch()
      : listPatientsForProfessionalSearch(professionalId);

  const promise = loader
    .then((patients) => {
      const entry: PatientListCacheEntry = {
        loadedAt: Date.now(),
        patients,
        index: buildSearchIndex(patients),
      };
      patientListCache.set(cacheKey, entry);
      patientListInflight.delete(cacheKey);
      return entry;
    })
    .catch((error) => {
      patientListInflight.delete(cacheKey);
      throw error;
    });

  patientListInflight.set(cacheKey, promise);
  return promise;
}

function filterPatientsLocally(
  patients: BusinessPatientSearchItem[],
  index: SearchIndexEntry[],
  rawQuery: string,
  excludePatientId: string | null,
): BusinessPatientSearchItem[] {
  const raw = rawQuery.trim();
  if (raw.length < 2) return [];

  const qDigits = raw.replace(/\D/g, "");
  const qName = normalizePatientNameForKey(raw);
  const out: BusinessPatientSearchItem[] = [];

  for (let i = 0; i < patients.length; i++) {
    const p = patients[i];
    const idx = index[i];
    if (!p || !idx) continue;
    if (excludePatientId && p.id === excludePatientId) continue;

    const nameMatch = Boolean(qName) && idx.nameKey.includes(qName);
    const phoneMatch =
      qDigits.length > 0 &&
      (p.canonical_phone.includes(raw) || idx.phoneDigits.includes(qDigits));
    const cpfMatch =
      qDigits.length > 0 &&
      Boolean(idx.cpfDigits && idx.cpfDigits.includes(qDigits));

    if (nameMatch || phoneMatch || cpfMatch) {
      out.push(p);
      if (out.length >= RESULT_LIMIT) break;
    }
  }

  return out;
}

type PatientSearchComboboxProps = {
  onSelect: (patient: BusinessPatientSearchItem) => void;
  /** Obrigatório em scope professional — sem profissional a lista fica vazia. */
  professionalId?: string | null;
  /** business = todos do negócio (unificar); professional = só do profissional. */
  searchScope?: "professional" | "business";
  excludePatientId?: string | null;
  placeholder?: string;
  disabled?: boolean;
  inputClassName?: string;
  label?: string;
};

export function PatientSearchCombobox({
  onSelect,
  professionalId = null,
  searchScope = "professional",
  excludePatientId = null,
  placeholder = "Buscar por nome, telefone ou CPF",
  disabled = false,
  inputClassName,
  label,
}: PatientSearchComboboxProps) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [listEntry, setListEntry] = useState<PatientListCacheEntry | null>(null);
  const [open, setOpen] = useState(false);
  const [loadingList, startLoadTransition] = useTransition();
  const wrapRef = useRef<HTMLDivElement>(null);
  const scopedProfessionalId = professionalId?.trim() || "";
  const cacheKey =
    searchScope === "business" ? BUSINESS_CACHE_KEY : scopedProfessionalId;
  const searchDisabled =
    disabled || (searchScope === "professional" && !scopedProfessionalId);
  const effectivePlaceholder =
    searchScope === "professional" && !scopedProfessionalId
      ? "Selecione o profissional para buscar"
      : loadingList && !listEntry
        ? "Carregando pacientes…"
        : placeholder;

  /** Mostra cache na hora e revalida em background (cadastros novos entram). */
  useEffect(() => {
    if (!cacheKey) {
      setListEntry(null);
      return;
    }

    const cached = patientListCache.get(cacheKey);
    if (cached) setListEntry(cached);

    let cancelled = false;
    startLoadTransition(() => {
      void fetchPatientListCache(
        cacheKey,
        searchScope,
        scopedProfessionalId,
      ).then((entry) => {
        if (!cancelled) setListEntry(entry);
      });
    });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, searchScope, scopedProfessionalId]);

  const revalidateInBackground = () => {
    if (!cacheKey) return;
    const cached = patientListCache.get(cacheKey);
    if (cached && Date.now() - cached.loadedAt < REVALIDATE_AFTER_MS) return;

    startLoadTransition(() => {
      void fetchPatientListCache(
        cacheKey,
        searchScope,
        scopedProfessionalId,
      ).then(setListEntry);
    });
  };

  const results = useMemo(() => {
    if (!listEntry) return [];
    return filterPatientsLocally(
      listEntry.patients,
      listEntry.index,
      deferredQuery,
      excludePatientId?.trim() || null,
    );
  }, [listEntry, deferredQuery, excludePatientId]);

  const isFiltering = deferredQuery !== query;
  const showDropdown =
    open && Boolean(cacheKey) && deferredQuery.trim().length >= 2;

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <div ref={wrapRef} className="relative">
      {label ? (
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-outline">
          {label}
        </p>
      ) : null}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" />
        <input
          type="search"
          value={query}
          disabled={searchDisabled}
          placeholder={effectivePlaceholder}
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={Boolean(showDropdown && results.length > 0)}
          className={[
            inputClassName ??
              "w-full rounded-2xl border border-outline-variant/40 bg-surface-container-high py-3 pr-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/70",
            "pl-10",
            searchDisabled ? "cursor-not-allowed opacity-70" : "",
          ].join(" ")}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            revalidateInBackground();
            if (query.trim().length >= 2) setOpen(true);
          }}
        />
        {loadingList && !listEntry ? (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-outline" />
        ) : null}
      </div>

      {showDropdown ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-2xl border border-outline-variant/40 bg-surface-container-lowest py-1 shadow-xl"
        >
          {results.length === 0 && !isFiltering && listEntry ? (
            <li className="px-3 py-2.5 text-xs text-on-surface-variant">
              Nenhum paciente encontrado.
            </li>
          ) : null}
          {results.map((p) => (
            <li key={p.id} role="option">
              <button
                type="button"
                className="flex w-full cursor-pointer items-start gap-2 px-3 py-2.5 text-left hover:bg-surface-container-high"
                onClick={() => {
                  onSelect(p);
                  setQuery("");
                  setOpen(false);
                }}
              >
                <User className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-on-surface">
                    {p.canonical_name}
                  </span>
                  <span className="block text-xs text-on-surface-variant">
                    {formatPhoneDisplay(p.canonical_phone)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
