import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '@/lib/toast'

export type ProfessionalFormScrollContext = {
  idPrefix: string
  phoneId: string
  prescriptionPhoneId: string
  inviteId: string
  inviteConfirmId: string
  publicDescId: string
}

type FormErrorScrollInput = {
  serverError?: string | null
  uploadError?: string | null
  invitePairError?: string | null
  inviteSendError?: string | null
  tempError?: string | null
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

/** Mapeia mensagem de erro do servidor/cliente para o id do campo correspondente. */
export function resolveProfessionalFormFieldId(
  ctx: ProfessionalFormScrollContext,
  message: string,
): string | null {
  const m = message.toLowerCase()

  if (m.includes('nome é obrigatório') || m.includes('nome do profissional')) {
    return `${ctx.idPrefix}-name`
  }
  if (m.includes('registro profissional')) {
    return `${ctx.idPrefix}-professional-registry`
  }
  if (m.includes('telefone para receita')) return ctx.prescriptionPhoneId
  if (m.includes('telefone')) return ctx.phoneId
  if (
    m.includes('e-mails de convite não coincidem') ||
    m.includes('os e-mails não coincidem') ||
    m.includes('preencha o e-mail e a confirmação') ||
    m.includes('preencha o e-mail de convite e a confirmação')
  ) {
    return ctx.inviteConfirmId
  }
  if (
    m.includes('e-mail de convite') ||
    m.includes('e-mail é obrigatório') ||
    m.includes('informe um e-mail válido') ||
    m.includes('aguarde a verificação do e-mail')
  ) {
    return ctx.inviteId
  }
  if (m.includes('instagram')) return `${ctx.idPrefix}-instagram`
  if (m.includes('facebook')) return `${ctx.idPrefix}-facebook`
  if (m.includes('linkedin')) return `${ctx.idPrefix}-linkedin`
  if (m.includes('descrição')) return ctx.publicDescId
  if (m.includes('unidade')) return 'temp-locations'

  return null
}

export function scrollToProfessionalFormError(
  ctx: ProfessionalFormScrollContext,
  message: string | null | undefined,
  options?: { kind?: 'upload' | 'banner' },
) {
  if (!message && options?.kind !== 'upload') return

  if (options?.kind === 'upload') {
    scrollToElement(document.querySelector('[data-prof-form-media]'))
    return
  }

  if (!message) return

  const fieldId = resolveProfessionalFormFieldId(ctx, message)
  const fieldEl = fieldId ? document.getElementById(fieldId) : null
  if (fieldEl) {
    scrollToElement(fieldEl)
    return
  }

  scrollToElement(document.querySelector('[data-prof-form-error-banner]'))
}

function pickPrimaryError(errors: FormErrorScrollInput): string | null {
  return (
    errors.uploadError ??
    errors.invitePairError ??
    errors.inviteSendError ??
    errors.tempError ??
    errors.serverError ??
    null
  )
}

function buildFeedbackFromPrimary(
  ctx: ProfessionalFormScrollContext,
  primary: string,
  isUpload: boolean,
) {
  if (isUpload) {
    return {
      fieldErrors: {} as Record<string, string>,
      generalError: null as string | null,
      mediaError: primary,
      scrollKind: 'upload' as const,
    }
  }

  const fieldId = resolveProfessionalFormFieldId(ctx, primary)
  if (fieldId) {
    return {
      fieldErrors: { [fieldId]: primary },
      generalError: null,
      mediaError: null,
      scrollKind: undefined,
    }
  }

  return {
    fieldErrors: {},
    generalError: primary,
    mediaError: null,
    scrollKind: 'banner' as const,
  }
}

export function useProfessionalFormErrorFeedback(
  ctx: ProfessionalFormScrollContext,
  errors: FormErrorScrollInput,
) {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [generalError, setGeneralError] = useState<string | null>(null)
  const [mediaError, setMediaError] = useState<string | null>(null)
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
    setMediaError(null)
    lastNotifiedRef.current = null
  }, [])

  useEffect(() => {
    const primary = pickPrimaryError(errors)
    if (!primary) {
      setFieldErrors({})
      setGeneralError(null)
      setMediaError(null)
      lastNotifiedRef.current = null
      return
    }

    const feedback = buildFeedbackFromPrimary(ctx, primary, Boolean(errors.uploadError))
    setFieldErrors(feedback.fieldErrors)
    setGeneralError(feedback.generalError)
    setMediaError(feedback.mediaError)

    if (lastNotifiedRef.current !== primary) {
      lastNotifiedRef.current = primary
      toast.error(primary)
    }

    if (feedback.scrollKind === 'upload') {
      scrollToProfessionalFormError(ctx, primary, { kind: 'upload' })
      return
    }

    scrollToProfessionalFormError(ctx, primary, {
      kind: feedback.scrollKind,
    })
  }, [
    ctx.idPrefix,
    ctx.phoneId,
    ctx.prescriptionPhoneId,
    ctx.inviteId,
    ctx.inviteConfirmId,
    ctx.publicDescId,
    errors.serverError,
    errors.uploadError,
    errors.invitePairError,
    errors.inviteSendError,
    errors.tempError,
  ])

  return {
    fieldErrors,
    generalError,
    mediaError,
    clearFieldError,
    clearFormErrors,
  }
}

/** @deprecated Use useProfessionalFormErrorFeedback */
export const useProfessionalFormErrorScroll = useProfessionalFormErrorFeedback
