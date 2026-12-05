import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '@/lib/toast'

export const RECORD_FIELD_IDS = {
  name: 'ficha-name',
  description: 'ficha-description',
  newName: 'ficha-new-name',
} as const

type FormErrorInput = {
  formError?: string | null
}

function scrollToElement(target: Element | null | undefined) {
  if (!target) return
  requestAnimationFrame(() => {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      target.focus({ preventScroll: true })
      return
    }
    if (target instanceof HTMLElement && target.tabIndex >= 0) {
      target.focus({ preventScroll: true })
    }
  })
}

export function resolveRecordFormFieldId(
  message: string,
  nameFieldId: string = RECORD_FIELD_IDS.name,
): string | null {
  const m = message.toLowerCase()

  if (m.includes('nome')) return nameFieldId
  if (m.includes('descrição') || m.includes('descricao')) return RECORD_FIELD_IDS.description

  return null
}

function buildFeedbackFromPrimary(primary: string, nameFieldId: string) {
  const fieldId = resolveRecordFormFieldId(primary, nameFieldId)
  if (fieldId) {
    return {
      fieldErrors: { [fieldId]: primary },
      generalError: null as string | null,
    }
  }
  return {
    fieldErrors: {} as Record<string, string>,
    generalError: primary,
  }
}

export function scrollToRecordFormError(
  message: string | null | undefined,
  nameFieldId: string = RECORD_FIELD_IDS.name,
) {
  if (!message) return
  const fieldId = resolveRecordFormFieldId(message, nameFieldId)
  const fieldEl = fieldId ? document.getElementById(fieldId) : null
  if (fieldEl) {
    scrollToElement(fieldEl)
    return
  }
  scrollToElement(document.querySelector('[data-ficha-form-error-banner]'))
}

export function useRecordFormErrorFeedback(
  errors: FormErrorInput,
  options?: { nameFieldId?: string },
) {
  const nameFieldId = options?.nameFieldId ?? RECORD_FIELD_IDS.name
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [generalError, setGeneralError] = useState<string | null>(null)
  const lastNotifiedRef = useRef<string | null>(null)

  const clearFieldError = useCallback((fieldId: string) => {
    setFieldErrors((prev) => {
      if (!prev[fieldId]) return prev
      const next = { ...prev }
      delete next[fieldId]
      return next
    })
  }, [])

  const clearFormErrors = useCallback(() => {
    setFieldErrors({})
    setGeneralError(null)
    lastNotifiedRef.current = null
  }, [])

  useEffect(() => {
    const primary = errors.formError ?? null
    if (!primary) {
      setFieldErrors({})
      setGeneralError(null)
      lastNotifiedRef.current = null
      return
    }

    const feedback = buildFeedbackFromPrimary(primary, nameFieldId)
    setFieldErrors(feedback.fieldErrors)
    setGeneralError(feedback.generalError)

    if (lastNotifiedRef.current !== primary) {
      lastNotifiedRef.current = primary
      toast.error(primary)
    }

    scrollToRecordFormError(primary, nameFieldId)
  }, [errors.formError, nameFieldId])

  return {
    fieldErrors,
    generalError,
    clearFieldError,
    clearFormErrors,
  }
}
