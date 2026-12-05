import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  isPublicBusinessRowAvailable,
  PUBLIC_BUSINESS_UNAVAILABLE_MESSAGE,
} from '@/lib/business/public-business-access'

type SlugLookupResult<T> =
  | { ok: true; business: T }
  | { ok: false; response: NextResponse }

export async function loadActiveBusinessBySlug<T>(
  supabase: SupabaseClient,
  slug: string,
  select: string,
): Promise<SlugLookupResult<T>> {
  const { data, error } = await supabase
    .from('businesses')
    .select(select)
    .eq('slug', slug)
    .maybeSingle()

  if (error || !data) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Business not found' }, { status: 404 }),
    }
  }

  if (!isPublicBusinessRowAvailable(data as { account_status?: unknown })) {
    return {
      ok: false,
      response: NextResponse.json({ error: PUBLIC_BUSINESS_UNAVAILABLE_MESSAGE }, { status: 403 }),
    }
  }

  return { ok: true, business: data as T }
}
