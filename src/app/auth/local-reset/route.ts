import { NextResponse, type NextRequest } from 'next/server'

import { createAppSession } from '@/lib/auth/app-session-store'
import { consumePasswordResetToken } from '@/lib/auth/password-reset'

/** Abre a sessão local a partir do link de desenvolvimento e leva à nova senha. */
export async function GET(request: NextRequest) {
  const token = new URL(request.url).searchParams.get('token') ?? ''
  const user = await consumePasswordResetToken(token)
  if (!user) {
    const expired = new URL('/forgot-password', request.url)
    expired.searchParams.set('error', 'Link inválido ou expirado. Solicite outro.')
    return NextResponse.redirect(expired)
  }
  await createAppSession(user.id, user.isBusinessAccount)
  return NextResponse.redirect(new URL('/reset-password', request.url))
}
