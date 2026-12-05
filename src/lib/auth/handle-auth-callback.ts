import { type NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isMfaGateActive } from '@/lib/auth/mfa-fallback'
import { writeSessionLifetimeBegin } from '@/lib/auth/session-lifetime'
import {
  createRouteHandlerCookieJar,
  createSupabaseRouteHandlerClient,
} from '@/lib/db-client/route-handler'
import { resolveRequestPublicOrigin } from '@/lib/request-public-origin'
import { enforceBetaGateAfterOAuth } from '@/lib/beta/signup-flow'
import { applySubscriptionMaintenanceForUser } from '@/lib/billing/asaas/subscription-maintenance'

export function toSafeNextPath(rawNext: string | null, fallback = '/home'): string {
  if (!rawNext) return fallback
  if (!rawNext.startsWith('/')) return fallback
  if (rawNext.startsWith('//')) return fallback
  return rawNext
}

/** Base URL do app para redirects de auth (sem Asaas; alinha com route handlers). */
export function getAuthCallbackBaseUrl(request: Request): string {
  return resolveRequestPublicOrigin(request).replace(/\/$/, '')
}

type AuthCallbackOptions = {
  /** Destino quando `next` não vier na URL (ex.: recuperação de senha). */
  defaultNext?: string
}

type DeferredEmailLinkType = 'invite' | 'recovery' | 'signup' | 'email_change'

function deferredConfirmPath(type: DeferredEmailLinkType, tokenHash: string): string {
  if (type === 'invite') {
    const acceptUrl = new URL('/invite/accept', 'http://local')
    acceptUrl.searchParams.set('token_hash', tokenHash)
    return `${acceptUrl.pathname}${acceptUrl.search}`
  }
  const confirmUrl = new URL('/confirm-link', 'http://local')
  confirmUrl.searchParams.set('token_hash', tokenHash)
  confirmUrl.searchParams.set('type', type)
  return `${confirmUrl.pathname}${confirmUrl.search}`
}

/**
 * Troca `code` (OAuth / PKCE) por sessão e redireciona para `next`.
 * Links de e-mail com `token_hash` (invite / recovery / signup / email_change):
 * só encaminham para página intermediária — o GET não consome o token (scanners).
 * Usado por `/auth/callback` e `/auth/callback/reset-password`.
 */
export async function handleAuthCallback(
  request: NextRequest,
  { defaultNext = '/home' }: AuthCallbackOptions = {},
): Promise<NextResponse> {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const isEmailChange = type === 'email_change'
  const isInviteFlow = type === 'invite'
  const isRecoveryFlow = type === 'recovery' || defaultNext === '/reset-password'
  const isSignupFlow = type === 'signup'
  const next = toSafeNextPath(
    searchParams.get('next'),
    type === 'recovery' ? '/reset-password' : isEmailChange ? '/settings/conta' : defaultNext,
  )
  const baseUrl = getAuthCallbackBaseUrl(request)
  const cookieJar = createRouteHandlerCookieJar()

  // Links one-shot por e-mail: não chamar verifyOtp no GET (scanners queimam o token).
  if (tokenHash) {
    let deferredType: DeferredEmailLinkType | null = null
    if (isInviteFlow) deferredType = 'invite'
    else if (isRecoveryFlow) deferredType = 'recovery'
    else if (isSignupFlow) deferredType = 'signup'
    else if (isEmailChange) deferredType = 'email_change'

    if (deferredType) {
      return cookieJar.applyTo(
        NextResponse.redirect(new URL(deferredConfirmPath(deferredType, tokenHash), baseUrl)),
      )
    }
  }

  if (isInviteFlow) {
    return cookieJar.applyTo(
      NextResponse.redirect(
        `${baseUrl}/login?message=${encodeURIComponent(
          'Link inválido ou expirado. Peça um novo convite ao responsável.',
        )}`,
      ),
    )
  }

  const supabase = createSupabaseRouteHandlerClient(request, cookieJar.collect)

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (user) {
        const betaBlock = await enforceBetaGateAfterOAuth(
          user.id,
          user.user_metadata,
          user.created_at,
        )
        if (betaBlock) {
          await supabase.auth.signOut()
          return cookieJar.applyTo(
            NextResponse.redirect(new URL(betaBlock, baseUrl)),
          )
        }
      }

      const destination = next.startsWith('/settings/conta')
        ? await appendEmailChangeMessage(next, supabase, isEmailChange || next === '/settings/conta')
        : next
      return finishAuthRedirect(supabase, destination, baseUrl, cookieJar)
    }
  }

  const fallbackMessage = isEmailChange
    ? 'Link inválido ou expirado. Solicite a alteração de e-mail novamente em Configurações → Conta.'
    : isSignupFlow
      ? 'Link inválido ou expirado. Faça o cadastro novamente ou peça um novo e-mail de confirmação.'
      : 'Link inválido ou expirado. Solicite uma nova recuperação de senha.'

  return cookieJar.applyTo(
    NextResponse.redirect(
      `${baseUrl}/login?message=${encodeURIComponent(fallbackMessage)}`,
    ),
  )
}

async function appendEmailChangeMessage(
  path: string,
  supabase: SupabaseClient,
  treatAsEmailChange: boolean,
): Promise<string> {
  if (!treatAsEmailChange) return path

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const stillPending =
    typeof user?.new_email === 'string' && user.new_email.trim() !== ''

  const message = stillPending
    ? 'Confirmação recebida. Verifique também o outro e-mail para concluir a alteração.'
    : 'E-mail alterado com sucesso.'

  const url = new URL(path, 'http://local')
  url.searchParams.set('message', message)
  return `${url.pathname}${url.search}`
}

async function finishAuthRedirect(
  supabase: SupabaseClient,
  next: string,
  baseUrl: string,
  cookieJar: ReturnType<typeof createRouteHandlerCookieJar>,
): Promise<NextResponse> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const destination = new URL(next, baseUrl)
  let response = NextResponse.redirect(destination)
  cookieJar.applyTo(response)

  if (user) {
    writeSessionLifetimeBegin(response.cookies)
    if (await isMfaGateActive(supabase, user.id)) {
      response = NextResponse.redirect(
        new URL(`/login/mfa?next=${encodeURIComponent(next)}`, baseUrl),
      )
      cookieJar.applyTo(response)
      writeSessionLifetimeBegin(response.cookies)
    } else {
      await applySubscriptionMaintenanceForUser(user.id)
    }
  }

  return response
}
