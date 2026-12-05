'use client'

import { useFormStatus } from 'react-dom'
import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { isNativeCapacitor } from '@/lib/mobile/is-native-capacitor'
import { openNativeBrowser } from '@/lib/mobile/open-native-browser'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  )
}

function GoogleSubmitButton({ loading }: { loading?: boolean }) {
  const { pending } = useFormStatus()
  const busy = loading || pending

  return (
    <button
      className="w-full flex items-center justify-center gap-3 min-h-12 py-3 px-4 bg-[#f2f3f8] rounded-xl hover:bg-[#e6e8ed] transition-colors active:scale-[0.98] disabled:opacity-60 cursor-pointer"
      type="submit"
      disabled={busy}
    >
      {busy ? <Loader2 className="w-5 h-5 animate-spin text-[#707880]" /> : <GoogleIcon />}
      <span className="text-sm font-semibold text-[#191c1f]">Google</span>
    </button>
  )
}

type DividerLabelProps = {
  className?: string
  labelClassName?: string
}

export function AuthOrContinueDivider({
  className = 'my-8',
  labelClassName = 'bg-white/80 backdrop-blur-sm',
}: DividerLabelProps) {
  return (
    <section
      className={`relative py-1 ${className}`}
      aria-label="Outras formas de acesso"
    >
      <span aria-hidden="true" className="absolute inset-0 flex items-center">
        <span className="w-full border-t border-[#c0c7d0]/30" />
      </span>
      <p className="relative flex justify-center text-sm m-0">
        <span className={`px-3 sm:px-4 text-[#40484f] font-medium ${labelClassName}`}>
          Ou continue com
        </span>
      </p>
    </section>
  )
}

export function AuthFooterDivider({ className = 'mt-10 mb-6' }: { className?: string }) {
  return <hr className={`border-0 border-t border-[#c0c7d0]/30 ${className}`} aria-hidden="true" />
}

type AuthGoogleSectionProps = {
  next?: string | null
  dividerClassName?: string
  labelClassName?: string
  compact?: boolean
  /** Exibe campo de código beta no form do Google. */
  betaGateEnabled?: boolean
}

/**
 * No app nativo: abre Google OAuth no Chrome Custom Tabs (Browser plugin).
 * WebView sozinho recebe 403 disallowed_useragent do Google.
 */
async function startNativeGoogleOAuth(form: HTMLFormElement): Promise<void> {
  const fd = new FormData(form)
  fd.set('client', 'capacitor')

  const res = await fetch('/api/auth/google', {
    method: 'POST',
    body: fd,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Klieen-Client': 'capacitor',
    },
  })

  const data = (await res.json().catch(() => null)) as
    | { url?: string; error?: string }
    | null

  if (!res.ok || !data?.url) {
    const msg = data?.error ?? 'Erro ao autenticar com Google.'
    window.location.assign(`/login?message=${encodeURIComponent(msg)}`)
    return
  }

  const opened = await openNativeBrowser(data.url)
  if (!opened) {
    window.location.assign(
      `/login?message=${encodeURIComponent(
        'Browser nativo indisponível. Reinstale o app ou use e-mail/senha.',
      )}`,
    )
  }
}

export function AuthGoogleSection({
  next,
  dividerClassName,
  labelClassName,
  compact = false,
  betaGateEnabled = false,
}: AuthGoogleSectionProps) {
  const dividerMargin = dividerClassName ?? (compact ? 'my-0' : 'my-6 sm:my-8')
  const stackGap = compact ? 'gap-3 sm:gap-3.5' : 'gap-4 sm:gap-4'
  const [nativeLoading, setNativeLoading] = useState(false)

  // Sandbox Postgres local: OAuth Google é stub (pg-auth). Só mostra se ligado explicitamente.
  if (process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED !== '1') {
    return null
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    // Sempre interceptar no WebView nativo — form POST cairia no Google dentro
    // do WebView e o Google responde 403 disallowed_useragent.
    if (!isNativeCapacitor()) return
    e.preventDefault()
    setNativeLoading(true)
    try {
      await startNativeGoogleOAuth(e.currentTarget)
    } catch {
      window.location.assign(
        `/login?message=${encodeURIComponent('Erro ao abrir login Google.')}`,
      )
    } finally {
      setNativeLoading(false)
    }
  }

  return (
    <div className={`flex flex-col ${stackGap}`}>
      <AuthOrContinueDivider className={dividerMargin} labelClassName={labelClassName} />
      <form
        action="/api/auth/google"
        method="post"
        className="m-0 space-y-3"
        onSubmit={onSubmit}
      >
        {next ? <input type="hidden" name="next" value={next} /> : null}
        {betaGateEnabled ? (
          <div className="space-y-1.5">
            <label htmlFor="google-beta_code" className="text-xs font-semibold text-[#40484f]">
              Código beta <span className="text-[#93000a]">*</span>
            </label>
            <input
              id="google-beta_code"
              name="beta_code"
              required
              placeholder="Ex.: BETA2026"
              className="w-full min-h-11 rounded-xl bg-[#e6e8ed] px-4 py-2.5 font-mono text-sm uppercase tracking-wide text-[#191c1f] placeholder:normal-case placeholder:text-[#707880]/60 focus:ring-2 focus:ring-[#005061]"
              autoComplete="off"
            />
          </div>
        ) : null}
        <GoogleSubmitButton loading={nativeLoading} />
      </form>
    </div>
  )
}
