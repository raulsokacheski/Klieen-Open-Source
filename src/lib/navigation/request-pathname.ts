import 'server-only'

import { headers } from 'next/headers'

/** Pathname da requisição atual (definido em `src/proxy.ts` via header `x-pathname`). */
export async function getRequestPathname(): Promise<string> {
  const headerList = await headers()
  const fromMiddleware = headerList.get('x-pathname')?.trim()
  if (fromMiddleware) return fromMiddleware.split('?')[0]

  const referer = headerList.get('referer')
  if (referer) {
    try {
      return new URL(referer).pathname
    } catch {
      /* ignore */
    }
  }

  return '/'
}
