import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import { loadActiveBusinessBySlug } from '@/lib/api/load-active-business-by-slug'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params

  const supabase = createMobileClient()

  const loaded = await loadActiveBusinessBySlug<{ id: string }>(
    supabase,
    slug,
    'id, account_status',
  )
  if (!loaded.ok) return loaded.response
  const biz = loaded.business

  const { data: rawServices, error } = await onlyPublicBookableServices(
    supabase
      .from('business_services')
      .select('id, name, duration_min, price_cents, location_id')
      .eq('business_id', biz.id),
  )
    .order('sort_order')
    .order('name')

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch services' }, { status: 500 })
  }

  const services = await attachServiceLocationIds(supabase, rawServices ?? [])

  return NextResponse.json(services)
}
