import { NextRequest, NextResponse } from 'next/server'
import {
  deleteCurrentUserPushDevice,
  parsePushRegisterBody,
  upsertCurrentUserPushDevice,
} from '@/lib/push/devices'

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const parsed = parsePushRegisterBody(body)
  if ('error' in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const result = await upsertCurrentUserPushDevice(parsed)
  if ('error' in result) {
    const status = result.error === 'Não autenticado.' ? 401 : 500
    return NextResponse.json({ error: result.error }, { status })
  }
  return NextResponse.json({ success: true })
}

export async function DELETE(request: NextRequest) {
  const body = await request.json().catch(() => ({}))
  const token =
    body && typeof body === 'object' && typeof (body as { token?: unknown }).token === 'string'
      ? ((body as { token: string }).token)
      : null

  const result = await deleteCurrentUserPushDevice(token)
  if ('error' in result) {
    const status = result.error === 'Não autenticado.' ? 401 : 500
    return NextResponse.json({ error: result.error }, { status })
  }
  return NextResponse.json({ success: true })
}
