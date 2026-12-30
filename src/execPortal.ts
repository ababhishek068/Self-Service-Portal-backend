import { callSoapMethod } from './bcClient.js'
import { EXEC_RELEASE_LIMIT_ETB, requiredExecReleaseRole } from './paymentVouchers.js'
import { soapMethodMissing } from './staffModules.js'

export type ExecActorRole = 'COO' | 'CEO' | 'FAD' | 'USER'

/** Matches COO job titles including the BC Employee Card typo "Chief Oprating Officer". */
export function isCooJobTitle(text: string): boolean {
  return /\bCOO\b|CHIEF\s+OPE?R?ATING\s+OFFICER/i.test(String(text ?? ''))
}

export interface ExecQueuePvItem {
  pvNo: string
  date: string
  payee: string
  linkedAdvanceNo: string
  payingBankAccount: string
  payingBankName: string
  referenceNo: string
  payMode: string
  chequeNo: string
  paymentReleaseDate: string
  amountLcy: number
  authority: string
  requiredRole: 'COO' | 'CEO'
  status: string
  reviewComment: string
  canActorRelease: boolean
}

export interface ExecQueueAdvanceItem {
  advanceNo: string
  date: string
  payee: string
  purpose: string
  projectNo: string
  linkedPvNo: string
  amountLcy: number
  authority: string
  requiredRole: 'COO' | 'CEO'
  status: string
  canActorRelease: boolean
}

export interface ExecQueueSalaryAdvanceItem {
  advanceNo: string
  date: string
  payee: string
  amountLcy: number
  authority: string
  requiredRole: 'COO' | 'CEO'
  status: string
  canActorRelease: boolean
}

export interface ExecQueueClaimItem {
  claimNo: string
  date: string
  payee: string
  amountLcy: number
  authority: string
  requiredRole: 'COO' | 'CEO'
  status: string
  canActorRelease: boolean
}

export interface ExecQueuePayrollItem {
  payrollKind: string
  periodCode: string
  projectNo: string
  region: string
  regionName: string
  description: string
  staffCount: number
  grossPay: number
  netPay: number
  authority: string
  requiredRole: 'COO' | 'CEO'
  initialAcknowledged: boolean
  canActorRelease: boolean
}

export interface ExecQueuePerDiemItem {
  surrenderNo: string
  date: string
  payee: string
  linkedPvNos: string
  amount: number
  actualSpent: number
  requiredRole: 'COO' | 'CEO'
  canActorRelease: boolean
}

export interface ExecPendingQueueResponse {
  supported: boolean
  actorUserId: string
  actorRole: ExecActorRole
  execLimitEtb: number
  paymentVouchers: ExecQueuePvItem[]
  employeeAdvances: ExecQueueAdvanceItem[]
  salaryAdvances: ExecQueueSalaryAdvanceItem[]
  staffClaims: ExecQueueClaimItem[]
  payrollReviews: ExecQueuePayrollItem[]
  perDiemSettlements: ExecQueuePerDiemItem[]
}

export interface PvDetailLine {
  lineNo: number
  type: string
  accountType: string
  accountNo: string
  accountName: string
  amount: number
  vatAmount: number
  whtAmount: number
  netAmount: number
  dimension1Code: string
  dimension2Code: string
}

export interface PvDetailAttachment {
  id: number
  fileName: string
  fileExtension: string
  attachedDate: string
  user: string
}

