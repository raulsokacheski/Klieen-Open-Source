import 'server-only'

import { NextResponse } from 'next/server'

import { getAdminUser } from '@/lib/admin-auth'
import { createClient } from '@/lib/db-client/server'

export const LOG_EXPORT_PAGE_SIZE = 1000
export const LOG_EXPORT_MAX_ROWS = 20_000

export async function requireAdminLogExportAccess(): Promise<
  { ok: true; userId: string } | NextResponse
> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  }

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') {
    return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  }

  return { ok: true, userId: user.id }
}

export function logExportFilename(prefix: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return `${prefix}-${stamp}.json`
}

export function jsonAttachmentResponse(body: unknown, filename: string): NextResponse {
  const json = JSON.stringify(body, null, 2)
  return new NextResponse(json, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
