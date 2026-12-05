'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { lookupCEP } from '@/lib/actions/business'

const BR_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]

export function formatCepInput(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 5) return d
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

type AsyncStatus = 'idle' | 'loading' | 'valid' | 'invalid'

export type CepAddressValues = {
  zip: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
}

type CepAddressFieldsProps = {
  values: CepAddressValues
  onChange: (patch: Partial<CepAddressValues>) => void
  required?: boolean
  inputClassName: string
  labelClassName?: string
  namePrefix?: string
}

export function CepAddressFields({
  values,
  onChange,
  required = false,
  inputClassName,
  labelClassName = 'text-sm font-medium text-[#40484f] px-1',
  namePrefix = '',
}: CepAddressFieldsProps) {
  const [cepStatus, setCepStatus] = useState<AsyncStatus>('idle')
  const [cepMsg, setCepMsg] = useState('')
  const [cityStateLocked, setCityStateLocked] = useState(false)
  const cepTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastLockedCepRef = useRef('')

  const field = (key: string) => (namePrefix ? `${namePrefix}${key}` : key)
  const lockedFieldClass = `${inputClassName} opacity-70 cursor-not-allowed`

  useEffect(() => {
    return () => {
      if (cepTimer.current) clearTimeout(cepTimer.current)
    }
  }, [])

  const runCepLookup = async (raw: string) => {
    if (raw.length !== 8) {
      setCepStatus('invalid')
      setCepMsg('CEP deve ter 8 dígitos.')
      return
    }
    setCepStatus('loading')
    setCepMsg('Buscando endereço...')
    const result = await lookupCEP(raw)
    if (result.found) {
      setCepStatus('valid')
      setCepMsg('Endereço encontrado ✓')
      const city = result.data.city || values.city
      const state = result.data.state || values.state
      onChange({
        street: result.data.street || values.street,
        complement: result.data.complement || values.complement,
        neighborhood: result.data.neighborhood || values.neighborhood,
        city,
        state,
      })
      if (city && state) {
        setCityStateLocked(true)
        lastLockedCepRef.current = raw
      }
    } else {
      setCepStatus('invalid')
      setCepMsg(result.message)
      setCityStateLocked(false)
      lastLockedCepRef.current = ''
    }
  }

  const handleCepChange = (value: string) => {
    const formatted = formatCepInput(value)
    onChange({ zip: formatted })

    if (cepTimer.current) clearTimeout(cepTimer.current)
    const raw = formatted.replace(/\D/g, '')
    if (raw.length < 8) {
      setCepStatus('idle')
      setCepMsg('')
      setCityStateLocked(false)
      lastLockedCepRef.current = ''
      return
    }
    if (raw !== lastLockedCepRef.current) {
      setCityStateLocked(false)
    }
    cepTimer.current = setTimeout(() => void runCepLookup(raw), 600)
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:col-span-2">
        <div className="space-y-2">
          <label className={labelClassName} htmlFor={field('zip_code')}>
            CEP {required && '*'}
          </label>
          <CepAsyncInput
            id={field('zip_code')}
            name={field('zip_code')}
            placeholder="00000-000"
            maxLength={9}
            value={values.zip}
            onChange={(e) => handleCepChange(e.target.value)}
            status={cepStatus}
            message={cepMsg}
            onRetry={(raw) => void runCepLookup(raw)}
            required={required}
            minDigits={8}
            inputClassName={inputClassName}
          />
        </div>
        <div className="space-y-2 md:col-span-2">
          <label className={labelClassName} htmlFor={field('street')}>
            Logradouro {required && '*'}
          </label>
          <input
            id={field('street')}
            name={field('street')}
            type="text"
            required={required}
            placeholder="Rua, Avenida..."
            value={values.street}
            onChange={(e) => onChange({ street: e.target.value })}
            className={inputClassName}
            autoComplete="street-address"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:col-span-2">
        <div className="space-y-2">
          <label className={labelClassName} htmlFor={field('number')}>
            Número {required && '*'}
          </label>
          <input
            id={field('number')}
            name={field('number')}
            type="text"
            required={required}
            placeholder="123"
            value={values.number}
            onChange={(e) => onChange({ number: e.target.value })}
            className={inputClassName}
          />
        </div>
        <div className="space-y-2 md:col-span-2">
          <label className={labelClassName} htmlFor={field('complement')}>
            Complemento
          </label>
          <input
            id={field('complement')}
            name={field('complement')}
            type="text"
            placeholder="Sala, Andar..."
            value={values.complement}
            onChange={(e) => onChange({ complement: e.target.value })}
            className={inputClassName}
          />
        </div>
      </div>

      <div className="space-y-2 md:col-span-2">
        <label className={labelClassName} htmlFor={field('neighborhood')}>
          Bairro {required && '*'}
        </label>
        <input
          id={field('neighborhood')}
          name={field('neighborhood')}
          type="text"
          required={required}
          placeholder="Centro"
          value={values.neighborhood}
          onChange={(e) => onChange({ neighborhood: e.target.value })}
          className={inputClassName}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:col-span-2">
        <div className="space-y-2 md:col-span-2">
          <label className={labelClassName} htmlFor={field('city')}>
            Cidade {required && '*'}
            {cityStateLocked && (
              <span className="font-normal text-[#707880] ml-1">(definida pelo CEP)</span>
            )}
          </label>
          {cityStateLocked ? (
            <>
              <input type="hidden" name={field('city')} value={values.city} />
              <input
                id={field('city')}
                type="text"
                readOnly
                tabIndex={-1}
                value={values.city}
                className={lockedFieldClass}
                autoComplete="address-level2"
              />
            </>
          ) : (
            <input
              id={field('city')}
              name={field('city')}
              type="text"
              required={required}
              placeholder="São Paulo"
              value={values.city}
              onChange={(e) => onChange({ city: e.target.value })}
              className={inputClassName}
              autoComplete="address-level2"
            />
          )}
        </div>
        <div className="space-y-2">
          <label className={labelClassName} htmlFor={field('state')}>
            UF {required && '*'}
            {cityStateLocked && (
              <span className="font-normal text-[#707880] ml-1">(definida pelo CEP)</span>
            )}
          </label>
          {cityStateLocked ? (
            <>
              <input type="hidden" name={field('state')} value={values.state} />
              <input
                id={field('state')}
                type="text"
                readOnly
                tabIndex={-1}
                value={values.state}
                className={lockedFieldClass}
                autoComplete="address-level1"
              />
            </>
          ) : (
            <select
              id={field('state')}
              name={field('state')}
              required={required}
              value={values.state}
              onChange={(e) => onChange({ state: e.target.value })}
              className={inputClassName}
              autoComplete="address-level1"
            >
              <option value="" disabled>
                UF
              </option>
              {BR_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </>
  )
}

function CepAsyncInput({
  id,
  name,
  placeholder,
  maxLength,
  value,
  onChange,
  status,
  message,
  onRetry,
  required,
  minDigits,
  inputClassName,
}: {
  id: string
  name: string
  placeholder?: string
  maxLength?: number
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  status: AsyncStatus
  message: string
  onRetry?: (rawDigits: string) => void
  required?: boolean
  minDigits?: number
  inputClassName: string
}) {
  const rawDigits = value.replace(/\D/g, '')
  const showVerify =
    onRetry && (minDigits ? rawDigits.length === minDigits : rawDigits.length > 0) && status !== 'loading'

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          placeholder={placeholder}
          maxLength={maxLength}
          value={value}
          onChange={onChange}
          required={required}
          className={`${inputClassName} ${showVerify ? 'pr-24' : 'pr-10'} ${
            status === 'valid' ? 'ring-1 ring-green-500/50' : ''
          } ${status === 'invalid' ? 'ring-1 ring-red-400/50' : ''}`}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {status === 'loading' && <Loader2 className="w-4 h-4 animate-spin text-[#005061]" />}
          {status === 'valid' && <CheckCircle2 className="w-4 h-4 text-green-600" />}
          {status === 'invalid' && <XCircle className="w-4 h-4 text-red-500" />}
          {showVerify && (
            <button
              type="button"
              onClick={() => onRetry!(rawDigits)}
              className="text-xs font-semibold text-[#005061] bg-[#b2ebff]/60 hover:bg-[#b2ebff] px-2 py-1 rounded-lg transition-colors cursor-pointer"
            >
              Verificar
            </button>
          )}
        </div>
      </div>
      {(message || (status === 'invalid' && onRetry)) && (
        <div
          className={`flex items-center gap-2 text-xs px-1 ${
            status === 'valid'
              ? 'text-green-600'
              : status === 'invalid'
                ? 'text-[#93000a]'
                : 'text-[#005061]'
          }`}
        >
          {message && <span>{message}</span>}
          {status === 'invalid' && onRetry && (
            <button
              type="button"
              onClick={() => onRetry(rawDigits)}
              className="ml-auto shrink-0 text-xs font-medium text-[#005061] hover:underline cursor-pointer"
            >
              Tentar de novo
            </button>
          )}
        </div>
      )}
    </div>
  )
}

