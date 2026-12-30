import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { callSoapMethod, fetchOData, type ODataRecord } from './bcClient.js'
import { EXEC_RELEASE_LIMIT_ETB, requiredExecReleaseRole } from './paymentVouchers.js'
import { soapMethodMissing } from './staffModules.js'

export type ExecPaymentModuleType = 'imprest' | 'salaryAdvance' | 'staffClaim'

export interface ExecGateActionSignature {
  actorUserId: string
  actorName: string
  role: 'COO' | 'CEO'
  date: string
  comments?: string
}

export interface ExecPaymentGateItem {
  id: string
  moduleType: ExecPaymentModuleType
  moduleLabel: string
  docNo: string
  employeeNo: string
  employeeName: string
  purpose: string
  requestDate: string
  status: string
  amount: number
  execReleaseLimitEtb: number
  requiredReleaseRole: 'COO' | 'CEO'
  execAcknowledgeSoapMethod: string
  execAuthorizeReleaseSoapMethod: string
  initialAck?: ExecGateActionSignature
  cooInitialAck?: ExecGateActionSignature
  ceoInitialAck?: ExecGateActionSignature
  releaseAuthorization?: ExecGateActionSignature
  linkedPvNo?: string
  fullyPaid?: boolean
  posted: boolean
  source: 'bc' | 'local'
  updatedAt: string
}

export type ExecGateActorInput = {
  role: 'COO' | 'CEO'
  actorUserId: string
  actorName: string
  comments?: string
}

const STORAGE_FILE = path.resolve(process.cwd(), 'data', 'exec-payment-gate.json')

const MODULE_META: Record<
  ExecPaymentModuleType,
  {
    label: string
    headerService: string
    ackMethod: string
    releaseMethod: string
    docNoParam: 'advanceNo' | 'claimNo'
  }
> = {
  imprest: {
    label: 'Employee Advance Request',
    headerService: 'QyImprestHeader',
    ackMethod: 'PortalAdvanceExecAcknowledge',
    releaseMethod: 'PortalAdvanceExecAuthorizeRelease',
    docNoParam: 'advanceNo',
  },
  salaryAdvance: {
    label: 'Staff Salary Advance',
    headerService: 'QyStaffAdvanceHeader',
    ackMethod: 'PortalSalaryAdvanceExecAcknowledge',
    releaseMethod: 'PortalSalaryAdvanceExecAuthorizeRelease',
    docNoParam: 'advanceNo',
  },
  staffClaim: {
    label: 'Staff Claim',
    headerService: 'QyStaffClaimHeader',
    ackMethod: 'PortalClaimExecAcknowledge',
    releaseMethod: 'PortalClaimExecAuthorizeRelease',
    docNoParam: 'claimNo',
  },
}

function str(value: unknown): string {
  return String(value ?? '').trim()
}

function num(value: unknown): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

function bool(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  const lower = String(value ?? '').trim().toLowerCase()
  return lower === 'true' || lower === '1' || lower === 'yes'
}

function ensureStorageDir() {
  const dir = path.dirname(STORAGE_FILE)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

export function loadLocalExecPaymentGateStore(): Record<string, ExecPaymentGateItem> {
  ensureStorageDir()
  try {
    if (existsSync(STORAGE_FILE)) {
      const parsed = JSON.parse(readFileSync(STORAGE_FILE, 'utf-8'))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, ExecPaymentGateItem>
      }
    }
  } catch (err) {
    console.warn('[ExecPaymentGate] Error reading local store:', err)
  }
  return {}
}

export function saveLocalExecPaymentGateStore(store: Record<string, ExecPaymentGateItem>): void {
  ensureStorageDir()
  try {
    writeFileSync(STORAGE_FILE, JSON.stringify(store, null, 2), 'utf-8')
  } catch (err) {
    console.error('[ExecPaymentGate] Error writing local store:', err)
  }
}

export function buildExecGateItemId(moduleType: ExecPaymentModuleType, docNo: string): string {
  return `${moduleType}:${docNo.trim().toUpperCase()}`
}

