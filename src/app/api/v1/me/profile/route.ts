import { NextRequest, NextResponse } from 'next/server'
import { mobileAuthErrorResponse } from '@/lib/api/mobile-auth-response'
import { createMobileUserClient, getMobileUser } from '@/lib/db-client/mobile'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

// GET /api/v1/me/profile
export async function GET(req: NextRequest) {
  const { user, token, error: authErr, errorCode } = await getMobileUser(req)
  if (authErr || !user || !token) {
    return mobileAuthErrorResponse(authErr ?? 'Unauthorized', errorCode)
  }

  const supabase = createMobileUserClient(token)
  const { data, error } = await supabase
    .from('user_profiles')
    .select('full_name, phone, birth_date, address_cep, address_logradouro, address_numero, address_complemento, address_bairro, address_cidade, address_estado, updated_at')
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 })
  }

  return NextResponse.json({
    id: user.id,
    email: user.email,
    ...data,
  })
}

// PUT /api/v1/me/profile
export async function PUT(req: NextRequest) {
  const { user, token, error: authErr, errorCode } = await getMobileUser(req)
  if (authErr || !user || !token) {
    return mobileAuthErrorResponse(authErr ?? 'Unauthorized', errorCode)
  }

  const body = await req.json().catch(() => null)
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  // Only allow safe profile fields — never allow user_id override
  const allowed = [
    'full_name', 'phone', 'birth_date',
    'address_cep', 'address_logradouro', 'address_numero',
    'address_complemento', 'address_bairro', 'address_cidade', 'address_estado',
  ] as const

  const payload: Record<string, unknown> = { user_id: user.id }
  for (const key of allowed) {
    if (key in body) payload[key] = body[key]
  }

  if (payload.phone !== undefined && payload.phone !== null && String(payload.phone).trim()) {
    const n = normalizeBrazilPhoneDigits(String(payload.phone))
    if (!n) {
      return NextResponse.json({ error: 'invalid phone' }, { status: 400 })
    }
    payload.phone = n
  } else if ('phone' in payload && (payload.phone === '' || payload.phone === null)) {
    payload.phone = null
  }

  const supabase = createMobileUserClient(token)
  const { data, error } = await supabase
    .from('user_profiles')
    .upsert(payload, { onConflict: 'user_id' })
    .select('full_name, phone, birth_date')
    .single()

  if (error) {
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 })
  }

  return NextResponse.json(data)
}
