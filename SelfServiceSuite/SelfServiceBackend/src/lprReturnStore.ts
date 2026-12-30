import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface LprReturnHistoryEntry {
  actionAt: string
  document: 'LPR'
  documentNo: string
  step: string
  action: 'Sent Back' | 'Resubmitted'
  userId: string
  comment: string
}

export interface LprStoreReturnRecord {
  lprNo: string
  storeRequisitionNo: string
  active: boolean
  notificationPending?: boolean
  returnedAt: string
  returnedByUserId: string
  returnedByName: string
  returnedByRole: string
  comment: string
  resubmittedAt?: string
  resubmittedByUserId?: string
  resubmittedByName?: string
  history: LprReturnHistoryEntry[]
}

function storeFilePath() {
  const base =
    process.env.PORTAL_DATA_DIR ||
    (process.platform === 'win32'
      ? join(process.env.ProgramData || 'C:\\ProgramData', 'ABH-Portal')
      : resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data'))
  return join(base, 'lpr-store-returns.json')
}

function readAll(): Record<string, LprStoreReturnRecord> {
  try {
    const file = storeFilePath()
    if (!existsSync(file)) return {}
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LprStoreReturnRecord>) : {}
  } catch {
    return {}
  }
}

function writeAll(store: Record<string, LprStoreReturnRecord>) {
  const file = storeFilePath()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8')
  renameSync(tmp, file)
}

export function getLprReturnOverlay(lprNo: string): LprStoreReturnRecord | null {
  const key = lprNo.trim().toUpperCase()
  if (!key) return null
  return readAll()[key] ?? null
}

export function listActiveLprReturnsToStore(): LprStoreReturnRecord[] {
  return Object.values(readAll()).filter((entry) => entry.active)
}

export function listPendingLprReturnNotifications(): LprStoreReturnRecord[] {
  return Object.values(readAll()).filter((entry) => entry.active || entry.notificationPending === true)
}

export function clearLprReturnNotification(lprNo: string): void {
  const key = lprNo.trim().toUpperCase()
  if (!key) return
  const all = readAll()
  const existing = all[key]
  if (!existing || (!existing.active && !existing.notificationPending)) return
  all[key] = { ...existing, active: false, notificationPending: false }
  writeAll(all)
}

export function recordLprReturnToStore(input: {
  lprNo: string
  storeRequisitionNo: string
  returnedByUserId: string
  returnedByName: string
  returnedByRole: string
  comment: string
  bcNativeApplied?: boolean
}): LprStoreReturnRecord {
  const key = input.lprNo.trim().toUpperCase()
  const all = readAll()
  const existing = all[key]
  const now = new Date().toISOString()
  const history = [...(existing?.history ?? [])]
  if (!input.bcNativeApplied) {
    history.push({
      actionAt: now,
      document: 'LPR',
      documentNo: input.lprNo.trim(),
      step: `${input.returnedByRole} returned LPR to Store Manager`,
      action: 'Sent Back',
      userId: input.returnedByName || input.returnedByUserId,
      comment: input.comment.trim(),
    })
  }
  const next: LprStoreReturnRecord = {
    lprNo: input.lprNo.trim(),
    storeRequisitionNo: input.storeRequisitionNo.trim() || existing?.storeRequisitionNo || '',
    // When BC natively saved Returned to Store, BC is source of truth so overlay active=false,
    // while keeping notificationPending=true so the original Store Requisition creator stays notified.
    active: !input.bcNativeApplied,
    notificationPending: true,
    returnedAt: now,
    returnedByUserId: input.returnedByUserId,
    returnedByName: input.returnedByName,
    returnedByRole: input.returnedByRole,
    comment: input.comment.trim(),
    history,
  }
  all[key] = next
  writeAll(all)
  return next
}

export function recordLprResubmitFromStore(input: {
  lprNo: string
  actorUserId: string
  actorName: string
  comment?: string
  bcNativeApplied?: boolean
}): LprStoreReturnRecord | null {
  const key = input.lprNo.trim().toUpperCase()
  const all = readAll()
  const existing = all[key]
  const now = new Date().toISOString()
  const history = [...(existing?.history ?? [])]
  if (!input.bcNativeApplied) {
    history.push({
      actionAt: now,
      document: 'LPR',
      documentNo: input.lprNo.trim(),
      step: 'Store Manager resubmitted LPR to Procurement',
      action: 'Resubmitted',
      userId: input.actorName || input.actorUserId,
      comment: (input.comment ?? '').trim(),
    })
  }
  const next: LprStoreReturnRecord = {
    lprNo: input.lprNo.trim(),
    storeRequisitionNo: existing?.storeRequisitionNo ?? '',
    active: false,
    notificationPending: false,
    returnedAt: existing?.returnedAt ?? now,
    returnedByUserId: existing?.returnedByUserId ?? '',
    returnedByName: existing?.returnedByName ?? '',
    returnedByRole: existing?.returnedByRole ?? '',
    comment: existing?.comment ?? '',
    resubmittedAt: now,
    resubmittedByUserId: input.actorUserId,
    resubmittedByName: input.actorName,
    history,
  }
  all[key] = next
  writeAll(all)
  return next
}
