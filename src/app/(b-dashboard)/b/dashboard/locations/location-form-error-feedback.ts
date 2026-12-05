import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '@/lib/toast'

export const LOCATION_FIELD_IDS = {
  name: 'loc-name',
  phone: 'loc-phone',
  zip: 'loc-zip',
  street: 'loc-street',
  number: 'loc-number',
  googleMaps: 'loc-google-maps',
  mapSection: 'loc-map-section',
  cover: 'loc-cover',
  instagram: 'loc-instagram',
  facebook: 'loc-facebook',
  website: 'loc-website',
  publicBookingRedirectUrl: 'loc-public-booking-redirect-url',
} as const

type FormErrorInput = {
  formError?: string | null
  mobileStepError?: string | null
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

export function resolveLocationFormFieldId(message: string): string | null {
  const m = message.toLowerCase()

  if (m.includes('nome é obrigatório')) return LOCATION_FIELD_IDS.name
  if (m.includes('telefone')) return LOCATION_FIELD_IDS.phone
  if (m.includes('cep')) return LOCATION_FIELD_IDS.zip
  if (
    m.includes('google maps') ||
    m.includes('link do google') ||
    m.includes('link inválido') ||
    m.includes('link curto') ||
    m.includes('link expandido') ||
    m.includes('redirecionamento') ||
    m.includes('tempo esgotado ao expandir') ||
    m.includes('código iframe') ||
    m.includes('iframe')
  ) {
    return LOCATION_FIELD_IDS.googleMaps
  }
  if (m.includes('mapa') || m.includes('pin') || m.includes('coordenad') || m.includes('posição')) {
    return LOCATION_FIELD_IDS.mapSection
  }
  if (m.includes('instagram')) return LOCATION_FIELD_IDS.instagram
  if (m.includes('facebook')) return LOCATION_FIELD_IDS.facebook
  if (m.includes('site') || m.includes('website')) return LOCATION_FIELD_IDS.website
  if (m.includes('link de agendamento')) return LOCATION_FIELD_IDS.publicBookingRedirectUrl

  return null
}

function pickPrimaryError(errors: FormErrorInput): string | null {
  return errors.formError ?? errors.mobileStepError ?? null
}

function buildFeedbackFromPrimary(primary: string) {
  const fieldId = resolveLocationFormFieldId(primary)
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

export function scrollToLocationFormError(message: string | null | undefined) {
  if (!message) return
  const fieldId = resolveLocationFormFieldId(message)
  const fieldEl = fieldId ? document.getElementById(fieldId) : null
  if (fieldEl) {
    scrollToElement(fieldEl)
    return
  }
  scrollToElement(document.querySelector('[data-loc-form-error-banner]'))
}

export function useLocationFormErrorFeedback(errors: FormErrorInput) {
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

    scrollToLocationFormError(primary)
  }, [errors.formError, errors.mobileStepError])

  return {
    fieldErrors,
    generalError,
    clearFieldError,
    clearFormErrors,
  }
}