export interface PvDetailResponse {
  pvNo: string
  date: string
  payee: string
  onBehalfOf: string
  narration: string
  linkedAdvanceNo: string
  payingBankAccount: string
  payingBankName: string
  bankBalance: number
  referenceNo: string
  payMode: string
  chequeNo: string
  paymentReleaseDate: string
  currencyCode: string
  currencyFactor: number
  dimension1Code: string
  dimension2Code: string
  dimension1Name: string
  dimension2Name: string
  totalAmount: number
  totalAmountLcy: number
  totalVat: number
  totalWht: number
  totalNetAmount: number
  status: string
  posted: boolean
  authority: string
  requiredRole: 'COO' | 'CEO'
  execLimitEtb: number
  reviewComment: string
  cooInitialAcknowledged: boolean
  cooInitialAckBy: string
  cooInitialAckAt: string
  cooFinalApproved: boolean
  cooFinalApprovedBy: string
  cooFinalApprovedAt: string
  cooReleaseAuthorized: boolean
  cooReleaseAuthBy: string
  cooReleaseAuthAt: string
  ceoInitialAcknowledged: boolean
  ceoInitialAckBy: string
  ceoInitialAckAt: string
  ceoFinalApproved: boolean
  ceoFinalApprovedBy: string
  ceoFinalApprovedAt: string
  ceoReleaseAuthorized: boolean
  ceoReleaseAuthBy: string
  ceoReleaseAuthAt: string
  readyToPost: boolean
  sentToExecReview?: boolean
  sentToExecBy?: string
  sentToExecAt?: string
  lines: PvDetailLine[]
  attachments: PvDetailAttachment[]
}

export interface PayrollExecKey {
  payrollKind: string
  periodCode: string
  projectNo: string
  region: string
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

function asRole(raw: unknown, amountLcy: number, limit: number): 'COO' | 'CEO' {
  const upper = str(raw).toUpperCase()
  if (upper === 'CEO') return 'CEO'
  if (upper === 'COO') return 'COO'
  return requiredExecReleaseRole(amountLcy, limit)
}

function asActorRole(raw: unknown): ExecActorRole {
  const upper = str(raw).toUpperCase()
  if (upper === 'COO' || upper === 'CEO' || upper === 'FAD') return upper
  return 'USER'
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed) {
    throw Object.assign(new Error('Business Central returned an empty JSON response.'), { status: 502 })
  }
  const parsed = JSON.parse(trimmed)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw Object.assign(new Error('Business Central returned an invalid JSON object.'), { status: 502 })
  }
  return parsed as Record<string, unknown>
}

export function emptyExecPendingQueue(
  actorUserId: string,
  actorRole: ExecActorRole = 'USER',
  supported = false,
): ExecPendingQueueResponse {
  return {
    supported,
    actorUserId,
    actorRole,
    execLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    paymentVouchers: [],
    employeeAdvances: [],
    salaryAdvances: [],
    staffClaims: [],
    payrollReviews: [],
    perDiemSettlements: [],
  }
}

