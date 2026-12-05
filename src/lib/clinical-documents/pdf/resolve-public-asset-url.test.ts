import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractBusinessAssetsObjectPath,
  resolvePublicAssetUrl,
  rewriteClinicalHtmlAssetUrls,
} from '@/lib/clinical-documents/pdf/resolve-public-asset-url'

describe('resolvePublicAssetUrl', () => {
  it('preserva URL absoluta fora do bucket business-assets', () => {
    const url = 'https://cdn.example.com/logo.png'
    assert.equal(resolvePublicAssetUrl(url), url)
  })

  it('reescreve URL absoluta legada do Supabase para /api/media', () => {
    const prevApp = process.env.NEXT_PUBLIC_APP_URL
    const prevSite = process.env.NEXT_PUBLIC_SITE_URL
    process.env.NEXT_PUBLIC_APP_URL = 'https://agenda.exemplo.com'
    delete process.env.NEXT_PUBLIC_SITE_URL
    try {
      assert.equal(
        resolvePublicAssetUrl(
          'https://phvribhhcibfqwxquiuo.supabase.co/storage/v1/object/public/business-assets/professionals/x/logo.webp',
        ),
        'https://agenda.exemplo.com/api/media/business-assets/professionals/x/logo.webp',
      )
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = prevApp
      process.env.NEXT_PUBLIC_SITE_URL = prevSite
    }
  })

  it('prefixa path do bucket business-assets via /api/media', () => {
    const prevApp = process.env.NEXT_PUBLIC_APP_URL
    const prevSite = process.env.NEXT_PUBLIC_SITE_URL
    const prevSupabase = process.env.SUPABASE_URL
    process.env.NEXT_PUBLIC_APP_URL = 'https://ensaio.example.com'
    delete process.env.NEXT_PUBLIC_SITE_URL
    delete process.env.SUPABASE_URL
    try {
      assert.equal(
        resolvePublicAssetUrl('business-assets/biz/logo.webp'),
        'https://ensaio.example.com/api/media/business-assets/biz/logo.webp',
      )
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = prevApp
      process.env.NEXT_PUBLIC_SITE_URL = prevSite
      process.env.SUPABASE_URL = prevSupabase
    }
  })

  it('não depende de SUPABASE_URL quando NEXT_PUBLIC_APP_URL está definido', () => {
    const prevApp = process.env.NEXT_PUBLIC_APP_URL
    const prevSupabase = process.env.SUPABASE_URL
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.local'
    process.env.SUPABASE_URL = 'https://proj.supabase.co'
    try {
      assert.equal(
        resolvePublicAssetUrl('/storage/v1/object/public/business-assets/x.png'),
        'https://app.local/api/media/business-assets/x.png',
      )
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = prevApp
      process.env.SUPABASE_URL = prevSupabase
    }
  })
})

describe('extractBusinessAssetsObjectPath', () => {
  it('extrai path de URL supabase e de /api/media', () => {
    assert.equal(
      extractBusinessAssetsObjectPath(
        'https://phvribhhcibfqwxquiuo.supabase.co/storage/v1/object/public/business-assets/a/b.webp',
      ),
      'a/b.webp',
    )
    assert.equal(
      extractBusinessAssetsObjectPath(
        'https://agenda.exemplo.com/api/media/business-assets/a/b.webp',
      ),
      'a/b.webp',
    )
  })
})

describe('rewriteClinicalHtmlAssetUrls', () => {
  it('reescreve src de img relativos', () => {
    const prevApp = process.env.NEXT_PUBLIC_APP_URL
    process.env.NEXT_PUBLIC_APP_URL = 'https://ensaio.example.com'
    try {
      const html = '<img src="business-assets/x.png" alt="logo" />'
      const out = rewriteClinicalHtmlAssetUrls(html)
      assert.match(
        out,
        /https:\/\/ensaio\.example\.com\/api\/media\/business-assets\/x\.png/,
      )
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = prevApp
    }
  })

  it('reescreve src legado supabase no HTML', () => {
    const prevApp = process.env.NEXT_PUBLIC_APP_URL
    process.env.NEXT_PUBLIC_APP_URL = 'https://agenda.exemplo.com'
    try {
      const html =
        '<img src="https://phvribhhcibfqwxquiuo.supabase.co/storage/v1/object/public/business-assets/p/logo.webp" alt="Logo" />'
      const out = rewriteClinicalHtmlAssetUrls(html)
      assert.match(
        out,
        /https:\/\/klieen\.com\.br\/api\/media\/business-assets\/p\/logo\.webp/,
      )
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = prevApp
    }
  })
})
