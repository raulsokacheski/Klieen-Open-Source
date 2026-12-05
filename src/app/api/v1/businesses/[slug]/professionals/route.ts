import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'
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
    .from('business_professionals')
    .select('id, name, profession, professional_registry, practice_areas, specialty, avatar_url')
    .eq('business_id', biz.id)
    .eq('is_active', true)
    .eq('show_on_public_page', true)
    .order('name')

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch professionals' }, { status: 500 })
  }

  const mapped = (data ?? []).map((row: {
    id: string
    name: string
    profession: string | null
    professional_registry: string | null
    practice_areas: unknown
    specialty: string | null
    avatar_url: string | null
  }) => {
    const practice_areas = normalizePracticeAreas(row.practice_areas)
    const profession = row.profession ?? null
    const registry = row.professional_registry?.trim() || null
    const specialtyCompat =
      professionalOneLineLabel(profession, practice_areas, row.specialty, registry) ??
      row.specialty ??
      profession
    return {
      ...row,
      practice_areas,
      specialty: specialtyCompat,
    }
  })

  return NextResponse.json(mapped)
}
