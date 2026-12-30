import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface StoredAdvanceDetails {
  docNo: string
  purposeCode: string
  purposeLabel: string
  otherPurposeDetails: string
  requestJustification: string
  activityLocation: string
  activityStartDate: string
  activityEndDate: string
  dateRequired: string
  updatedAt: string
}

function storeFilePath() {
  const base =
    process.env.PORTAL_DATA_DIR ||
    (process.platform === 'win32'
      ? join(process.env.ProgramData || 'C:\\ProgramData', 'ABH-Portal')
      : resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data'))
  return join(base, 'advance-details.json')
}

function readAll(): Record<string, StoredAdvanceDetails> {
  try {
    const file = storeFilePath()
    if (!existsSync(file)) return {}
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredAdvanceDetails>) : {}
  } catch {
    return {}
  }
}

function writeAll(store: Record<string, StoredAdvanceDetails>) {
  const file = storeFilePath()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8')
  renameSync(tmp, file)
}

function normKey(docNo: string) {
  return String(docNo ?? '').trim().toUpperCase()
}

export function recordAdvanceDetailsLocally(
  docNo: string,
  details: Omit<StoredAdvanceDetails, 'docNo' | 'updatedAt'>,
): StoredAdvanceDetails | null {
  const key = normKey(docNo)
  if (!key) return null
  const store = readAll()
  const prev = store[key]
  const entry: StoredAdvanceDetails = {
    docNo: key,
    purposeCode: details.purposeCode || prev?.purposeCode || '',
    purposeLabel: details.purposeLabel || prev?.purposeLabel || '',
    otherPurposeDetails: details.otherPurposeDetails ?? prev?.otherPurposeDetails ?? '',
    requestJustification: details.requestJustification.slice(0, 1000) || prev?.requestJustification || '',
    activityLocation: details.activityLocation ?? prev?.activityLocation ?? '',
    activityStartDate: details.activityStartDate || prev?.activityStartDate || '',
    activityEndDate: details.activityEndDate || prev?.activityEndDate || '',
    dateRequired: details.dateRequired || prev?.dateRequired || '',
    updatedAt: new Date().toISOString(),
  }
  store[key] = entry
  writeAll(store)
  return entry
}

export function getAdvanceDetailsLocally(docNo: string): StoredAdvanceDetails | null {
  const key = normKey(docNo)
  if (!key) return null
  const store = readAll()
  return store[key] ?? null
}
