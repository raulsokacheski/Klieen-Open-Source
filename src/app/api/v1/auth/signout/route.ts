import { NextRequest, NextResponse } from 'next/server'
import { extractBearerToken, createMobileClient } from '@/lib/db-client/mobile'

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req)
  if (!token) {
    return NextResponse.json(
      { error: 'Missing Authorization header' },
      { status: 401 }
    )
  }

  const supabase = createMobileClient()
  // Set the session so signOut revokes this specific token
  await supabase.auth.setSession({ access_token: token, refresh_token: '' })
  const { error } = await supabase.auth.signOut()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ message: 'Signed out successfully' })
}
