import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'
import { loadActiveBusinessBySlug } from '@/lib/api/load-active-business-by-slug'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  if (!slug) {
    return NextResponse.json({ error: 'Missing slug' }, { status: 400 })
  }

  const supabase = createMobileClient()

  const loaded = await loadActiveBusinessBySlug<{
    id: string
    name: string
    phone: string | null
    whatsapp: string | null
    email: string | null
    street: string | null
    number: string | null
    complement: string | null
    neighborhood: string | null
    city: string | null
    state: string | null
    zip_code: string | null
    slug: string
    description: string | null
    profession: string | null
    practice_areas: string[] | null
    specialty: string | null
    avatar_url: string | null
    banner_url: string | null
    website: string | null
    instagram: string | null
    facebook: string | null
    allow_dependent_scheduling: boolean | null
  }>(
    supabase,
    slug,
    `
      id, name, phone, whatsapp, email,
      street, number, complement, neighborhood, city, state, zip_code,
      slug, description, profession, practice_areas, specialty, avatar_url, banner_url,
      website, instagram, facebook,
      allow_dependent_scheduling, account_status
    `,
  )
  if (!loaded.ok) return loaded.response
  const biz = loaded.business

  const { data: workingDays } = await supabase
    .from('business_working_days')
    .select('day_of_week, is_open, open_time, close_time')
    .eq('business_id', biz.id)
    .is('location_id', null)
    .order('day_of_week')

  const practice_areas = normalizePracticeAreas(biz.practice_areas)
  const profession = biz.profession ?? null
  const specialtyCompat =
    professionalOneLineLabel(profession, practice_areas, biz.specialty) ??
    biz.specialty ??
    profession

  return NextResponse.json({
    ...biz,
    practice_areas,
    specialty: specialtyCompat,
    working_days: workingDays ?? [],
  })
}
