'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { getServerUser } from '@/lib/auth/server-user'
import { query } from '@/lib/db/client'
import {
  displayFileName,
  removeRecordFile,
  sniffRecordFile,
  writeRecordFile,
} from '@/lib/files/local-record-store'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type LocalRecordFile = {
  id: string
  file_name: string
  mime_type: string
  file_size: number
}

function fail(bookingId: string, message: string): never {
  const path = UUID_RE.test(bookingId) ? `/painel/ficha/${bookingId}` : '/painel'
  redirect(`${path}?erro=${encodeURIComponent(message)}`)
}

export async function listLocalRecordFiles(bookingId: string): Promise<LocalRecordFile[]> {
  if (!UUID_RE.test(bookingId)) return []
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return []
  return query<LocalRecordFile>(
    `SELECT id, file_name, mime_type, file_size
       FROM public.booking_record_files
      WHERE booking_id = $1
        AND business_id = $2
      ORDER BY created_at`,
    [bookingId, businessId],
  )
}

export async function readOwnedRecordFile(fileId: string): Promise<{
  file_name: string
  mime_type: string
  storage_path: string
} | null> {
  if (!UUID_RE.test(fileId)) return null
  const user = await getServerUser()
  if (!user) return null
  const rows = await query<{ file_name: string; mime_type: string; storage_path: string }>(
    `SELECT f.file_name, f.mime_type, f.storage_path
       FROM public.booking_record_files f
       JOIN public.businesses b ON b.id = f.business_id
      WHERE f.id = $1
        AND b.user_id = $2`,
    [fileId, user.id],
  )
  return rows[0] ?? null
}

export async function saveLocalRecordFile(formData: FormData) {
  const user = await getServerUser()
  if (!user) redirect('/login')
  const bookingId = ((formData.get('booking_id') as string | null) ?? '').trim()
  if (!UUID_RE.test(bookingId)) fail(bookingId, 'Consulta não encontrada')

  const businessId = await ownedActiveBusinessId()
  if (!businessId) redirect('/painel?erro=Escolha+um+consultório+ativo')

  const booking = await query<{ id: string }>(
    `SELECT id
       FROM public.booking_requests
      WHERE id = $1 AND business_id = $2 AND status <> 'cancelled'`,
    [bookingId, businessId],
  )
  if (!booking[0]) fail(bookingId, 'Consulta não encontrada')

  const uploaded = formData.get('record_file')
  if (!(uploaded instanceof File) || uploaded.size === 0) fail(bookingId, 'Escolha um arquivo')
  const bytes = new Uint8Array(await uploaded.arrayBuffer())
  const sniffed = sniffRecordFile(bytes)
  if (!sniffed) fail(bookingId, 'Envie uma foto JPG, PNG, WebP ou um PDF de até 5 MB')

  const fileId = crypto.randomUUID()
  const storagePath = `${businessId}/${fileId}${sniffed.ext}`
  await query(
    `INSERT INTO public.booking_record_files (
       id, business_id, booking_id, file_name, storage_path, mime_type, file_size, uploaded_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [fileId, businessId, bookingId, displayFileName(uploaded.name), storagePath, sniffed.mime, bytes.byteLength, user.id],
  )
  try {
    await writeRecordFile(storagePath, bytes)
  } catch {
    await query(`DELETE FROM public.booking_record_files WHERE id = $1 AND business_id = $2`, [fileId, businessId])
    await removeRecordFile(storagePath)
    fail(bookingId, 'Não foi possível guardar o arquivo')
  }

  revalidatePath(`/painel/ficha/${bookingId}`)
  redirect(`/painel/ficha/${bookingId}?ok=arquivo`)
}
