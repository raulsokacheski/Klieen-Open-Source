'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'

export type BrazilStateCityFieldsProps = {
  stateUf: string
  city: string
  onStateUfChange: (uf: string) => void
  onCityChange: (city: string) => void
  /** className for &lt;select&gt; and city &lt;input&gt; */
  fieldClass: string
  labelClass: string
  errorTextClass: string
  helpTextClass?: string
  /** atributo name em formulário HTML; omitir se só estado React */
  nameState?: string
  nameCity?: string
  listboxId: string
  showDica?: boolean
  dicaText?: string
  /** classes do painel de sugestões (dropdown) */
  suggestionListClass: string
  suggestionItemHighlightClass: string
  suggestionItemClass: string
  loaderIconClass: string
  /** Explorar: “Todos os estados” (valor no form: _all). */
  includeAllStateOption?: boolean
  /** Explorar: atalho “Todas as cidades” (city = _all) quando houver UF. */
  includeAllCitiesOption?: boolean
  /**
   * GET com city=_all: envia hidden com o valor; o input de texto fica sem `name`
   * para evitar conflito com o texto exibido “Todas as cidades”.
   */
  submitCityAsHidden?: boolean
}

type Estado = { id: number; sigla: string; nome: string }

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/**
 * Estado (UF) + município com lista IBGE; cidade com autocomplete ao digitar.
 */
