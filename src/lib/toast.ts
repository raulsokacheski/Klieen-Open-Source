import { toast as sonnerToast, type ExternalToast } from 'sonner'

/** Duração padrão de toasts efêmeros (sucesso, erro avulso). */
export const TOAST_DEFAULT_DURATION = 5000

/** Duração de confirmação de autosave — curta para não atrapalhar edição. */
export const TOAST_AUTOSAVE_DURATION = 2800

type ToastOptions = ExternalToast

function withDefaults(options?: ToastOptions): ToastOptions {
  return { duration: TOAST_DEFAULT_DURATION, ...options }
}

function autosaveIds(scope: string) {
  return {
    loading: `${scope}-loading`,
    success: `${scope}-autosave`,
    error: `${scope}-save-error`,
  }
}

/**
 * API centralizada de toast do KLIEEN.
 * Importe sempre daqui — não use `sonner` diretamente nos componentes.
 */
export const toast = {
  success(message: string, options?: ToastOptions) {
    return sonnerToast.success(message, withDefaults(options))
  },

  error(message: string, options?: ToastOptions) {
    return sonnerToast.error(message, withDefaults(options))
  },

  warning(message: string, options?: ToastOptions) {
    return sonnerToast.warning(message, withDefaults(options))
  },

  info(message: string, options?: ToastOptions) {
    return sonnerToast.info(message, withDefaults(options))
  },

  message(message: string, options?: ToastOptions) {
    return sonnerToast.message(message, withDefaults(options))
  },

  loading(message: string, options?: ToastOptions) {
    return sonnerToast.loading(message, options)
  },

  dismiss(id?: string | number) {
    return sonnerToast.dismiss(id)
  },

  promise: sonnerToast.promise,
  custom: sonnerToast.custom,

  /** Feedback de autosave — ids estáveis evitam empilhar toasts na mesma tela. */
  autosaved(message = 'Salvo automaticamente', scope = 'autosave', options?: ToastOptions) {
    const ids = autosaveIds(scope)
    sonnerToast.dismiss(ids.loading)
    return sonnerToast.success(message, {
      id: ids.success,
      duration: TOAST_AUTOSAVE_DURATION,
      ...options,
    })
  },

  autosaveError(message: string, scope = 'autosave', options?: ToastOptions) {
    const ids = autosaveIds(scope)
    sonnerToast.dismiss(ids.loading)
    return sonnerToast.error(message, {
      id: ids.error,
      ...withDefaults(options),
    })
  },

  autosaveLoading(scope = 'autosave', message = 'Salvando…', options?: ToastOptions) {
    const ids = autosaveIds(scope)
    return sonnerToast.loading(message, { id: ids.loading, ...options })
  },

  dismissAutosave(scope = 'autosave') {
    const ids = autosaveIds(scope)
    sonnerToast.dismiss(ids.loading)
    sonnerToast.dismiss(ids.success)
    sonnerToast.dismiss(ids.error)
  },
}

export type ActionToastResult = { error?: string; success?: boolean }

/** Trata retorno típico de server actions com toast padronizado. */
export function notifyActionResult(
  result: ActionToastResult,
  options?: {
    successMessage?: string
    scope?: string
    onSuccess?: () => void
    onError?: (message: string) => void
  },
): boolean {
  if (result.error) {
    if (options?.scope) toast.autosaveError(result.error, options.scope)
    else toast.error(result.error)
    options?.onError?.(result.error)
    return false
  }

  if (result.success === false) return false

  if (options?.successMessage) {
    if (options?.scope) toast.autosaved(options.successMessage, options.scope)
    else toast.success(options.successMessage)
  }

  options?.onSuccess?.()
  return true
}
