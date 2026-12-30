import fs from 'node:fs'
import path from 'node:path'

export interface FlexibleLeaveDayRecord {
  date: string
  dayOfWeek: string
  period: string
  units: number
}

export interface LeaveFlexibleScheduleRecord {
  documentNo: string
  employeeNo: string
  fullReason: string
  flexibleSchedule: FlexibleLeaveDayRecord[]
  appliedDays: number
  startDate: string
  endDate: string
  returnDate: string
  createdAt: string
  updatedAt: string
}

const STORE_PATH = path.resolve(process.cwd(), 'data/leave_flexible_schedules.json')

function ensureStoreDir(): void {
  const dir = path.dirname(STORE_PATH)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

function readStore(): Record<string, LeaveFlexibleScheduleRecord> {
  ensureStoreDir()
  if (!fs.existsSync(STORE_PATH)) {
    return {}
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8')
    return JSON.parse(raw) as Record<string, LeaveFlexibleScheduleRecord>
  } catch (error) {
    console.error('Error reading leave_flexible_schedules.json:', error)
    return {}
  }
}

function writeStore(store: Record<string, LeaveFlexibleScheduleRecord>): void {
  ensureStoreDir()
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8')
  } catch (error) {
    console.error('Error writing leave_flexible_schedules.json:', error)
  }
}

export function saveLeaveFlexibleSchedule(record: LeaveFlexibleScheduleRecord): void {
  if (!record.documentNo) return
  const store = readStore()
  store[record.documentNo] = record
  writeStore(store)
}

export function getLeaveFlexibleSchedule(documentNo: string): LeaveFlexibleScheduleRecord | null {
  if (!documentNo) return null
  const store = readStore()
  return store[documentNo] || null
}
