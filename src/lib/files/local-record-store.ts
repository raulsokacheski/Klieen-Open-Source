import 'server-only'

export {
  displayFileName,
  recordFilesRoot,
  removeRecordFile,
  resolveRecordPath,
  sniffRecordFile,
  writeRecordFile,
} from '@/lib/files/record-file-guard'
export type { StoredRecordMime } from '@/lib/files/record-file-guard'
