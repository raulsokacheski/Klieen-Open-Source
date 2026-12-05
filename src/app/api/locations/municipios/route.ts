import { NextRequest, NextResponse } from 'next/server'

/**
 * Municípios do estado (IBGE) — query `id` = id numérico do estado (ex.: 35 = SP).
 */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim() ?? ''
  if (!/^\d{1,3}$/.test(id)) {
    return NextResponse.json({ error: 'Parâmetro id do estado inválido.' }, { status: 400 })
  }

  const url = `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${id}/municipios?orderBy=nome`
  try {
    const res = await fetch(url, {
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) {
      return NextResponse.json(
        { error: 'Não foi possível carregar municípios.' },
        { status: 502 },
      )
    }
    const data = (await res.json()) as Array<{ nome: string }>
    if (!Array.isArray(data)) {
      return NextResponse.json({ error: 'Resposta inválida do IBGE.' }, { status: 502 })
    }
    const nomes = data.map((m) => String(m.nome ?? '').trim()).filter(Boolean)
    return NextResponse.json(nomes, {
      headers: { 'Cache-Control': 'public, s-maxage=86400' },
    })
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível carregar municípios.' },
      { status: 502 },
    )
  }
}