export function parseExecGateItemId(idOrDocNo: string, moduleTypeHint?: ExecPaymentModuleType): {
  moduleType: ExecPaymentModuleType
  docNo: string
} {
  const trimmed = idOrDocNo.trim()
  const colonIdx = trimmed.indexOf(':')
  if (colonIdx > 0) {
    const prefix = trimmed.slice(0, colonIdx) as ExecPaymentModuleType
    if (prefix === 'imprest' || prefix === 'salaryAdvance' || prefix === 'staffClaim') {
      return {
        moduleType: prefix,
        docNo: trimmed.slice(colonIdx + 1).trim().toUpperCase(),
      }
    }
  }
  if (moduleTypeHint) {
    return { moduleType: moduleTypeHint, docNo: trimmed.toUpperCase() }
  }
  const upper = trimmed.toUpperCase()
  if (upper.includes('OSA') || upper.startsWith('SA')) {
    return { moduleType: 'salaryAdvance', docNo: upper }
  }
  if (upper.includes('CLM') || upper.startsWith('MC')) {
    return { moduleType: 'staffClaim', docNo: upper }
  }
  return { moduleType: 'imprest', docNo: upper }
}

function readExecSigFromBcRow(row: ODataRecord, prefixCandidates: string[], role: 'COO' | 'CEO'): ExecGateActionSignature | undefined {
  for (const prefix of prefixCandidates) {
    const flag = bool(row[`${prefix}Ack`] ?? row[`${prefix}Acknowledged`] ?? row[`${prefix}Authorized`] ?? row[`${prefix}`])
    const by = str(row[`${prefix}By`] ?? row[`${prefix}UserID`])
    const at = str(row[`${prefix}At`] ?? row[`${prefix}Date`])
    if (flag || by || at) {
      return {
        actorUserId: by || role,
        actorName: by || role,
        role,
        date: at || str(row.Date || row.RequestDate) || new Date().toISOString(),
        comments: str(row[`${prefix}Comment`] ?? row[`${prefix}Comments`]) || undefined,
      }
    }
  }
  return undefined
}