export function BrazilStateCityFields({
  stateUf,
  city,
  onStateUfChange,
  onCityChange,
  fieldClass,
  labelClass,
  errorTextClass,
  helpTextClass = 'mt-1 text-xs text-on-surface-variant dark:text-on-surface-variant',
  nameState,
  nameCity,
  listboxId,
  showDica = false,
  dicaText = 'Dica: escolher um município na lista deixa a busca alinhada ao cadastro da clínica.',
  suggestionListClass,
  suggestionItemHighlightClass,
  suggestionItemClass,
  loaderIconClass,
  includeAllStateOption = false,
  includeAllCitiesOption = false,
  submitCityAsHidden = false,
}: BrazilStateCityFieldsProps) {
  const isAllUf = (stateUf ?? '').trim().toUpperCase() === '_ALL'
  const uf = isAllUf ? '' : (stateUf ?? '').trim().toUpperCase()

  const [estados, setEstados] = useState<Estado[] | null>(null)
  const [estadosError, setEstadosError] = useState(false)
  const [estadoId, setEstadoId] = useState<number | null>(null)

  const [municipios, setMunicipios] = useState<string[]>([])
  const [muniLoading, setMuniLoading] = useState(false)
  const [muniError, setMuniError] = useState(false)

  const [listOpen, setListOpen] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)

  // Carrega UFs
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch('/api/locations/estados')
        if (!res.ok) throw new Error('estados')
        const data = (await res.json()) as Estado[]
        if (cancelled) return
        setEstados(Array.isArray(data) ? data : [])
      } catch {
        if (!cancelled) {
          setEstadosError(true)
          setEstados([])
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // id do UF controlado a partir de props
  useEffect(() => {
    if (!estados) return
    if (!uf) {
      setEstadoId(null)
      return
    }
    const found = estados.find((e) => e.sigla === uf)
    setEstadoId(found?.id ?? null)
  }, [estados, uf])

  const loadMunicipios = useCallback(async (eid: number) => {
    setMuniLoading(true)
    setMuniError(false)
    try {
      const res = await fetch(`/api/locations/municipios?id=${eid}`)
      if (!res.ok) throw new Error('municípios')
      const data = (await res.json()) as string[]
      setMunicipios(Array.isArray(data) ? data : [])
    } catch {
      setMunicipios([])
      setMuniError(true)
    } finally {
      setMuniLoading(false)
    }
  }, [])

  useEffect(() => {
    if (estadoId == null) {
      setMunicipios([])
      return
    }
    void loadMunicipios(estadoId)
  }, [estadoId, loadMunicipios])

  const isAllCities = (city ?? '').toLowerCase() === '_all'

  const filteredCities = useMemo(() => {
    if (isAllCities) return [] as string[]
    const q = fold(city ?? '')
    if (!q) return municipios.slice(0, 20)
    return municipios
      .filter((m) => fold(m).includes(q))
      .slice(0, 20)
  }, [municipios, city, isAllCities])

  const showTodasRow = !!(
    includeAllCitiesOption &&
    !isAllCities &&
    !isAllUf &&
    uf
  )
  const listItemCount = (showTodasRow ? 1 : 0) + filteredCities.length
  const showCitySuggestList = listOpen && !isAllUf && !!uf && !muniLoading && listItemCount > 0

  const cityInputDisplay =
    isAllCities && includeAllCitiesOption ? 'Todas as cidades' : city

  useEffect(() => {
    if (!listOpen) return
    const el = wrapRef.current
    if (!el) return
    const onDoc = (e: MouseEvent) => {
      if (!el.contains(e.target as Node)) {
        setListOpen(false)
        setHighlight(0)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [listOpen])

  const onPickCity = (nome: string) => {
    onCityChange(nome)
    setListOpen(false)
    setHighlight(0)
  }

  const onUfSelect = (sigla: string) => {
    if (sigla === '_all' || sigla.toLowerCase() === '_all') {
      onStateUfChange('_all')
      onCityChange(includeAllCitiesOption ? '_all' : '')
      return
    }
    const s = sigla.toUpperCase()
    onStateUfChange(s)
    onCityChange('')
  }

  return (
    <div className="contents">
      <div className="block">
        <span className={labelClass}>
          Estado
        </span>
        <select
          name={nameState}
          value={includeAllStateOption ? (isAllUf ? '_all' : uf) : uf}
          onChange={(e) => onUfSelect(e.target.value)}
          className={fieldClass + ' cursor-pointer'}
          aria-label="Estado (UF)"
          disabled={!estados || estadosError}
        >
          {includeAllStateOption ? (
            <option value="_all">Todos os estados</option>
          ) : (
            <option value="">Selecione o estado</option>
          )}
          {(estados ?? []).map((e) => (
            <option key={e.id} value={e.sigla}>
              {e.nome} ({e.sigla})
            </option>
          ))}
        </select>
        {estadosError && (
          <span className={errorTextClass}>Não foi possível carregar os estados. Tente recarregar.</span>
        )}
        {!estados && !estadosError && (
          <div className="mt-1 flex items-center gap-2 text-xs text-on-surface-variant dark:text-on-surface-variant">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Carregando estados…
          </div>
        )}
      </div>

      <div className="block" ref={wrapRef}>
        <span className={labelClass}>
          Cidade
        </span>
        <div className="relative">
          {submitCityAsHidden && nameCity ? <input type="hidden" name={nameCity} value={city} /> : null}
          <input
            type="text"
            name={submitCityAsHidden && nameCity ? undefined : nameCity}
            value={cityInputDisplay}
            onChange={(e) => {
              onCityChange(e.target.value)
              setListOpen(true)
              setHighlight(0)
            }}
            onClick={() => {
              if (isAllCities && includeAllCitiesOption) onCityChange('')
            }}
            onFocus={() => {
              if (isAllUf) return
              if (uf && !muniLoading && (municipios.length > 0 || showTodasRow)) setListOpen(true)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setListOpen(false)
                return
              }
              if (isAllCities) return
              if (!listOpen || listItemCount === 0) return
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setHighlight((h) => Math.min(h + 1, listItemCount - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setHighlight((h) => Math.max(h - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                if (showTodasRow && highlight === 0) {
                  onCityChange('_all')
                  setListOpen(false)
                } else if (showTodasRow && highlight > 0) {
                  onPickCity(filteredCities[highlight - 1]!)
                } else if (!showTodasRow && filteredCities[highlight]) {
                  onPickCity(filteredCities[highlight]!)
                }
              }
            }}
            autoComplete="off"
            placeholder={
              isAllUf
                ? 'Todas as cidades (selecionado)'
                : uf
                  ? 'Digite ou escolha na lista'
                  : 'Selecione o estado acima'
            }
            disabled={isAllUf || (!includeAllStateOption && !uf)}
            readOnly={isAllCities && includeAllCitiesOption}
            className={fieldClass + (isAllCities && includeAllCitiesOption ? ' cursor-pointer' : '')}
            aria-autocomplete="list"
            aria-expanded={listOpen}
            aria-controls={listboxId}
          />
          {muniLoading && (
            <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
              <Loader2 className={`h-4 w-4 animate-spin ${loaderIconClass}`} />
            </div>
          )}
          {showCitySuggestList && (
            <ul
              id={listboxId}
              role="listbox"
              className={suggestionListClass}
            >
              {showTodasRow && (
                <li role="option" aria-selected={highlight === 0}>
                  <button
                    type="button"
                    className={
                      'w-full cursor-pointer px-3 py-2 text-left text-sm ' +
                      (highlight === 0 ? suggestionItemHighlightClass : suggestionItemClass)
                    }
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onCityChange('_all')
                      setListOpen(false)
                      setHighlight(0)
                    }}
                  >
                    Todas as cidades
                  </button>
                </li>
              )}
              {filteredCities.map((nome, i) => {
                const offset = showTodasRow ? 1 : 0
                const idx = i + offset
                return (
                  <li key={nome} role="option" aria-selected={idx === highlight}>
                    <button
                      type="button"
                      className={
                        'w-full cursor-pointer px-3 py-2 text-left text-sm ' +
                        (idx === highlight ? suggestionItemHighlightClass : suggestionItemClass)
                      }
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onPickCity(nome)}
                    >
                      {nome}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        {muniError && (
          <span className={errorTextClass}>
            Falha ao carregar cidades. Tente outro UF ou recarregue.
          </span>
        )}
        {showDica && uf && !muniLoading && municipios.length > 0 && (
          <p className={helpTextClass}>
            {dicaText}
          </p>
        )}
      </div>
    </div>
  )
}