export function parseExecPendingQueueJson(
  raw: string,
  fallbackActorUserId = '',
): ExecPendingQueueResponse {
  const obj = safeParseJsonObject(raw)
  const limit = num(obj.execLimitEtb) > 0 ? num(obj.execLimitEtb) : EXEC_RELEASE_LIMIT_ETB

  const pvArr = Array.isArray(obj.paymentVouchers) ? obj.paymentVouchers : []
  const advArr = Array.isArray(obj.employeeAdvances) ? obj.employeeAdvances : []
  const salArr = Array.isArray(obj.salaryAdvances) ? obj.salaryAdvances : []
  const claimArr = Array.isArray(obj.staffClaims) ? obj.staffClaims : []
  const payArr = Array.isArray(obj.payrollReviews) ? obj.payrollReviews : []
  const pdArr = Array.isArray(obj.perDiemSettlements) ? obj.perDiemSettlements : []

  return {
    supported: true,
    actorUserId: str(obj.actorUserId) || fallbackActorUserId,
    actorRole: asActorRole(obj.actorRole),
    execLimitEtb: limit,
    paymentVouchers: pvArr.map((rawItem) => {
      const r = (rawItem ?? {}) as Record<string, unknown>
      const amountLcy = num(r.amountLcy)
      return {
        pvNo: str(r.pvNo),
        date: str(r.date),
        payee: str(r.payee),
        linkedAdvanceNo: str(r.linkedAdvanceNo),
        payingBankAccount: str(r.payingBankAccount),
        payingBankName: str(r.payingBankName),
        referenceNo: str(r.referenceNo),
        payMode: str(r.payMode),
        chequeNo: str(r.chequeNo),
        paymentReleaseDate: str(r.paymentReleaseDate),
        amountLcy,
        authority: str(r.authority),
        requiredRole: asRole(r.requiredRole, amountLcy, limit),
        status: str(r.status),
        reviewComment: str(r.reviewComment),
        canActorRelease: bool(r.canActorRelease),
      }
    }),
    employeeAdvances: advArr.map((rawItem) => {
      const r = (rawItem ?? {}) as Record<string, unknown>
      const amountLcy = num(r.amountLcy)
      return {
        advanceNo: str(r.advanceNo),
        date: str(r.date),
        payee: str(r.payee),
        purpose: str(r.purpose),
        projectNo: str(r.projectNo),
        linkedPvNo: str(r.linkedPvNo),
        amountLcy,
        authority: str(r.authority),
        requiredRole: asRole(r.requiredRole, amountLcy, limit),
        status: str(r.status),
        canActorRelease: bool(r.canActorRelease),
      }
    }),
    salaryAdvances: salArr.map((rawItem) => {
      const r = (rawItem ?? {}) as Record<string, unknown>
      const amountLcy = num(r.amountLcy)
      return {
        advanceNo: str(r.advanceNo),
        date: str(r.date),
        payee: str(r.payee),
        amountLcy,
        authority: str(r.authority),
        requiredRole: asRole(r.requiredRole, amountLcy, limit),
        status: str(r.status),
        canActorRelease: bool(r.canActorRelease),
      }
    }),
    staffClaims: claimArr.map((rawItem) => {
      const r = (rawItem ?? {}) as Record<string, unknown>
      const amountLcy = num(r.amountLcy)
      return {
        claimNo: str(r.claimNo),
        date: str(r.date),
        payee: str(r.payee),
        amountLcy,
        authority: str(r.authority),
        requiredRole: asRole(r.requiredRole, amountLcy, limit),
        status: str(r.status),
        canActorRelease: bool(r.canActorRelease),
      }
    }),
    payrollReviews: payArr.map((rawItem) => {
      const r = (rawItem ?? {}) as Record<string, unknown>
      const netPay = num(r.netPay)
      return {
        payrollKind: str(r.payrollKind),
        periodCode: str(r.periodCode),
        projectNo: str(r.projectNo),
        region: str(r.region),
        regionName: str(r.regionName),
        description: str(r.description),
        staffCount: num(r.staffCount),
        grossPay: num(r.grossPay),
        netPay,
        authority: str(r.authority),
        requiredRole: asRole(r.requiredRole, netPay, limit),
        initialAcknowledged: bool(r.initialAcknowledged),
        canActorRelease: bool(r.canActorRelease),
      }
    }),
    perDiemSettlements: pdArr.map((rawItem) => {
      const r = (rawItem ?? {}) as Record<string, unknown>
      return {
        surrenderNo: str(r.surrenderNo),
        date: str(r.date),
        payee: str(r.payee),
        linkedPvNos: str(r.linkedPvNos),
        amount: num(r.amount),
        actualSpent: num(r.actualSpent),
        requiredRole: str(r.requiredRole).toUpperCase() === 'CEO' ? 'CEO' : 'COO',
        canActorRelease: bool(r.canActorRelease),
      }
    }),
  }
}

