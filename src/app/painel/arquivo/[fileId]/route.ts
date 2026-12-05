import { readOwnedRecordFile } from '@/lib/actions/local-record-file'
import { resolveRecordPath } from '@/lib/files/local-record-store'
import fs from 'node:fs/promises'

export async function GET(
  _request: Request,
  context: { params: Promise<{ fileId: string }> },
) {
  const { fileId } = await context.params
  const file = await readOwnedRecordFile(fileId)
  const fullPath = file ? resolveRecordPath(file.storage_path) : null
  if (!file || !fullPath) return new Response(null, { status: 404 })

  let bytes: Buffer
  try {
    bytes = await fs.readFile(fullPath)
  } catch {
    return new Response(null, { status: 404 })
  }

  const filename = encodeURIComponent(file.file_name)
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': file.mime_type,
      'Content-Disposition': `attachment; filename*=UTF-8''${filename}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
