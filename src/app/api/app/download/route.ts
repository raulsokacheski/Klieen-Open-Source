import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/db-client/admin'
import {
  APP_RELEASES_BUCKET,
  APP_RELEASE_DOWNLOAD_SIGNED_TTL_SEC,
} from '@/lib/mobile-app-release'

export const dynamic = 'force-dynamic'

/** Gera URL assinada do APK atual e redireciona o browser. */
export async function GET() {
  try {
    const supabase = createAdminClient()
    const { data: release, error } = await supabase
      .from('mobile_app_release_current')
      .select('storage_path, file_name')
      .eq('id', true)
      .maybeSingle()

    if (error || !release?.storage_path) {
      return NextResponse.json({ error: 'Nenhuma versão disponível.' }, { status: 404 })
    }

    const { data: signed, error: signError } = await supabase.storage
      .from(APP_RELEASES_BUCKET)
      .createSignedUrl(release.storage_path, APP_RELEASE_DOWNLOAD_SIGNED_TTL_SEC, {
        download: release.file_name || 'klieen-android.apk',
      })

    if (signError || !signed?.signedUrl) {
      console.error('[api/app/download]', signError?.message)
      return NextResponse.json({ error: 'Não foi possível iniciar o download.' }, { status: 502 })
    }

    return NextResponse.redirect(signed.signedUrl, 302)
  } catch (e) {
    console.error('[api/app/download]', e)
    return NextResponse.json({ error: 'Não foi possível iniciar o download.' }, { status: 500 })
  }
}
