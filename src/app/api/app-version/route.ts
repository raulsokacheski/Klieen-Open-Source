import { NextResponse } from 'next/server'

import packageJson from '../../../../package.json'
import { withApiRouteMonitoring } from '@/lib/monitoring/with-api-route'

/** Versão do build em execução — usado pelo cliente para detectar deploy sem recarregar. */
async function getAppVersion() {
  return NextResponse.json(
    {
      version: packageJson.version,
      versionBuildDate: packageJson.version_build_date,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  )
}

export const GET = withApiRouteMonitoring('app-version', getAppVersion)
