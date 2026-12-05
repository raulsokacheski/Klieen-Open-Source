import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isSupabasePublicStorageImageUrl,
  publicMediaImageUnoptimized,
} from '@/lib/public-media-image'

describe('publicMediaImageUnoptimized', () => {
  it('sempre retorna true para carregar direto do CDN', () => {
    const supabaseUrl =
      'https://phvribhhcibfqwxquiuo.supabase.co/storage/v1/object/public/business-assets/x/avatar.jpg'
    assert.equal(publicMediaImageUnoptimized(supabaseUrl), true)
    assert.equal(publicMediaImageUnoptimized('https://images.unsplash.com/photo-1'), true)
  })
})

describe('isSupabasePublicStorageImageUrl', () => {
  it('detecta URL pública do bucket Supabase', () => {
    assert.equal(
      isSupabasePublicStorageImageUrl(
        'https://proj.supabase.co/storage/v1/object/public/business-assets/a/b.webp',
      ),
      true,
    )
    assert.equal(isSupabasePublicStorageImageUrl('https://example.com/logo.png'), false)
  })
})