export function mapBcRowToExecGateItem(moduleType: ExecPaymentModuleType, row: ODataRecord): ExecPaymentGateItem | null {
  const docNo = str(row.No || row.DocumentNo || row.AdvanceNo || row.ClaimNo).toUpperCase()
  if (!docNo) return null
  const meta = MODULE_META[moduleType]
  const amount =
    moduleType === 'imprest'
      ? num(row.TotalAmount || row.TotalNetAmount || row.ImprestAmount || row.Amount || row.RequestedAmount)
      : moduleType === 'salaryAdvance'
        ? num(row.RequestedAmount || row.AdvanceAmount || row.Amount || row.SalaryAdvanceAmount)
        : num(row.TotalAmount || row.ClaimAmount || row.Amount || row.TotalNetAmount)

  const cooAck = readExecSigFromBcRow(row, ['COOInitialAck', 'COO_Initial_Ack', 'ABHCOOInitialAck', 'ExecCOOInitialAck'], 'COO')
  const ceoAck = readExecSigFromBcRow(row, ['CEOInitialAck', 'CEO_Initial_Ack', 'ABHCEOInitialAck', 'ExecCEOInitialAck'], 'CEO')
  const genericAckFlag = bool(
    row.ExecInitialAcknowledged ||
      row.Exec_Initial_Acknowledged ||
      row.ABHExecInitialAcked ||
      row.ExecAcknowledged,
  )
  const genericAckRole =
    str(row.ExecAckRole || row.ExecInitialAckRole || row.ExecAuthority || row.Exec_Authority).toUpperCase() === 'CEO'
      ? 'CEO'
      : 'COO'
  const genericAckBy = str(row.ExecInitialAckBy || row.Exec_Initial_Ack_By)
  const genericAckAt = str(row.ExecInitialAckAt || row.Exec_Initial_Ack_At || row.Date)
  const genericAck =
    genericAckFlag || genericAckBy
      ? {
          actorUserId: genericAckBy || genericAckRole,
          actorName: genericAckBy || genericAckRole,
          role: genericAckRole as 'COO' | 'CEO',
          date: genericAckAt || new Date().toISOString(),
          comments: str(row.ExecInitialAckComment || row.ExecReviewComment || row.Exec_Review_Comment) || undefined,
        }
      : undefined

  const initialAck = cooAck || ceoAck || genericAck

  const reqRole = requiredExecReleaseRole(amount)
  const cooRel = readExecSigFromBcRow(row, ['COORelease', 'COO_Release', 'ABHCOORelease', 'COOReleaseAuthorized', 'COO_Release_Authorized'], 'COO')
  const ceoRel = readExecSigFromBcRow(row, ['CEORelease', 'CEO_Release', 'ABHCEORelease', 'CEOReleaseAuthorized', 'CEO_Release_Authorized'], 'CEO')
  const genericRelFlag = bool(
    row.ExecReleaseAuthorized ||
      row.Exec_Release_Authorized ||
      row.ABHExecReleaseAuthorized ||
      row.ReleaseAuthorized,
  )
  const genericRelRoleRaw = str(row.ExecReleaseRole || row.ExecAuthority || row.Exec_Authority).toUpperCase()
  const genericRelRole =
    genericRelRoleRaw === 'CEO' ? 'CEO' : genericRelRoleRaw === 'COO' ? 'COO' : reqRole
  const genericRelBy = str(row.ExecReleaseAuthorizedBy || row.Exec_Release_Auth_By || row.ExecReleaseAuthBy)
  const genericRelAt = str(row.ExecReleaseAuthorizedAt || row.Exec_Release_Auth_At || row.ExecReleaseAuthAt || row.Date)
  const releaseAuthorization =
    cooRel ||
    ceoRel ||
    (genericRelFlag || genericRelBy
      ? {
          actorUserId: genericRelBy || genericRelRole,
          actorName: genericRelBy || genericRelRole,
          role: genericRelRole as 'COO' | 'CEO',
          date: genericRelAt || new Date().toISOString(),
          comments: str(row.ExecReleaseComment || row.ExecReviewComment || row.Exec_Review_Comment) || undefined,
        }
      : undefined)

  const linkedPvNo = str(row.PaymentVoucherNo || row.Payment_Voucher_No || row.PVNo || row.PV_No)
  const fullyPaid = bool(row.FullyPaid || row.Fully_Paid)
  const employeeNo = str(row.EmployeeNo || row.StaffID || row.EmpNo)
  const employeeName = str(row.EmployeeName || row.StaffName || row.Payee || employeeNo || 'Employee')
  const purpose = str(row.Purpose || row.Reason || row.ClaimDescription || row.PaymentNarration || '')
  const requestDate = str(row.Date || row.RequestDate || row.DateCreated || row.ClaimDate).slice(0, 10)
  const status = str(row.Status || row.ApprovalStatus || 'Pending')
  const posted = bool(row.Posted) || status.toLowerCase() === 'posted'

  return {
    id: buildExecGateItemId(moduleType, docNo),
    moduleType,
    moduleLabel: meta.label,
    docNo,
    employeeNo,
    employeeName,
    purpose,
    requestDate,
    status,
    amount,
    execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    requiredReleaseRole: reqRole,
    execAcknowledgeSoapMethod: meta.ackMethod,
    execAuthorizeReleaseSoapMethod: meta.releaseMethod,
    initialAck,
    cooInitialAck: cooAck,
    ceoInitialAck: ceoAck,
    releaseAuthorization,
    linkedPvNo: linkedPvNo || undefined,
    fullyPaid,
    posted,
    source: 'bc',
    updatedAt: str(row.SystemModifiedAt) || new Date().toISOString(),
  }
}

