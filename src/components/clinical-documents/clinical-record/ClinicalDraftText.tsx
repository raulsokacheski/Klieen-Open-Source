'use client'

import { normalizeUppercase } from '@/lib/clinical-documents/format/prescription-format'
import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

/**
 * Texto local enquanto o campo está focado.
 * O pai (autosave) só recebe o valor com debounce ou no blur,
 * para um payload atrasado não apagar letras no meio da palavra.
 */
function useFocusedDraftValue(
  value: string,
  onChangeValue: (next: string) => void,
  uppercase = false,
) {
  const focusedRef = useRef(false)
  const [local, setLocal] = useState(value)
  const onChangeValueRef = useRef(onChangeValue)
  onChangeValueRef.current = onChangeValue
  const toCase = (raw: string) => (uppercase ? normalizeUppercase(raw) : raw)

  useEffect(() => {
    if (!focusedRef.current) setLocal(value)
  }, [value])

  useEffect(() => {
    if (!focusedRef.current) return
    const timer = window.setTimeout(() => {
      onChangeValueRef.current(local)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [local])

  return {
    value: local,
    onFocus: () => {
      focusedRef.current = true
    },
    onBlur: (current: string) => {
      focusedRef.current = false
      onChangeValueRef.current(toCase(current))
    },
    onChange: (next: string) => {
      setLocal(toCase(next))
    },
  }
}

export function ClinicalDraftTextarea({
  value,
  onChangeValue,
  onFocus,
  onBlur,
  uppercase = false,
  autoCapitalize,
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onChangeValue: (next: string) => void
  /** Ficha clínica: grava e exibe o texto em caixa alta. */
  uppercase?: boolean
}) {
  const draft = useFocusedDraftValue(value, onChangeValue, uppercase)
  return (
    <textarea
      {...rest}
      value={draft.value}
      autoCapitalize={uppercase ? 'characters' : autoCapitalize}
      onFocus={(e) => {
        draft.onFocus()
        onFocus?.(e)
      }}
      onBlur={(e) => {
        draft.onBlur(e.currentTarget.value)
        onBlur?.(e)
      }}
      onChange={(e) => draft.onChange(e.target.value)}
    />
  )
}

export function ClinicalDraftInput({
  value,
  onChangeValue,
  onFocus,
  onBlur,
  uppercase = false,
  autoCapitalize,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onChangeValue: (next: string) => void
  /** Ficha clínica: grava e exibe o texto em caixa alta. */
  uppercase?: boolean
}) {
  const draft = useFocusedDraftValue(value, onChangeValue, uppercase)
  return (
    <input
      {...rest}
      value={draft.value}
      autoCapitalize={uppercase ? 'characters' : autoCapitalize}
      onFocus={(e) => {
        draft.onFocus()
        onFocus?.(e)
      }}
      onBlur={(e) => {
        draft.onBlur(e.currentTarget.value)
        onBlur?.(e)
      }}
      onChange={(e) => draft.onChange(e.target.value)}
    />
  )
}
