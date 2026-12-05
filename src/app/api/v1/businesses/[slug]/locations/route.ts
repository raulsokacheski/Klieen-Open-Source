import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'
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

  const { data, error } = await supabase
    .from('business_locations')
    .select('id, name, phone, address_street, address_number, address_district, address_zip, address_city, address_state, is_main')
    .eq('business_id', biz.id)
    .eq('is_active', true)
    .order('is_main', { ascending: false })

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch locations' }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}