function mergeWithLocalRecord(bcItem: ExecPaymentGateItem, localItem?: ExecPaymentGateItem): ExecPaymentGateItem {
  if (!localItem) return bcItem
  return {
    ...bcItem,
    amount: bcItem.amount > 0 ? bcItem.amount : localItem.amount,
    requiredReleaseRole: requiredExecReleaseRole(bcItem.amount > 0 ? bcItem.amount : localItem.amount),
    cooInitialAck: bcItem.cooInitialAck || localItem.cooInitialAck,
    ceoInitialAck: bcItem.ceoInitialAck || localItem.ceoInitialAck,
    initialAck: bcItem.initialAck || localItem.initialAck,
    releaseAuthorization: bcItem.releaseAuthorization || localItem.releaseAuthorization,
    linkedPvNo: bcItem.linkedPvNo || localItem.linkedPvNo,
    fullyPaid: Boolean(bcItem.fullyPaid || localItem.fullyPaid),
  }
}

/**
 * List Employee Advance Requests, Staff Salary Advances, and Staff Claims eligible for/tracking
 * the Universal 2-Stage Parallel COO/CEO Gate (`1.0.3.729` / `1.0.3.730`).
 */
export async function listExecPaymentGateItems(moduleFilter?: ExecPaymentModuleType): Promise<ExecPaymentGateItem[]> {
  const localStore = loadLocalExecPaymentGateStore()
  const modules: ExecPaymentModuleType[] = moduleFilter
    ? [moduleFilter]
    : ['imprest', 'salaryAdvance', 'staffClaim']

  const bcResults = await Promise.all(
    modules.map(async (mod) => {
      const meta = MODULE_META[mod]
      const rows = (await fetchOData(meta.headerService, { $top: 100 }).catch(() => [])) as ODataRecord[]
      if (!Array.isArray(rows)) return [] as ExecPaymentGateItem[]
      return rows
        .map((row) => mapBcRowToExecGateItem(mod, row))
        .filter((item): item is ExecPaymentGateItem => Boolean(item))
    }),
  )

  const byId = new Map<string, ExecPaymentGateItem>()
  for (const item of bcResults.flat()) {
    const merged = mergeWithLocalRecord(item, localStore[item.id])
    byId.set(merged.id, merged)
  }

  for (const [id, loc] of Object.entries(localStore)) {
    if (moduleFilter && loc.moduleType !== moduleFilter) continue
    if (!byId.has(id)) {
      byId.set(id, {
        ...loc,
        execReleaseLimitEtb: loc.execReleaseLimitEtb ?? EXEC_RELEASE_LIMIT_ETB,
        requiredReleaseRole: requiredExecReleaseRole(loc.amount),
      })
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const dateDiff = (b.requestDate || '').localeCompare(a.requestDate || '')
    if (dateDiff !== 0) return dateDiff
    return b.docNo.localeCompare(a.docNo)
  })
}

export async function getExecPaymentGateItem(
  moduleType: ExecPaymentModuleType,
  docNo: string,
): Promise<ExecPaymentGateItem | null> {
  const id = buildExecGateItemId(moduleType, docNo)
  const items = await listExecPaymentGateItems(moduleType)
  return items.find((item) => item.id === id) ?? null
}

export async function createPvFromAdvance(
  advanceNo: string,
  actorUserId: string,
): Promise<{ ok: boolean; advanceNo: string; pvNo: string; soapSynced: boolean }> {
  const cleanNo = advanceNo.trim().toUpperCase()
  if (!cleanNo) {
    throw Object.assign(new Error('Advance number is required to create a Payment Voucher.'), { status: 422 })
  }
  const result = await callSoapMethod('PortalAdvanceCreatePv', {
    advanceNo: cleanNo,
    actorUserID: actorUserId,
  })
  const pvNo = String(result.returnValue ?? '').trim().toUpperCase()
  if (!pvNo) {
    throw Object.assign(
      new Error(`Business Central did not return a Payment Voucher number for ${cleanNo}.`),
      { status: 502 },
    )
  }
  // Mirror linked PV No locally if a local record exists.
  const store = loadLocalExecPaymentGateStore()
  const id = buildExecGateItemId('imprest', cleanNo)
  if (store[id]) {
    store[id] = {
      ...store[id]!,
      linkedPvNo: pvNo,
      updatedAt: new Date().toISOString(),
    }
    saveLocalExecPaymentGateStore(store)
  }
  return { ok: true, advanceNo: cleanNo, pvNo, soapSynced: true }
}

