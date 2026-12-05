import { NextResponse } from 'next/server'

import { resolveSignedProntuarioFileUrl } from '@/lib/prontuario/signed-file-url.server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get('path')?.trim()
  if (!path) {
    return NextResponse.json({ error: 'Parâmetro path obrigatório.' }, { status: 400 })
  }

  const result = await resolveSignedProntuarioFileUrl(path)
  if (result.error) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status ?? 403 },
    )
  }

  return NextResponse.json({ url: result.url })
}