export function parsePvDetailJson(raw: string): PvDetailResponse {
  const obj = safeParseJsonObject(raw)
  const limit = num(obj.execLimitEtb) > 0 ? num(obj.execLimitEtb) : EXEC_RELEASE_LIMIT_ETB
  const totalAmountLcy = num(obj.totalAmountLcy)
  const linesArr = Array.isArray(obj.lines) ? obj.lines : []
  const attArr = Array.isArray(obj.attachments) ? obj.attachments : []

  return {
    pvNo: str(obj.pvNo),
    date: str(obj.date),
    payee: str(obj.payee),
    onBehalfOf: str(obj.onBehalfOf),
    narration: str(obj.narration),
    linkedAdvanceNo: str(obj.linkedAdvanceNo),
    payingBankAccount: str(obj.payingBankAccount),
    payingBankName: str(obj.payingBankName),
    bankBalance: num(obj.bankBalance),
    referenceNo: str(obj.referenceNo),
    payMode: str(obj.payMode),
    chequeNo: str(obj.chequeNo),
    paymentReleaseDate: str(obj.paymentReleaseDate),
    currencyCode: str(obj.currencyCode),
    currencyFactor: num(obj.currencyFactor),
    dimension1Code: str(obj.dimension1Code),
    dimension2Code: str(obj.dimension2Code),
    dimension1Name: str(obj.dimension1Name),
    dimension2Name: str(obj.dimension2Name),
    totalAmount: num(obj.totalAmount),
    totalAmountLcy,
    totalVat: num(obj.totalVat),
    totalWht: num(obj.totalWht),
    totalNetAmount: num(obj.totalNetAmount),
    status: str(obj.status),
    posted: bool(obj.posted),
    authority: str(obj.authority),
    requiredRole: asRole(obj.requiredRole, totalAmountLcy, limit),
    execLimitEtb: limit,
    reviewComment: str(obj.reviewComment),
    cooInitialAcknowledged: bool(obj.cooInitialAcknowledged),
    cooInitialAckBy: str(obj.cooInitialAckBy),
    cooInitialAckAt: str(obj.cooInitialAckAt),
    cooFinalApproved: bool(obj.cooFinalApproved),
    cooFinalApprovedBy: str(obj.cooFinalApprovedBy),
    cooFinalApprovedAt: str(obj.cooFinalApprovedAt),
    cooReleaseAuthorized: bool(obj.cooReleaseAuthorized),
    cooReleaseAuthBy: str(obj.cooReleaseAuthBy),
    cooReleaseAuthAt: str(obj.cooReleaseAuthAt),
    ceoInitialAcknowledged: bool(obj.ceoInitialAcknowledged),
    ceoInitialAckBy: str(obj.ceoInitialAckBy),
    ceoInitialAckAt: str(obj.ceoInitialAckAt),
    ceoFinalApproved: bool(obj.ceoFinalApproved),
    ceoFinalApprovedBy: str(obj.ceoFinalApprovedBy),
    ceoFinalApprovedAt: str(obj.ceoFinalApprovedAt),
    ceoReleaseAuthorized: bool(obj.ceoReleaseAuthorized),
    ceoReleaseAuthBy: str(obj.ceoReleaseAuthBy),
    ceoReleaseAuthAt: str(obj.ceoReleaseAuthAt),
    readyToPost: bool(obj.readyToPost),
    sentToExecReview: bool(obj.sentToExecReview),
    sentToExecBy: str(obj.sentToExecBy),
    sentToExecAt: str(obj.sentToExecAt),
    lines: linesArr.map((rawLine) => {
      const l = (rawLine ?? {}) as Record<string, unknown>
      return {
        lineNo: num(l.lineNo),
        type: str(l.type),
        accountType: str(l.accountType),
        accountNo: str(l.accountNo),
        accountName: str(l.accountName),
        amount: num(l.amount),
        vatAmount: num(l.vatAmount),
        whtAmount: num(l.whtAmount),
        netAmount: num(l.netAmount),
        dimension1Code: str(l.dimension1Code),
        dimension2Code: str(l.dimension2Code),
      }
    }),
    attachments: attArr.map((rawAtt) => {
      const a = (rawAtt ?? {}) as Record<string, unknown>
      return {
        id: num(a.id),
        fileName: str(a.fileName),
        fileExtension: str(a.fileExtension),
        attachedDate: str(a.attachedDate),
        user: str(a.user),
      }
    }),
  }
}

export async function fetchExecPendingQueue(
  actorUserId: string,
  fallbackActorRole: ExecActorRole = 'USER',
): Promise<ExecPendingQueueResponse> {
  try {
    const result = await callSoapMethod('PortalExecPendingQueueJson', {
      actorUserID: actorUserId,
    })
    if (!result.returnValue) {
      return emptyExecPendingQueue(actorUserId, fallbackActorRole, true)
    }
    return parseExecPendingQueueJson(result.returnValue, actorUserId)
  } catch (error) {
    if (soapMethodMissing(error, 'PortalExecPendingQueueJson')) {
      return emptyExecPendingQueue(actorUserId, fallbackActorRole, false)
    }
    throw error
  }
}