/** Save or update a local exec gate record (helpful for tests or local records). */
export function upsertLocalExecPaymentGateRecord(
  input: Omit<ExecPaymentGateItem, 'id' | 'moduleLabel' | 'execReleaseLimitEtb' | 'requiredReleaseRole' | 'execAcknowledgeSoapMethod' | 'execAuthorizeReleaseSoapMethod' | 'updatedAt'> & {
    updatedAt?: string
  },
): ExecPaymentGateItem {
  const meta = MODULE_META[input.moduleType]
  const id = buildExecGateItemId(input.moduleType, input.docNo)
  const record: ExecPaymentGateItem = {
    ...input,
    id,
    docNo: input.docNo.trim().toUpperCase(),
    moduleLabel: meta.label,
    execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    requiredReleaseRole: requiredExecReleaseRole(input.amount),
    execAcknowledgeSoapMethod: meta.ackMethod,
    execAuthorizeReleaseSoapMethod: meta.releaseMethod,
    updatedAt: input.updatedAt || new Date().toISOString(),
  }
  const store = loadLocalExecPaymentGateStore()
  store[id] = record
  saveLocalExecPaymentGateStore(store)
  return record
}

/**
 * Stage 1 (Initial Ack — Before Payment Preparation / Posting):
 * COO or CEO acknowledges any Advance Request (even < 50k), Salary Advance, or Staff Claim in parallel.
 */
export async function acknowledgeExecPaymentGateItem(
  moduleType: ExecPaymentModuleType,
  docNo: string,
  actor: ExecGateActorInput,
): Promise<{ item: ExecPaymentGateItem; soapSynced: boolean; bcUnsupported?: boolean }> {
  const cleanDocNo = docNo.trim().toUpperCase()
  if (!cleanDocNo) {
    throw Object.assign(new Error('Document number is required for Initial Exec Acknowledgment.'), { status: 422 })
  }
  const meta = MODULE_META[moduleType]
  const existing = await getExecPaymentGateItem(moduleType, cleanDocNo)
  const commentText =
    actor.comments?.trim() ||
    `Stage 1 Initial ${actor.role} Acknowledgment recorded via ESSP.`

  let soapSynced = false
  let bcUnsupported = false

  if (existing?.source !== 'local') {
    try {
      await callSoapMethod(meta.ackMethod, {
        [meta.docNoParam]: cleanDocNo,
        actorUserID: actor.actorUserId,
        commentText,
      })
      soapSynced = true
    } catch (error) {
      if (soapMethodMissing(error, meta.ackMethod)) {
        bcUnsupported = true
      } else {
        throw error
      }
    }
  }

  const now = new Date().toISOString()
  const sig: ExecGateActionSignature = {
    actorUserId: actor.actorUserId,
    actorName: actor.actorName || actor.role,
    role: actor.role,
    date: now,
    comments: commentText,
  }

  const store = loadLocalExecPaymentGateStore()
  const id = buildExecGateItemId(moduleType, cleanDocNo)
  const base: ExecPaymentGateItem = existing || {
    id,
    moduleType,
    moduleLabel: meta.label,
    docNo: cleanDocNo,
    employeeNo: '',
    employeeName: '',
    purpose: '',
    requestDate: now.slice(0, 10),
    status: 'Approved',
    amount: 0,
    execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    requiredReleaseRole: 'COO',
    execAcknowledgeSoapMethod: meta.ackMethod,
    execAuthorizeReleaseSoapMethod: meta.releaseMethod,
    posted: false,
    source: 'local',
    updatedAt: now,
  }

  const updated: ExecPaymentGateItem = {
    ...base,
    initialAck: base.initialAck || sig,
    ...(actor.role === 'COO' ? { cooInitialAck: sig } : { ceoInitialAck: sig }),
    updatedAt: now,
  }
  store[id] = updated
  saveLocalExecPaymentGateStore(store)

  return { item: updated, soapSynced, bcUnsupported }
}

