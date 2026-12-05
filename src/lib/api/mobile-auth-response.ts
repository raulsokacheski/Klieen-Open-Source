import { NextResponse } from 'next/server'
import type { MobileAuthErrorCode } from '@/lib/db-client/mobile'

export function mobileAuthErrorResponse(
  message: string,
  code: MobileAuthErrorCode | null,
): NextResponse {
  const status = code === 'mfa_required' ? 403 : 401
  return NextResponse.json(
    { error: message, ...(code ? { code } : {}) },
    { status },
  )
}
