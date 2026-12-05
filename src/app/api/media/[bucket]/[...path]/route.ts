import { isPublicBucket, mediaSignatureOk, readMediaFile, writeMediaFile } from '@/lib/db/pg-storage'

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024

type RouteContext = { params: Promise<{ bucket: string; path: string[] }> }

export async function GET(request: Request, context: RouteContext) {
  const { bucket, path: parts } = await context.params
  const objectPath = parts.map(decodeURIComponent).join('/')
  const url = new URL(request.url)
  const allowed =
    isPublicBucket(bucket) ||
    mediaSignatureOk(bucket, objectPath, url.searchParams.get('exp') ?? '', url.searchParams.get('sig') ?? '')
  if (!allowed) return new Response(null, { status: 404 })
  const bytes = readMediaFile(bucket, objectPath)
  if (!bytes) return new Response(null, { status: 404 })
  const typeFile = readMediaFile(bucket, `${objectPath}.type`)
  const type = typeFile?.toString('utf8') || 'application/octet-stream'
  return new Response(new Uint8Array(bytes), {
    headers: { 'content-type': type, 'cache-control': 'private, max-age=60' },
  })
}

export async function PUT(request: Request, context: RouteContext) {
  const { bucket, path: parts } = await context.params
  const objectPath = parts.map(decodeURIComponent).join('/')
  const url = new URL(request.url)
  const allowed = mediaSignatureOk(
    bucket,
    objectPath,
    url.searchParams.get('exp') ?? '',
    url.searchParams.get('sig') ?? '',
    'upload',
  )
  if (!allowed) return new Response(null, { status: 404 })
  const bytes = Buffer.from(await request.arrayBuffer())
  if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) return new Response(null, { status: 413 })
  const type = request.headers.get('content-type')?.split(';')[0]?.trim() || 'application/octet-stream'
  if (!writeMediaFile(bucket, objectPath, bytes, type)) return new Response(null, { status: 404 })
  return new Response(null, { status: 200 })
}