/**
 * Stage 2 (Release Authorization — Before Posting):
 * Amount <= 5,000,000 ETB -> COO authorizes release.
 * Amount >  5,000,000 ETB -> CEO authorizes release.
 * Requires prior Stage 1 Initial Ack (from COO or CEO) and Approved document status.
 */
export async function authorizeReleaseExecPaymentGateItem(
  moduleType: ExecPaymentModuleType,
  docNo: string,
  actor: ExecGateActorInput,
): Promise<{ item: ExecPaymentGateItem; soapSynced: boolean; bcUnsupported?: boolean }> {
  const cleanDocNo = docNo.trim().toUpperCase()
  if (!cleanDocNo) {
    throw Object.assign(new Error('Document number is required for Release Authorization.'), { status: 422 })
  }
  const meta = MODULE_META[moduleType]
  const existing = await getExecPaymentGateItem(moduleType, cleanDocNo)

  if (existing) {
    if (!existing.initialAck && !existing.cooInitialAck && !existing.ceoInitialAck) {
      throw Object.assign(
        new Error(`${existing.docNo} requires Stage 1 Initial COO/CEO Acknowledgment before Release Authorization.`),
        { status: 422, code: 'EXEC_INITIAL_ACK_REQUIRED' },
      )
    }
    const statusLower = existing.status.toLowerCase()
    if (
      statusLower === 'draft' ||
      statusLower === 'open' ||
      statusLower === 'pending' ||
      statusLower === 'pending approval' ||
      statusLower === 'rejected' ||
      statusLower === 'cancelled'
    ) {
      throw Object.assign(
        new Error(`${existing.docNo} must be Approved before Release Authorization (current status: ${existing.status}).`),
        { status: 422, code: 'EXEC_APPROVAL_REQUIRED' },
      )
    }
    const neededRole = requiredExecReleaseRole(existing.amount)
    if (neededRole !== actor.role) {
      throw Object.assign(
        new Error(
          neededRole === 'CEO'
            ? `${existing.docNo} (ETB ${existing.amount.toLocaleString()}) exceeds ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()}; CEO Release Authorization is required.`
            : `${existing.docNo} (ETB ${existing.amount.toLocaleString()}) is within ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()}; COO Release Authorization is required.`,
        ),
        { status: 403, code: 'EXEC_RELEASE_THRESHOLD_MISMATCH' },
      )
    }
  }

  const commentText =
    actor.comments?.trim() ||
    `Stage 2 ${actor.role} Release Authorization recorded via ESSP.`

  let soapSynced = false
  let bcUnsupported = false

  if (existing?.source !== 'local') {
    try {
      await callSoapMethod(meta.releaseMethod, {
        [meta.docNoParam]: cleanDocNo,
        actorUserID: actor.actorUserId,
        commentText,
      })
      soapSynced = true
    } catch (error) {
      if (soapMethodMissing(error, meta.releaseMethod)) {
        bcUnsupported = true
      } else {
        throw error
      }
    }
  }

  const now = new Date().toISOString()
  const relSig: ExecGateActionSignature = {
    actorUserId: actor.actorUserId,
    actorName: actor.actorName || actor.role,
    role: actor.role,
    date: now,
    comments: commentText,
  }

  const store = loadLocalExecPaymentGateStore()
  const id = buildExecGateItemId(moduleType, cleanDocNo)
  const base: ExecPaymentGateItem = existing || {
    id,
    moduleType,
    moduleLabel: meta.label,
    docNo: cleanDocNo,
    employeeNo: '',
    employeeName: '',
    purpose: '',
    requestDate: now.slice(0, 10),
    status: 'Approved',
    amount: 0,
    execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    requiredReleaseRole: actor.role,
    execAcknowledgeSoapMethod: meta.ackMethod,
    execAuthorizeReleaseSoapMethod: meta.releaseMethod,
    posted: false,
    source: 'local',
    updatedAt: now,
  }

  const updated: ExecPaymentGateItem = {
    ...base,
    releaseAuthorization: relSig,
    updatedAt: now,
  }
  store[id] = updated
  saveLocalExecPaymentGateStore(store)

  return { item: updated, soapSynced, bcUnsupported }
}
