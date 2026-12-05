'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Eye,
  FileText,
  ImageIcon,
  Loader2,
  Trash2,
} from 'lucide-react'
import { ProntuarioFilesDropzone } from '@/components/prontuario/ProntuarioFilesDropzone'
import {
  deleteProntuarioFile,
  saveProntuarioFile,
  type FileEntry,
  type SchemaModule,
} from '@/lib/actions/prontuario'
import { fetchProntuarioFileUrl } from '@/lib/prontuario/fetch-prontuario-file-url'
import { deleteStorageObject, getSignedUploadUrl } from '@/lib/actions/storage'
import { ActionConfirmDialog } from '@/components/dashboard/ActionConfirmDialog'
import { ProntuarioFilePreviewModal } from '@/components/prontuario/ProntuarioFilePreviewModal'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import { PRONTUARIO_FILE_FORMATS_LABEL } from '@/lib/prontuario/file-upload'
import { prepareProntuarioUploadFile } from '@/lib/prontuario/prepare-prontuario-upload'
import { buildEnsureProntuarioOptions } from '@/lib/prontuario/patient-context'
import { createClientId } from '@/lib/client/create-client-id'
import { ModuleInstructionsBanner, ProntuarioErrorAlert } from '../prontuario-ui'

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '')
}

function formatDisplayFileName(fileName: string): string {
  const trimmed = fileName.trim()
  if (!trimmed) return 'Arquivo'
  const lower = trimmed.toLowerCase()
  if (lower.endsWith('.webp')) return trimmed.slice(0, -5)
  return trimmed
}

