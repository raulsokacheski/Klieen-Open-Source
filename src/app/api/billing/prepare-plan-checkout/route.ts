import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/db-client/server'
import { publicUrlForPath } from '@/lib/request-public-origin'
import {
  ACTIVE_BUSINESS_COOKIE,
  ACTIVE_BUSINESS_COOKIE_OPTIONS,
  parsePreparePlanCheckoutParams,
} from '@/lib/billing/prepare-plan-checkout'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const parsed = parsePreparePlanCheckoutParams(
    url.searchParams.get('planSlug'),
    url.searchParams.get('businessId'),
  )

  if ('error' in parsed) {
    return NextResponse.redirect(
      publicUrlForPath(request, `/planos?error=${encodeURIComponent(parsed.error)}`),
    )
  }

  const { planSlug, businessId } = parsed
  const checkoutPath = `/assinar/${planSlug}?businessId=${encodeURIComponent(businessId)}`

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.redirect(
      publicUrlForPath(request, `/login?next=${encodeURIComponent(checkoutPath)}`),
    )
  }

  const { data: owned } = await supabase
    .from('businesses')
    .select('id')
    .eq('id', businessId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!owned) {
    const params = new URLSearchParams({
      error: 'Sem permissão para este negócio.',
      businessId,
    })
    return NextResponse.redirect(publicUrlForPath(request, `/planos?${params.toString()}`))
  }

  const cookieStore = await cookies()
  const activeId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value ?? null
  if (activeId !== businessId) {
    cookieStore.set(ACTIVE_BUSINESS_COOKIE, businessId, ACTIVE_BUSINESS_COOKIE_OPTIONS)
  }

  return NextResponse.redirect(publicUrlForPath(request, checkoutPath))
}
