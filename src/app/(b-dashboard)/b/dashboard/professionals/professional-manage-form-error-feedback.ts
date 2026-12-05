import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '@/lib/toast'

export const PROFESSIONAL_MANAGE_FIELD_IDS = {
  tempLocation: 'prof-manage-temp-location',
  tempDates: 'prof-manage-temp-dates',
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

export function resolveProfessionalManageFieldId(message: string): string | null {
  const m = message.toLowerCase()

  if (m.includes('unidade')) return PROFESSIONAL_MANAGE_FIELD_IDS.tempLocation
  if (m.includes('data') || m.includes('calendário') || m.includes('calendario')) {
    return PROFESSIONAL_MANAGE_FIELD_IDS.tempDates
  }
  if (m.includes('serviço') || m.includes('servico')) return PROFESSIONAL_MANAGE_FIELD_IDS.tempLocation

  return null
}

function buildFeedbackFromPrimary(primary: string) {
  const fieldId = resolveProfessionalManageFieldId(primary)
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

export function scrollToProfessionalManageFormError(message: string | null | undefined) {
  if (!message) return
  const fieldId = resolveProfessionalManageFieldId(message)
  const fieldEl = fieldId ? document.getElementById(fieldId) : null
  if (fieldEl) {
    scrollToElement(fieldEl)
    return
  }
  scrollToElement(document.querySelector('[data-prof-manage-error-banner]'))
}

export function useProfessionalManageFormErrorFeedback(errors: FormErrorInput) {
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

    const feedback = buildFeedbackFromPrimary(primary)
    setFieldErrors(feedback.fieldErrors)
    setGeneralError(feedback.generalError)

    if (lastNotifiedRef.current !== primary) {
      lastNotifiedRef.current = primary
      toast.error(primary)
    }

    scrollToProfessionalManageFormError(primary)
  }, [errors.formError])

  return {
    fieldErrors,
    generalError,
    clearFieldError,
    clearFormErrors,
  }
}