function formatUploadDateTime(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function FileIcon({ mimeType }: { mimeType: string | null }) {
  if (mimeType?.startsWith('image/')) {
    return <ImageIcon className="h-4 w-4 shrink-0 text-indigo-500" />
  }
  return <FileText className="h-4 w-4 shrink-0 text-red-500" />
}

function FileImageThumb({ filePath, alt }: { filePath: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchProntuarioFileUrl(filePath).then(res => {
      if (!cancelled && res.url) setUrl(res.url)
    })
    return () => {
      cancelled = true
    }
  }, [filePath])

  if (!url) {
    return (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-container-high">
        <ImageIcon className="h-5 w-5 text-outline" />
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed URL from storage
    <img
      src={url}
      alt={alt}
      className="h-12 w-12 shrink-0 rounded-lg border border-outline-variant/30 object-cover"
    />
  )
}

export function FilesModule({
  module,
  schemaId,
  patientPhone,
  patientName,
  businessId,
  initialFiles,
  bookingId,
  businessPatientId,
  contactPhoneAvailable,
  readOnly = false,
}: {
  module: SchemaModule
  schemaId: string
  patientPhone: string
  patientName: string
  businessId: string
  initialFiles: FileEntry[]
  bookingId?: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
}) {
  const [files, setFiles] = useState<FileEntry[]>(initialFiles)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadingNames, setUploadingNames] = useState<string[]>([])
  const [previewFile, setPreviewFile] = useState<FileEntry | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FileEntry | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const phone = normalizePhone(patientPhone)
  const storagePhoneKey =
    phone || (businessPatientId ? `nop-${businessPatientId}` : '_no_phone')
  const patientContext = buildEnsureProntuarioOptions(
    businessPatientId,
    contactPhoneAvailable,
  )
  const instructions = readModuleInstructions(module.config)
  const initialFileIds = useMemo(
    () => initialFiles.map(f => f.id).join('|'),
    [initialFiles],
  )

  useEffect(() => {
    setFiles(
      [...initialFiles].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    )
    // Só re-sincroniza quando a lista de IDs do servidor muda (evita loop com novo array a cada render).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initialFiles derivado de initialFileIds
  }, [initialFileIds])

  async function uploadSelectedFiles(selected: File[]) {
    if (!selected.length) return
    setUploadError(null)

    for (const file of selected) {
      const label = file.name
      setUploadingNames(prev => [...prev, label])

      try {
        const prepared = await prepareProntuarioUploadFile(file)
        if (!prepared.ok) {
          setUploadError(`"${label}": ${prepared.error}`)
          continue
        }

        const { file: uploadFile, displayName } = prepared
        const ext = uploadFile.name.split('.').pop() ?? 'bin'
        const uniqueName = `${createClientId()}.${ext}`
        const path = `prontuarios/${businessId}/${storagePhoneKey}/${uniqueName}`

        const uploadResult = await getSignedUploadUrl('patient-records', path)
        if ('error' in uploadResult) {
          setUploadError(`"${label}": ${uploadResult.error}`)
          continue
        }

        const putRes = await fetch(uploadResult.signedUrl, {
          method: 'PUT',
          body: uploadFile,
          headers: { 'Content-Type': uploadFile.type },
        })

        if (!putRes.ok) {
          setUploadError(
            `"${label}": falha no envio ao armazenamento (${putRes.status}). Tente novamente.`,
          )
          continue
        }

        const res = await saveProntuarioFile(
          schemaId,
          module.id,
          patientPhone,
          patientName,
          path,
          displayName,
          uploadFile.size,
          uploadFile.type,
          bookingId,
          patientContext,
        )
        if (res.error) {
          setUploadError(res.error)
          void deleteStorageObject('patient-records', path)
          continue
        }
        if (res.file) {
          setFiles(prev => [res.file!, ...prev.filter(f => f.id !== res.file!.id)])
        }
      } catch {
        setUploadError(`"${label}": não foi possível enviar. Tente novamente.`)
      } finally {
        setUploadingNames(prev => prev.filter(n => n !== label))
      }
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeletingId(deleteTarget.id)
    const res = await deleteProntuarioFile(deleteTarget.id, deleteTarget.file_path, bookingId)
    setDeletingId(null)
    if (res.error) {
      setUploadError(res.error)
      setDeleteTarget(null)
      return
    }
    setFiles(prev => prev.filter(f => f.id !== deleteTarget.id))
    if (previewFile?.id === deleteTarget.id) setPreviewFile(null)
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-4">
      <ModuleInstructionsBanner text={instructions} />

      {!readOnly ? (
        <ProntuarioFilesDropzone
          fileCount={files.length}
          uploading={uploadingNames.length > 0}
          onFilesSelected={(selected) => void uploadSelectedFiles(selected)}
        />
      ) : (
        <p className="text-xs text-on-surface-variant">
          {files.length} arquivo{files.length !== 1 ? 's' : ''} · {PRONTUARIO_FILE_FORMATS_LABEL} até 5 MB
        </p>
      )}

      {uploadingNames.map(name => (
        <div
          key={name}
          className="flex animate-pulse items-center gap-2 rounded-xl border border-outline-variant/20 bg-surface-container-high/60 px-3 py-2.5"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
          <span className="truncate text-xs text-on-surface-variant">{name}</span>
        </div>
      ))}

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map(file => {
            const displayName = formatDisplayFileName(file.file_name)
            return (
              <li key={file.id}>
                <div className="group flex items-center gap-3 rounded-xl border border-outline-variant/25 bg-surface-container-high/50 px-3 py-2.5 transition-colors hover:border-outline-variant/45">
                  <button
                    type="button"
                    onClick={() => setPreviewFile(file)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    {file.mime_type?.startsWith('image/') ? (
                      <FileImageThumb filePath={file.file_path} alt={displayName} />
                    ) : (
                      <FileIcon mimeType={file.mime_type} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-on-surface">{displayName}</p>
                      <p className="mt-0.5 text-[10px] text-outline">
                        {formatUploadDateTime(file.created_at)}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    title="Visualizar"
                    onClick={() => setPreviewFile(file)}
                    className="shrink-0 cursor-pointer p-1 text-on-surface-variant transition-colors hover:text-primary"
                  >
                    <Eye className="h-4 w-4" />
                  </button>

                  {!readOnly && (
                    <button
                      type="button"
                      title="Excluir"
                      disabled={deletingId === file.id}
                      onClick={() => setDeleteTarget(file)}
                      className="shrink-0 cursor-pointer p-1 text-on-surface-variant transition-colors hover:text-error disabled:opacity-40"
                    >
                      {deletingId === file.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {uploadError && <ProntuarioErrorAlert message={uploadError} />}

      <ProntuarioFilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />

      <ActionConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir arquivo?"
        description={
          deleteTarget
            ? `"${formatDisplayFileName(deleteTarget.file_name)}" será removido do prontuário deste atendimento.`
            : ''
        }
        confirmLabel="Sim, excluir"
        isPending={Boolean(deletingId)}
        onConfirm={() => void confirmDelete()}
        onCancel={() => !deletingId && setDeleteTarget(null)}
      />
    </div>
  )
}
