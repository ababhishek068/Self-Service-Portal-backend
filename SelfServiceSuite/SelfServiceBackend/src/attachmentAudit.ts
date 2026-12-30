import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export type AttachmentAuditAction = 'Uploaded' | 'Replaced' | 'Deleted'

export interface AttachmentAuditEntry {
  id: string
  docKey: string
  tableId: number
  docNo: string
  lineNo?: number
  attachmentId?: string
  action: AttachmentAuditAction
  fileName: string
  replacedFileName?: string
  description: string
  actorEmployeeNo: string
  actorName: string
  actorUserId: string
  timestamp: string
}

interface UploaderRecord {
  tableId: number
  docNo: string
  lineNo?: number
  attachmentId?: string
  fileName: string
  description: string
  actorName: string
  actorEmployeeNo: string
  actorUserId: string
  at: string
}

function dataDir() {
  return (
    process.env.PORTAL_DATA_DIR ||
    (process.platform === 'win32'
      ? join(process.env.ProgramData || 'C:\\ProgramData', 'ABH-Portal')
      : resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data'))
  )
}

function auditLogPath() {
  return join(dataDir(), 'attachment-audit.ndjson')
}

function uploadersPath() {
  return join(dataDir(), 'attachment-uploaders.json')
}

export function isUuidLike(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
}

export function attachmentDocKey(tableId: number, docNo: string) {
  return `${tableId}:${docNo.trim().toUpperCase()}`
}

function readUploaders(): Record<string, UploaderRecord> {
  try {
    const file = uploadersPath()
    if (!existsSync(file)) return {}
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, UploaderRecord>) : {}
  } catch {
    return {}
  }
}

function writeUploaders(map: Record<string, UploaderRecord>) {
  const file = uploadersPath()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(map, null, 2), 'utf8')
  renameSync(tmp, file)
}

function uploaderLookupKeys(
  tableId: number,
  docNo: string,
  lineNo: number | undefined,
  attachmentId: string | undefined,
  fileName: string,
) {
  const normDoc = docNo.trim().toUpperCase()
  const normFile = fileName.trim().toLowerCase()
  const keys: string[] = []
  if (attachmentId) keys.push(`${tableId}:${normDoc}:id:${attachmentId.trim()}`)
  if (lineNo && lineNo > 0) keys.push(`${tableId}:${normDoc}:line:${lineNo}:file:${normFile}`)
  keys.push(`${tableId}:${normDoc}:file:${normFile}`)
  return keys
}

export function recordAttachmentAudit(input: Omit<AttachmentAuditEntry, 'id' | 'timestamp' | 'docKey'>) {
  const entry: AttachmentAuditEntry = {
    ...input,
    id: randomUUID(),
    docKey: attachmentDocKey(input.tableId, input.docNo),
    timestamp: new Date().toISOString(),
  }
  try {
    const log = auditLogPath()
    mkdirSync(dirname(log), { recursive: true })
    appendFileSync(log, `${JSON.stringify(entry)}\n`, 'utf8')
  } catch (error) {
    console.warn('Could not write attachment audit entry:', error instanceof Error ? error.message : error)
  }

  if (input.action === 'Uploaded' || input.action === 'Replaced') {
    try {
      const map = readUploaders()
      const rec: UploaderRecord = {
        tableId: input.tableId,
        docNo: input.docNo,
        lineNo: input.lineNo,
        attachmentId: input.attachmentId,
        fileName: input.fileName,
        description: input.description,
        actorName: input.actorName,
        actorEmployeeNo: input.actorEmployeeNo,
        actorUserId: input.actorUserId,
        at: entry.timestamp,
      }
      for (const key of uploaderLookupKeys(
        input.tableId,
        input.docNo,
        input.lineNo,
        input.attachmentId,
        input.fileName,
      )) {
        map[key] = rec
      }
      // Bound file size by keeping the most recent 5,000 uploader keys.
      const entries = Object.entries(map)
      if (entries.length > 5000) {
        entries.sort((a, b) => a[1].at.localeCompare(b[1].at))
        const trimmed = Object.fromEntries(entries.slice(entries.length - 5000))
        writeUploaders(trimmed)
      } else {
        writeUploaders(map)
      }
    } catch (error) {
      console.warn('Could not persist attachment uploader metadata:', error instanceof Error ? error.message : error)
    }
  }
  return entry
}

export function lookupRecordedAttachmentUploader(
  tableId: number,
  docNo: string,
  lineNo: number | undefined,
  attachmentId: string | undefined,
  fileName: string,
): UploaderRecord | null {
  const map = readUploaders()
  for (const key of uploaderLookupKeys(tableId, docNo, lineNo, attachmentId, fileName)) {
    const hit = map[key]
    if (hit && hit.actorName) return hit
  }
  return null
}

export function listAttachmentAudit(tableId: number, docNo: string, lineNo?: number): AttachmentAuditEntry[] {
  const log = auditLogPath()
  if (!existsSync(log)) return []
  const wantedKey = attachmentDocKey(tableId, docNo)
  const items: AttachmentAuditEntry[] = []
  for (const rawLine of readFileSync(log, 'utf8').split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    try {
      const entry = JSON.parse(line) as AttachmentAuditEntry
      if (entry.docKey !== wantedKey) continue
      if (lineNo !== undefined && entry.lineNo !== lineNo) continue
      items.push(entry)
    } catch {
      // Skip torn last line
    }
  }
  return items.reverse().sort((a, b) => b.timestamp.localeCompare(a.timestamp))
}
