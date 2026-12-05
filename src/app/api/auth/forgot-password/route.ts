import { NextRequest, NextResponse } from 'next/server'
import { exposeLocalAuthActionLink } from '@/lib/auth/dev-email'
import { publicUrlForPath, resolveRequestPublicOrigin } from '@/lib/request-public-origin'
import {
  createRouteHandlerCookieJar,
  createSupabaseRouteHandlerClient,
} from '@/lib/db-client/route-handler'

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function redirectWithCookies(
  request: NextRequest,
  params: Record<string, string>,
  cookieJar: ReturnType<typeof createRouteHandlerCookieJar>,
): NextResponse {
  const url = publicUrlForPath(request, '/forgot-password')
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }
  return cookieJar.applyTo(NextResponse.redirect(url))
}

/**
 * POST nativo garante que o cookie PKCE (code_verifier) vá no Set-Cookie da resposta.
 * Server Actions nem sempre propagam esse cookie, quebrando exchangeCodeForSession no callback.
 */
export async function POST(request: NextRequest) {
  const formData = await request.formData()
  const email = ((formData.get('email') as string | null) ?? '').trim().toLowerCase()
  const cookieJar = createRouteHandlerCookieJar()

  if (!email || !EMAIL_FORMAT.test(email)) {
    return redirectWithCookies(request, { error: 'Informe um e-mail válido.' }, cookieJar)
  }

  const supabase = createSupabaseRouteHandlerClient(request, cookieJar.collect)
  const redirectTo = `${resolveRequestPublicOrigin(request)}/auth/callback/reset-password`
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  const actionLink = (data as { action_link?: string } | null)?.action_link
  // Link na UI só em non-prod / KLIEEN_EMAIL_MODE=log (nunca em produção sem flag).
  const localLink = exposeLocalAuthActionLink(actionLink)

  if (error) {
    const msg = error.message ?? ''
    if (
      msg.toLowerCase().includes('rate limit') ||
      msg.includes('security purposes') ||
      msg.includes('over_email_send_rate_limit')
    ) {
      return redirectWithCookies(
        request,
        { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
        cookieJar,
      )
    }
    return redirectWithCookies(
      request,
      { error: 'Não foi possível enviar o e-mail. Tente novamente.' },
      cookieJar,
    )
  }

  return redirectWithCookies(
    request,
    localLink ? { sent: '1', link: localLink } : { sent: '1' },
    cookieJar,
  )
}
