import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '@/lib/toast'

export const SERVICE_FIELD_IDS = {
  name: 'svc-name',
  duration: 'svc-duration',
  price: 'svc-price',
  locations: 'svc-locations',
  image: 'svc-image',
} as const

type FormErrorInput = {
  serverError?: string | null
  priceError?: string | null
  locationError?: string | null
  uploadError?: string | null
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

export function resolveServiceFormFieldId(message: string): string | null {
  const m = message.toLowerCase()

  if (m.includes('nome')) return SERVICE_FIELD_IDS.name
  if (m.includes('duração') || m.includes('duracao')) return SERVICE_FIELD_IDS.duration
  if (m.includes('preço') || m.includes('preco')) return SERVICE_FIELD_IDS.price
  if (m.includes('unidade')) return SERVICE_FIELD_IDS.locations
  if (m.includes('imagem') || m.includes('foto') || m.includes('envio')) return SERVICE_FIELD_IDS.image

  return null
}

function pickPrimaryError(errors: FormErrorInput): string | null {
  return (
    errors.uploadError ??
    errors.priceError ??
    errors.locationError ??
    errors.serverError ??
    null
  )
}

function buildFeedbackFromPrimary(primary: string) {
  const fieldId = resolveServiceFormFieldId(primary)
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

export function scrollToServiceFormError(message: string | null | undefined) {
  if (!message) return
  const fieldId = resolveServiceFormFieldId(message)
  const fieldEl = fieldId ? document.getElementById(fieldId) : null
  if (fieldEl) {
    scrollToElement(fieldEl)
    return
  }
  scrollToElement(document.querySelector('[data-svc-form-error-banner]'))
}

export function useServiceFormErrorFeedback(errors: FormErrorInput) {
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
    const primary = pickPrimaryError(errors)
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

    scrollToServiceFormError(primary)
  }, [errors.serverError, errors.priceError, errors.locationError, errors.uploadError])

  return {
    fieldErrors,
    generalError,
    clearFieldError,
    clearFormErrors,
  }
}
