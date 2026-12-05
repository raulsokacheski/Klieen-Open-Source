import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl

  const lat = parseFloat(searchParams.get('lat') ?? '')
  const lon = parseFloat(searchParams.get('lon') ?? '')
  const radius = parseFloat(searchParams.get('radius') ?? '10')

  if (isNaN(lat) || isNaN(lon)) {
    return NextResponse.json({ error: 'Missing or invalid lat/lon' }, { status: 400 })
  }

  if (radius <= 0 || radius > 50) {
    return NextResponse.json({ error: 'radius must be between 0 and 50 km' }, { status: 400 })
  }

  const supabase = createMobileClient()

  const { data, error } = await supabase.rpc('nearby_businesses', {
    user_lat: lat,
    user_lon: lon,
    radius_km: radius,
  })

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch nearby businesses' }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}
