import { type NextRequest } from 'next/server'
import { handleAuthCallback } from '@/lib/auth/handle-auth-callback'

/** Callback dedicado ao link de recuperação de senha (path fixo — não depende de query `next`). */
export async function GET(request: NextRequest) {
  return handleAuthCallback(request, { defaultNext: '/reset-password' })
}
