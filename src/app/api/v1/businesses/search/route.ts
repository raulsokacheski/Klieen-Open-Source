import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'
import { enforceRateLimit } from '@/lib/security/rate-limit'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MIN_QUERY_LENGTH = 2

export async function GET(req: NextRequest) {
  const rateLimited = await enforceRateLimit(req, 'business-search', 20, 60)
  if (rateLimited) return rateLimited

  const { searchParams } = req.nextUrl

  const q = (searchParams.get('q') ?? '').trim()
  const limitRaw = parseInt(searchParams.get('limit') ?? String(DEFAULT_LIMIT), 10)
  const limit = isNaN(limitRaw) || limitRaw <= 0 ? DEFAULT_LIMIT : Math.min(limitRaw, MAX_LIMIT)

  if (q.length < MIN_QUERY_LENGTH) {
    return NextResponse.json(
      { error: `Query must be at least ${MIN_QUERY_LENGTH} characters` },
      { status: 400 }
    )
  }

  const supabase = createMobileClient()

  const { data, error } = await supabase.rpc('search_businesses', {
    q,
    max_results: limit,
  })

  if (error) {
    console.error('[search_businesses]', error)
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}