export async function fetchBcPvDetail(pvNo: string): Promise<PvDetailResponse> {
  const cleanPvNo = pvNo.trim().toUpperCase()
  if (!cleanPvNo) {
    throw Object.assign(new Error('Payment Voucher number is required.'), { status: 422 })
  }
  const result = await callSoapMethod('PortalPvDetailJson', { pvNo: cleanPvNo })
  if (!result.returnValue) {
    throw Object.assign(new Error(`Business Central returned empty details for Payment Voucher ${cleanPvNo}.`), {
      status: 502,
    })
  }
  return parsePvDetailJson(result.returnValue)
}

export async function approveAndReleaseBcPv(
  pvNo: string,
  actorUserId: string,
  commentText: string,
): Promise<{ ok: boolean; pvNo: string }> {
  const cleanPvNo = pvNo.trim().toUpperCase()
  if (!cleanPvNo) {
    throw Object.assign(new Error('Payment Voucher number is required.'), { status: 422 })
  }
  await callSoapMethod('PortalPvExecApproveAndRelease', {
    pvNo: cleanPvNo,
    actorUserID: actorUserId,
    commentText: commentText.trim().slice(0, 250),
  })
  return { ok: true, pvNo: cleanPvNo }
}

export async function returnBcPvToPayables(
  pvNo: string,
  actorUserId: string,
  commentText: string,
): Promise<{ ok: boolean; pvNo: string }> {
  const cleanPvNo = pvNo.trim().toUpperCase()
  if (!cleanPvNo) {
    throw Object.assign(new Error('Payment Voucher number is required.'), { status: 422 })
  }
  const cleaned = commentText.trim()
  if (!cleaned) {
    throw Object.assign(
      new Error(`Enter a reason before returning Payment Voucher ${cleanPvNo} to Payables.`),
      { status: 422 },
    )
  }
  await callSoapMethod('PortalPvExecReturn', {
    pvNo: cleanPvNo,
    actorUserID: actorUserId,
    commentText: cleaned.slice(0, 250),
  })
  return { ok: true, pvNo: cleanPvNo }
}

export async function payrollExecAction(
  action: 'acknowledge' | 'authorizeRelease' | 'approveAndRelease',
  key: PayrollExecKey,
  actorUserId: string,
  commentText: string,
): Promise<{ ok: boolean; method: string }> {
  const payrollKind = str(key.payrollKind)
  const periodCode = str(key.periodCode)
  const projectNo = str(key.projectNo)
  const region = str(key.region)
  if (!payrollKind || !periodCode) {
    throw Object.assign(new Error('payrollKind and periodCode are required.'), { status: 422 })
  }
  const method =
    action === 'acknowledge'
      ? 'PortalPayrollExecAcknowledge'
      : action === 'authorizeRelease'
        ? 'PortalPayrollExecAuthorizeRelease'
        : 'PortalPayrollExecApproveAndRelease'

  await callSoapMethod(method, {
    payrollKind: payrollKind.slice(0, 30),
    periodCode: periodCode.slice(0, 20),
    projectNo: projectNo.slice(0, 20),
    region: region.slice(0, 50),
    actorUserID: actorUserId,
    commentText: commentText.trim().slice(0, 250),
  })
  return { ok: true, method }
}

export async function generateBcPvPdf(
  pvNo: string,
  actorUserId: string,
): Promise<{ fileName: string; buffer: Buffer }> {
  const cleanPvNo = pvNo.trim().toUpperCase()
  if (!cleanPvNo) {
    throw Object.assign(new Error('Payment Voucher number is required.'), { status: 422 })
  }
  const safeName = `${cleanPvNo.replace(/[^A-Za-z0-9_-]/g, '_')}_PV.pdf`
  const result = await callSoapMethod('GeneratePVReport', {
    docNo: cleanPvNo,
    filenameFromApp: safeName,
    myUserID: actorUserId,
  })
  if (!result.returnValue) {
    throw Object.assign(new Error(`Business Central did not generate a PDF for Payment Voucher ${cleanPvNo}.`), {
      status: 502,
    })
  }
  return {
    fileName: safeName,
    buffer: Buffer.from(result.returnValue, 'base64'),
  }
}
