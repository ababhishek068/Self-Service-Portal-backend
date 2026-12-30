import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { callSoapMethod } from './bcClient.js'
import { parseSoapJson } from './localPurchaseFlow.js'
import { soapMethodMissing } from './staffModules.js'
import {
  calculateReceiptWithholdingTax,
  deleteStoredSettlementReceipt,
  listStoredSettlementReceipts,
  normalizeSettlementReceiptType,
  summarizeReceiptWithholding,
  upsertStoredSettlementReceipt,
  type SettlementReceiptEntry,
  type SettlementReceiptType,
} from './withholdingTax.js'

export type SettleableAdvance = {
  advanceNo: string
  purpose: string
  requestPurposeText: string
  amount: number
  date: string
  fullyPaid: boolean
  posted: boolean
}

/**
 * BC 1.0.3.653: a paid advance whose receipt the requester has not confirmed in ESSP yet. BC 1.0.3.662: any approved
 * one (the requester confirms when the money reaches them); `paid` says whether Finance's payment is in BC.
 */
export type AwaitingReceiptAdvance = {
  advanceNo: string
  purpose: string
  amount: number
  datePosted: string
  paid: boolean
}

/**
 * BC 1.0.3.667 (client, 17 Nov 2026): one advance not settled yet — from submission until its settlement is posted.
 * `stage`: pendingApproval, awaitingPayment, confirmReceipt, paymentNotRecorded, readyToSettle, settlementDraft,
 * settlementSubmitted. It must be settled by `settlementDueDate` (Activity End Date + `settlementDueDays`).
 */
export type OutstandingAdvance = {
  advanceNo: string
  purpose: string
  requestPurposeText: string
  amount: number
  status: string
  stage: string
  settlementNo: string
  activityEndDate: string
  settlementDueDate: string
  overdue: boolean
  daysOverdue: number
}

/**
 * BC 1.0.3.667: an employee with `maxUnsettled` (4) advances not settled cannot request a new one (`canRequest`
 * false); overdue ones are reminded in the bell and by a daily BC e-mail.
 */
export type AdvanceOutstanding = {
  maxUnsettled: number
  settlementDueDays: number
  unsettledCount: number
  overdueCount: number
  canRequest: boolean
  advances: OutstandingAdvance[]
}

export function parseAdvanceOutstanding(value: unknown): AdvanceOutstanding | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const advances = (Array.isArray(raw.advances) ? raw.advances : [])
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => ({
      advanceNo: str(row.advanceNo),
      purpose: str(row.purpose),
      requestPurposeText: str(row.requestPurposeText),
      amount: num(row.amount),
      status: str(row.status),
      stage: str(row.stage),
      settlementNo: str(row.settlementNo),
      activityEndDate: bcDate(row.activityEndDate),
      settlementDueDate: bcDate(row.settlementDueDate),
      overdue: bool(row.overdue),
      daysOverdue: Math.max(0, Math.trunc(num(row.daysOverdue))),
    }))
    .filter((row) => row.advanceNo)
  const maxUnsettled = Math.max(0, Math.trunc(num(raw.maxUnsettled)))
  const unsettledCount = Math.max(advances.length, Math.trunc(num(raw.unsettledCount)))
  return {
    maxUnsettled,
    settlementDueDays: Math.max(0, Math.trunc(num(raw.settlementDueDays))),
    unsettledCount,
    overdueCount: advances.filter((row) => row.overdue).length,
    // BC decides; without its flag, the count against the limit.
    canRequest: raw.canRequest === undefined ? !(maxUnsettled > 0 && unsettledCount >= maxUnsettled) : bool(raw.canRequest),
    advances,
  }
}

export type AdvanceSettlementContext = {
  employeeNo: string
  settleableAdvances: SettleableAdvance[]
  /** BC 1.0.3.667: advances not settled, their settle-by dates and whether a new advance may be requested. */
  outstanding: AdvanceOutstanding | null
  /** BC 1.0.3.653: settlement only after the requester confirmed receipt (false on older BC). */
  supportsReceiptConfirmation: boolean
  /** BC 1.0.3.662: receipt can be confirmed right after approval, before Finance's payment is in BC. */
  receiptAfterApproval: boolean
  /** BC 1.0.3.663: expense entries can be changed and removed, with a receipt / reference no. */
  supportsExpenseEntries: boolean
  /** BC 1.0.3.669: Option 1 (full with receipt) / Option 2 (with and without receipt) settlement. */
  supportsSettlementOptions: boolean
  /** BC 1.0.3.723: the Finance Checker closes a posted settlement; settlement is done only after closing. */
  supportsSettlementClosing: boolean
  settlementDone: boolean
  financeReview: 'waiting' | 'sentBack' | 'closed' | ''
  financeClosedOn: string
  /** BC 1.0.3.728: Settlement V2 additive keys. */
  flowStage: string
  linkedAdvancesTotal: number
  linkedPvNos: string[]
  /** Returned by Payables / Reviewer before posting so the originating employee can correct receipts & resubmit. */
  returnedForCorrection?: boolean
  returnComment?: string
  returnedBy?: string
  returnedAt?: string
  /** Receipt-by-receipt entries & 3% WHT calculation summary. */
  receipts?: SettlementReceiptEntry[]
  whtSummary?: ReturnType<typeof summarizeReceiptWithholding>
  awaitingReceipt: AwaitingReceiptAdvance[]
  surrenderNo: string
  status: string
  advanceNo: string
  totalAdvanceReceived: number
  totalActualExpenses: number
  settlementBalance: number
  settlementOutcome: 'fullySettled' | 'refundDue' | 'additionalClaim' | ''
  settlementOutcomeCaption: string
  refundAmount: number
  refundDate: string
  refundPaymentReference: string
  additionalClaimAmount: number
  additionalClaimJustification: string
  declarationConfirmed: boolean
  /** BC 1.0.3.669 */
  settlementOption: 'option1' | 'option2'
  receiptedAmount: number
  nonReceiptedAmount: number
  settlementReceiptNo: string
  /** Client specification (26 Nov 2026): Pay Now vs Pay Later (Pending Refund) under ETB 5,000 */
  refundSettlementOption?: 'payNow' | 'payLater'
  pendingRepaymentAmount?: number
  remarks: string
  purpose: string
  advance?: {
    advanceNo: string
    employeeName: string
    purpose: string
    requestPurposeText: string
    amount: number
    paymentDate: string
  }
  lines: Array<Record<string, unknown>>
}

function str(value: unknown) {
  return value === undefined || value === null ? '' : String(value).trim()
}

function num(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function bool(value: unknown) {
  if (typeof value === 'boolean') return value
  const text = str(value).toLowerCase()
  return text === 'true' || text === '1' || text === 'yes'
}

/** yyyy-mm-dd, or '' for a blank BC date. */
function bcDate(value: unknown) {
  const text = str(value).slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !text.startsWith('0001-') ? text : ''
}

function outcomeKey(value: unknown): AdvanceSettlementContext['settlementOutcome'] {
  const key = str(value)
  if (key === 'fullySettled' || key === 'refundDue' || key === 'additionalClaim') return key
  return ''
}

function financeReviewKey(value: unknown): AdvanceSettlementContext['financeReview'] {
  const key = str(value)
  if (key === 'waiting' || key === 'sentBack' || key === 'closed') return key
  const lower = key.toLowerCase()
  if (lower.includes('checker') || lower === 'waiting') return 'waiting'
  if (lower.includes('sent back') || lower === 'sentback') return 'sentBack'
  if (lower === 'closed') return 'closed'
  return ''
}

function parsePvNos(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => str(v)).filter(Boolean)
  }
  const text = str(value)
  if (!text) return []
  return text
    .split(/[,;|]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function parseSettlementLines(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return []
  return value
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => {
      const actualSpent = num(row.actualSpent ?? row.ActualSpent ?? row.grossAmount)
      const receiptTypeRaw = row.receiptType ?? row.ReceiptType
      const receiptType = receiptTypeRaw !== undefined && str(receiptTypeRaw) !== '' ? normalizeSettlementReceiptType(receiptTypeRaw) : undefined
      const vatPercent = row.vatPercent !== undefined ? num(row.vatPercent) : row.vatRate !== undefined ? num(row.vatRate) : undefined
      const hasVatOrType = receiptType !== undefined || vatPercent !== undefined
      const calc = hasVatOrType && actualSpent > 0
        ? calculateReceiptWithholdingTax({
            receiptType: receiptType ?? 'Receipt with TIN No',
            vatPercent: vatPercent ?? 0,
            transactionType: row.purchaseCategory ?? row.transactionType ?? 'exempt',
            grossAmount: actualSpent,
          })
        : null
      const beforeVatAmount =
        row.beforeVatAmount !== undefined
          ? num(row.beforeVatAmount)
          : calc
            ? calc.beforeVatAmount
            : actualSpent
      const vatAmount =
        row.vatAmount !== undefined ? num(row.vatAmount) : calc ? calc.vatAmount : 0
      const includingTotal =
        row.includingTotal !== undefined
          ? num(row.includingTotal)
          : calc
            ? calc.includingTotal
            : actualSpent
      const taxRemark = str(row.taxRemark ?? row.TaxRemark) || (calc ? calc.ruleSummary : '')
      return {
        ...row,
        ...(receiptType ? { receiptType } : {}),
        beforeVatAmount,
        vatPercent: vatPercent ?? calc?.vatPercent ?? 0,
        vatAmount,
        includingTotal,
        ...(taxRemark ? { taxRemark } : {}),
      }
    })
}

export function parseAdvanceSettlementContext(returnValue: unknown): AdvanceSettlementContext {
  const raw = parseSoapJson(returnValue)
  const advances = Array.isArray(raw.settleableAdvances) ? raw.settleableAdvances : []
  const settleableAdvances = advances
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const record = row as Record<string, unknown>
      const advanceNo = str(record.advanceNo ?? record.AdvanceNo)
      if (!advanceNo) return null
      return {
        advanceNo,
        purpose: str(record.purpose ?? record.Purpose),
        requestPurposeText: str(record.requestPurposeText ?? record.RequestPurposeText),
        amount: num(record.amount ?? record.Amount),
        date: str(record.date ?? record.Date ?? record.paymentDate),
        fullyPaid: bool(record.fullyPaid ?? record.FullyPaid),
        posted: bool(record.posted ?? record.Posted),
      }
    })
    .filter(Boolean) as SettleableAdvance[]

  const advanceRaw =
    raw.advance && typeof raw.advance === 'object' ? (raw.advance as Record<string, unknown>) : null

  const awaiting = Array.isArray(raw.awaitingReceipt) ? raw.awaitingReceipt : []
  const awaitingReceipt = awaiting
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((record) => ({
      advanceNo: str(record.advanceNo),
      purpose: str(record.purpose),
      amount: num(record.amount),
      datePosted: str(record.datePosted),
      // Before BC 662 only paid advances were listed.
      paid: record.paid === undefined ? true : bool(record.paid),
    }))
    .filter((row) => row.advanceNo)

  return {
    employeeNo: str(raw.employeeNo),
    settleableAdvances,
    outstanding: parseAdvanceOutstanding(raw.outstanding),
    supportsReceiptConfirmation: bool(raw.supportsReceiptConfirmation),
    receiptAfterApproval: bool(raw.receiptAfterApproval),
    supportsExpenseEntries: bool(raw.supportsExpenseEntries),
    supportsSettlementOptions: bool(raw.supportsSettlementOptions),
    supportsSettlementClosing: bool(raw.supportsSettlementClosing),
    settlementDone: raw.settlementDone === undefined ? false : bool(raw.settlementDone),
    financeReview: financeReviewKey(raw.financeReview),
    financeClosedOn: str(raw.financeClosedOn),
    flowStage: str(raw.flowStage),
    linkedAdvancesTotal: num(raw.linkedAdvancesTotal),
    linkedPvNos: parsePvNos(raw.linkedPvNos),
    returnedForCorrection: bool(raw.returnedForCorrection),
    returnComment: str(raw.returnComment),
    returnedBy: str(raw.returnedBy),
    returnedAt: str(raw.returnedAt),
    awaitingReceipt,
    surrenderNo: str(raw.surrenderNo),
    status: str(raw.status),
    advanceNo: str(raw.advanceNo),
    totalAdvanceReceived: num(raw.totalAdvanceReceived),
    totalActualExpenses: num(raw.totalActualExpenses),
    settlementBalance: num(raw.settlementBalance),
    settlementOutcome: outcomeKey(raw.settlementOutcome),
    settlementOutcomeCaption: str(raw.settlementOutcomeCaption),
    refundAmount: num(raw.refundAmount),
    refundDate: str(raw.refundDate),
    refundPaymentReference: str(raw.refundPaymentReference),
    additionalClaimAmount: num(raw.additionalClaimAmount),
    additionalClaimJustification: str(raw.additionalClaimJustification),
    declarationConfirmed: bool(raw.declarationConfirmed),
    settlementOption: str(raw.settlementOption) === 'option2' ? 'option2' : 'option1',
    receiptedAmount: num(raw.receiptedAmount),
    nonReceiptedAmount: num(raw.nonReceiptedAmount),
    settlementReceiptNo: str(raw.settlementReceiptNo),
    refundSettlementOption:
      str(raw.refundSettlementOption).toLowerCase() === 'paylater' ||
      str(raw.refundPaymentReference) === 'PENDING_REPAYMENT'
        ? 'payLater'
        : 'payNow',
    pendingRepaymentAmount:
      num(raw.pendingRepaymentAmount) ||
      (str(raw.refundPaymentReference) === 'PENDING_REPAYMENT' ? num(raw.refundAmount) : 0),
    remarks: str(raw.remarks),
    purpose: str(raw.purpose),
    advance: advanceRaw
      ? {
          advanceNo: str(advanceRaw.advanceNo),
          employeeName: str(advanceRaw.employeeName),
          purpose: str(advanceRaw.purpose),
          requestPurposeText: str(advanceRaw.requestPurposeText),
          amount: num(advanceRaw.amount),
          paymentDate: str(advanceRaw.paymentDate),
        }
      : undefined,
    lines: parseSettlementLines(raw.lines),
  }
}

/** BC 1.0.3.667: `outstanding` of the Advance Request context (PortalAdvancePaymentContext); null on older BC. */
export async function getAdvanceOutstanding(employeeNo: string) {
  const result = await callSoapMethod('PortalAdvancePaymentContext', { employeeNo })
  return parseAdvanceOutstanding(parseSoapJson(result.returnValue).outstanding)
}

export function advanceLimitMessage(outstanding: AdvanceOutstanding) {
  const nos = outstanding.advances.map((row) => row.advanceNo).join(', ')
  return (
    `You cannot request a new advance yet: ${outstanding.unsettledCount} of your advances are not settled` +
    `${nos ? ` (${nos})` : ''} and the limit is ${outstanding.maxUnsettled}. ` +
    'Settle at least one of them under Advance Settlement, then request again.'
  )
}

/**
 * Client rule (17 Nov 2026): no new advance while the employee has the maximum not settled (4). Checked before a new
 * advance is created with Submit, so nothing is left behind; BC 1.0.3.667 refuses the submit as well. When BC cannot
 * answer (or is older), BC's own check on submit decides.
 */
export async function assertAdvanceRequestAllowed(employeeNo: string) {
  if (!employeeNo) return
  let outstanding: AdvanceOutstanding | null = null
  try {
    outstanding = await getAdvanceOutstanding(employeeNo)
  } catch {
    return
  }
  if (outstanding && !outstanding.canRequest) {
    throw Object.assign(new Error(advanceLimitMessage(outstanding)), { status: 422, code: 'ADVANCE_LIMIT_REACHED' })
  }
}

export type AdvanceReceiptConfirmation = {
  advanceNo: string
  employeeNo: string
  confirmedAt: string
  remarks?: string
}

function receiptsStorePath() {
  const root =
    process.env.PORTAL_DATA_DIR ||
    process.env.PORTAL_DATA ||
    path.join(process.cwd(), 'portal-data')
  return path.join(root, 'advance-receipt-confirmations.json')
}

let inMemoryReceipts: Record<string, AdvanceReceiptConfirmation> | null = null

export async function readAdvanceReceiptConfirmations(): Promise<Record<string, AdvanceReceiptConfirmation>> {
  if (inMemoryReceipts) return inMemoryReceipts
  try {
    const raw = await readFile(receiptsStorePath(), 'utf8')
    const parsed = JSON.parse(raw) as Record<string, AdvanceReceiptConfirmation>
    inMemoryReceipts = parsed && typeof parsed === 'object' ? parsed : {}
    return inMemoryReceipts
  } catch {
    inMemoryReceipts = {}
    return inMemoryReceipts
  }
}

export async function recordAdvanceReceiptConfirmation(
  employeeNo: string,
  advanceNo: string,
  remarks = '',
): Promise<AdvanceReceiptConfirmation> {
  const store = await readAdvanceReceiptConfirmations()
  const key = advanceNo.trim().toUpperCase()
  const record: AdvanceReceiptConfirmation = {
    advanceNo: key,
    employeeNo: employeeNo.trim(),
    confirmedAt: new Date().toISOString(),
    remarks: remarks.trim(),
  }
  store[key] = record
  inMemoryReceipts = store
  try {
    const filePath = receiptsStorePath()
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, JSON.stringify(store, null, 2), 'utf8')
  } catch {
    // Non-fatal if disk write fails
  }
  return record
}

export function isAdvanceReceiptConfirmedLocally(advanceNo: string): boolean {
  if (!inMemoryReceipts || !advanceNo) return false
  return Boolean(inMemoryReceipts[advanceNo.trim().toUpperCase()])
}

export function getAdvanceReceiptConfirmationLocally(advanceNo: string): AdvanceReceiptConfirmation | undefined {
  if (!inMemoryReceipts || !advanceNo) return undefined
  return inMemoryReceipts[advanceNo.trim().toUpperCase()]
}

export async function getAdvanceSettlementContext(employeeNo: string, surrenderNo = '') {
  const result = await callSoapMethod('PortalAdvanceSettlementContext', {
    employeeNo,
    surrenderNo,
  })
  const context = parseAdvanceSettlementContext(result.returnValue)

  try {
    const localReceipts = await readAdvanceReceiptConfirmations()
    const empReceipts = Object.values(localReceipts).filter(
      (r) => !employeeNo || r.employeeNo.toUpperCase() === employeeNo.toUpperCase(),
    )
    if (empReceipts.length > 0) {
      const confirmedNos = new Set(empReceipts.map((r) => r.advanceNo.toUpperCase()))
      // Remove confirmed advances from awaitingReceipt
      context.awaitingReceipt = (context.awaitingReceipt ?? []).filter(
        (row) => !confirmedNos.has(row.advanceNo.toUpperCase()),
      )
      // Ensure confirmed advances are in settleableAdvances if not already present
      const settleableNos = new Set(context.settleableAdvances.map((row) => row.advanceNo.toUpperCase()))
      for (const rec of empReceipts) {
        if (!settleableNos.has(rec.advanceNo)) {
          context.settleableAdvances.push({
            advanceNo: rec.advanceNo,
            purpose: rec.remarks || 'Advance Payment',
            requestPurposeText: '',
            amount: 0,
            date: rec.confirmedAt.slice(0, 10),
            fullyPaid: true,
            posted: true,
          })
        }
      }
    }
  } catch {
    // Non-fatal if reading local confirmations fails
  }

  try {
    const returnOverlay = surrenderNo ? getSettlementReturnOverlay(surrenderNo) : null
    if (returnOverlay && returnOverlay.active && !context.returnedForCorrection) {
      context.returnedForCorrection = true
      context.returnComment = returnOverlay.comment
      context.returnedBy = returnOverlay.returnedBy
      context.returnedAt = returnOverlay.returnedAt
    }

    const bcReceipts: SettlementReceiptEntry[] = (context.lines ?? [])
      .filter((line) =>
        str(
          line.receiptDate ||
            line.vendorName ||
            line.purchaseCategory ||
            line.referenceNo ||
            line.receiptType ||
            line.beforeVatAmount ||
            line.vatAmount,
        ),
      )
      .map((line, index) => {
        const amount = num(line.actualSpent ?? line.issuedAmount ?? 0)
        const txType = str(line.purchaseCategory || 'exempt')
        const vatPercent = line.vatPercent !== undefined ? num(line.vatPercent) : 0
        const receiptType: SettlementReceiptType = line.receiptType
          ? normalizeSettlementReceiptType(line.receiptType)
          : 'Receipt with TIN No'
        const calc = calculateReceiptWithholdingTax({
          receiptType,
          vatPercent,
          transactionType: txType,
          grossAmount: amount,
        })
        const entryNo = Number(line.lineNo ?? index + 1)
        const beforeVatAmount =
          line.beforeVatAmount !== undefined && num(line.beforeVatAmount) > 0
            ? num(line.beforeVatAmount)
            : calc.beforeVatAmount
        const vatAmount =
          line.vatAmount !== undefined ? num(line.vatAmount) : calc.vatAmount
        const includingTotal =
          line.includingTotal !== undefined && num(line.includingTotal) > 0
            ? num(line.includingTotal)
            : calc.includingTotal
        return {
          id: `bc-${entryNo}`,
          entryNo,
          surrenderNo: context.surrenderNo || surrenderNo,
          receiptNo: str(line.referenceNo || line.cashReceiptNo || `LINE-${entryNo}`),
          receiptDate: bcDate(line.receiptDate) || context.advance?.paymentDate || new Date().toISOString().slice(0, 10),
          vendorName: str(line.vendorName || context.advance?.employeeName || 'Supplier / Payee'),
          vendorTin: str(line.vendorTin),
          receiptType: calc.receiptType,
          transactionType: calc.transactionType,
          description: str(line.expenseDescription || line.accountName),
          grossAmount: calc.grossAmount,
          beforeVatAmount,
          vatPercent: calc.vatPercent,
          vatAmount,
          includingTotal,
          thresholdAmount: calc.thresholdAmount,
          whtEligible: line.whtApplicable !== undefined ? bool(line.whtApplicable) : calc.whtEligible,
          whtRate: line.whtRate !== undefined ? num(line.whtRate) : calc.whtRate,
          whtAmount: line.whtAmount !== undefined ? num(line.whtAmount) : calc.whtAmount,
          netAmount: line.netAmount !== undefined ? num(line.netAmount) : calc.netAmount,
          taxRemark: str(line.taxRemark) || calc.ruleSummary,
          verifiedByFinance: bool(line.verifiedByFinance),
          updatedAt: new Date().toISOString(),
        }
      })
      .filter((row) => row.grossAmount > 0)

    const localReceipts = surrenderNo ? listStoredSettlementReceipts(surrenderNo) : []
    const receipts = localReceipts.length > 0 ? localReceipts : bcReceipts
    context.receipts = receipts
    context.whtSummary = summarizeReceiptWithholding(receipts)
  } catch {
    // Non-fatal if receipt enrichment fails
  }

  return context
}

type SettlementReturnOverlay = {
  surrenderNo: string
  active: boolean
  comment: string
  returnedBy: string
  returnedAt: string
}

function returnOverlayPath() {
  const root =
    process.env.PORTAL_DATA_DIR ||
    process.env.PORTAL_DATA ||
    path.join(process.cwd(), 'data')
  return path.join(root, 'advance-settlement-returns.json')
}

function readReturnOverlays(): Record<string, SettlementReturnOverlay> {
  try {
    const file = returnOverlayPath()
    if (!existsSync(file)) return {}
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SettlementReturnOverlay>) : {}
  } catch {
    return {}
  }
}

function writeReturnOverlays(store: Record<string, SettlementReturnOverlay>) {
  try {
    const file = returnOverlayPath()
    const dir = path.dirname(file)
    if (!existsSync(dir)) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
    }
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8')
    renameSync(tmp, file)
  } catch {
    // Non-fatal if disk overlay write fails
  }
}

export function getSettlementReturnOverlay(surrenderNo: string): SettlementReturnOverlay | null {
  const key = surrenderNo.trim().toUpperCase()
  if (!key) return null
  return readReturnOverlays()[key] ?? null
}

export async function clearSettlementReturnOverlay(surrenderNo: string) {
  const key = surrenderNo.trim().toUpperCase()
  if (!key) return
  const store = readReturnOverlays()
  if (!store[key]) return
  store[key] = { ...store[key]!, active: false }
  const file = returnOverlayPath()
  await mkdir(path.dirname(file), { recursive: true })
  writeReturnOverlays(store)
}

export async function returnAdvanceSettlementForCorrection(input: {
  surrenderNo: string
  comment: string
  actorUserId: string
  actorName: string
}) {
  const surrenderNo = input.surrenderNo.trim().toUpperCase()
  const comment = input.comment.trim()
  if (!surrenderNo) throw Object.assign(new Error('Settlement document number is required.'), { status: 422 })
  if (comment.length < 3) {
    throw Object.assign(new Error('Specify the reason for returning this settlement (at least 3 characters).'), { status: 422 })
  }

  let bcNative = false
  let refreshedContext: AdvanceSettlementContext | undefined
  try {
    const res = await callSoapMethod('PortalAdvanceSettlementReturn', {
      surrenderNo,
      commentText: comment.slice(0, 250),
      actorUserID: input.actorUserId,
    })
    bcNative = true
    if (res.returnValue) {
      const parsed = parseAdvanceSettlementContext(res.returnValue)
      if (parsed.surrenderNo) refreshedContext = parsed
    }
  } catch (error) {
    if (!soapMethodMissing(error, 'PortalAdvanceSettlementReturn')) {
      throw error
    }
  }

  const now = new Date().toISOString()
  const store = readReturnOverlays()
  store[surrenderNo] = {
    surrenderNo,
    active: !bcNative,
    comment,
    returnedBy: input.actorName || input.actorUserId,
    returnedAt: now,
  }
  const file = returnOverlayPath()
  await mkdir(path.dirname(file), { recursive: true })
  writeReturnOverlays(store)

  return {
    ok: true,
    surrenderNo,
    bcNative,
    returnedForCorrection: true,
    returnComment: comment,
    returnedBy: input.actorName || input.actorUserId,
    returnedAt: now,
    ...(refreshedContext ? { context: refreshedContext } : {}),
  }
}

function bcV2MissingError(method: string) {
  return Object.assign(
    new Error(`Settlement V2 step (${method}) needs Business Central 1.0.3.728 or newer. Ask the BC administrator to publish it.`),
    { status: 501, code: 'BC_728_REQUIRED' },
  )
}

/** BC 1.0.3.728: Initiator submits draft/returned settlement to OD / Logistics. */
export async function submitSettlementToOd(surrenderNo: string, actorUserID: string) {
  const docNo = surrenderNo.trim().toUpperCase()
  if (!docNo) throw Object.assign(new Error('Settlement document number is required.'), { status: 422 })
  try {
    await callSoapMethod('PortalSettlementSubmitToOd', { surrenderNo: docNo, actorUserID })
  } catch (error) {
    if (soapMethodMissing(error, 'PortalSettlementSubmitToOd')) throw bcV2MissingError('PortalSettlementSubmitToOd')
    throw error
  }
  await clearSettlementReturnOverlay(docNo).catch(() => null)
  return { ok: true, surrenderNo: docNo }
}

/** BC 1.0.3.728: OD / Logistics sends summary & Per Diem back to Initiator for confirmation. */
export async function sendSettlementSummaryFromOd(surrenderNo: string, actorUserID: string) {
  const docNo = surrenderNo.trim().toUpperCase()
  if (!docNo) throw Object.assign(new Error('Settlement document number is required.'), { status: 422 })
  try {
    await callSoapMethod('PortalSettlementOdSendSummary', { surrenderNo: docNo, actorUserID })
  } catch (error) {
    if (soapMethodMissing(error, 'PortalSettlementOdSendSummary')) throw bcV2MissingError('PortalSettlementOdSendSummary')
    throw error
  }
  return { ok: true, surrenderNo: docNo }
}

/** BC 1.0.3.728: Initiator confirms OD's prepared Summary & Per Diem. */
export async function confirmSettlementSummaryByInitiator(surrenderNo: string, actorUserID: string) {
  const docNo = surrenderNo.trim().toUpperCase()
  if (!docNo) throw Object.assign(new Error('Settlement document number is required.'), { status: 422 })
  try {
    await callSoapMethod('PortalSettlementConfirmSummary', { surrenderNo: docNo, actorUserID })
  } catch (error) {
    if (soapMethodMissing(error, 'PortalSettlementConfirmSummary')) throw bcV2MissingError('PortalSettlementConfirmSummary')
    throw error
  }
  return { ok: true, surrenderNo: docNo }
}

/** BC 1.0.3.728: Checker / Director / FD / COO approves the active settlement step. */
export async function approveSettlementV2Step(surrenderNo: string, actorUserID: string) {
  const docNo = surrenderNo.trim().toUpperCase()
  if (!docNo) throw Object.assign(new Error('Settlement document number is required.'), { status: 422 })
  try {
    await callSoapMethod('PortalSettlementApproveStep', { surrenderNo: docNo, actorUserID })
  } catch (error) {
    if (soapMethodMissing(error, 'PortalSettlementApproveStep')) throw bcV2MissingError('PortalSettlementApproveStep')
    throw error
  }
  return { ok: true, surrenderNo: docNo }
}

/** BC 1.0.3.728: Link another advance request / PV into a settlement (for multi-advance reconciliation). */
export async function linkAdvanceToSettlement(surrenderNo: string, advanceNo: string) {
  const docNo = surrenderNo.trim().toUpperCase()
  const advNo = advanceNo.trim().toUpperCase()
  if (!docNo || !advNo) {
    throw Object.assign(new Error('Settlement document number and Advance number are required.'), { status: 422 })
  }
  try {
    await callSoapMethod('PortalSettlementLinkAdvance', { surrenderNo: docNo, advanceNo: advNo })
  } catch (error) {
    if (soapMethodMissing(error, 'PortalSettlementLinkAdvance')) throw bcV2MissingError('PortalSettlementLinkAdvance')
    throw error
  }
  return { ok: true, surrenderNo: docNo, advanceNo: advNo }
}

/** BC 1.0.3.728: OD / Logistics generates Per Diem lines on the settlement. */
export async function generateSettlementPerDiem(input: {
  surrenderNo: string
  fromPlace: string
  toPlace: string
  startDateText: string
  endDateText: string
  dailyRate: number
}) {
  const docNo = input.surrenderNo.trim().toUpperCase()
  const fromPlace = input.fromPlace.trim()
  const toPlace = input.toPlace.trim()
  const startDateText = input.startDateText.trim()
  const endDateText = input.endDateText.trim()
  const dailyRate = Number(input.dailyRate || 0)
  if (!docNo) throw Object.assign(new Error('Settlement document number is required.'), { status: 422 })
  if (!fromPlace || !toPlace) throw Object.assign(new Error('From Place and To Place are required.'), { status: 422 })
  if (!startDateText || !endDateText) throw Object.assign(new Error('Start and End dates are required.'), { status: 422 })
  if (endDateText < startDateText) throw Object.assign(new Error('End date must be on or after Start date.'), { status: 422 })
  if (!(dailyRate > 0)) throw Object.assign(new Error('Daily Per Diem rate must be greater than zero.'), { status: 422 })
  try {
    await callSoapMethod('PortalSettlementGeneratePerDiem', {
      surrenderNo: docNo,
      fromPlace,
      toPlace,
      startDateText,
      endDateText,
      dailyRate,
    })
  } catch (error) {
    if (soapMethodMissing(error, 'PortalSettlementGeneratePerDiem')) {
      throw bcV2MissingError('PortalSettlementGeneratePerDiem')
    }
    throw error
  }
  return { ok: true, surrenderNo: docNo }
}

export async function saveAdvanceSettlementReceipt(input: {
  id?: string
  entryNo?: number
  surrenderNo: string
  receiptNo: string
  receiptDate: string
  vendorName: string
  vendorTin?: string
  receiptType?: unknown
  vatPercent?: number
  transactionType: unknown
  description: string
  grossAmount: number
  taxRemark?: string
  verifiedByFinance?: boolean
  verifiedBy?: string
  recordedBy?: string
}) {
  const calc = calculateReceiptWithholdingTax({
    receiptType: input.receiptType,
    vatPercent: input.vatPercent,
    transactionType: input.transactionType,
    grossAmount: input.grossAmount,
  })
  let bcEntryNo = input.entryNo ?? 0
  try {
    const res = await callSoapMethod('PortalAdvanceSettlementSaveReceipt', {
      surrenderNo: input.surrenderNo.trim(),
      entryNo: bcEntryNo,
      receiptNo: input.receiptNo.trim().slice(0, 50),
      receiptDateText: input.receiptDate.trim(),
      vendorName: input.vendorName.trim().slice(0, 100),
      vendorTin: String(input.vendorTin ?? '').trim().slice(0, 20),
      purchaseCategory: calc.transactionType === 'goods' ? 1 : calc.transactionType === 'services' ? 2 : 3,
      expenseDescription: input.description.trim().slice(0, 250),
      grossAmount: calc.grossAmount,
    })
    const parsedNo = Number(res.returnValue ?? 0)
    if (Number.isFinite(parsedNo) && parsedNo > 0) bcEntryNo = parsedNo
  } catch (error) {
    if (!soapMethodMissing(error, 'PortalAdvanceSettlementSaveReceipt')) {
      throw error
    }
  }

  const receipts = upsertStoredSettlementReceipt({
    ...input,
    entryNo: bcEntryNo || input.entryNo,
  })
  return {
    receipts,
    whtSummary: summarizeReceiptWithholding(receipts),
  }
}

export async function removeAdvanceSettlementReceipt(surrenderNo: string, receiptId: string) {
  const bcEntryMatch = /^bc-(\d+)$/i.exec(receiptId)
  const numericEntry = bcEntryMatch ? Number(bcEntryMatch[1]) : Number(receiptId)
  if (Number.isFinite(numericEntry) && numericEntry > 0) {
    await callSoapMethod('PortalAdvanceSettlementDeleteReceipt', {
      surrenderNo: surrenderNo.trim(),
      entryNo: numericEntry,
    }).catch((error) => {
      if (!soapMethodMissing(error, 'PortalAdvanceSettlementDeleteReceipt')) throw error
    })
  }
  const receipts = deleteStoredSettlementReceipt(surrenderNo, receiptId)
  return {
    receipts,
    whtSummary: summarizeReceiptWithholding(receipts),
  }
}

export async function saveAdvanceSettlementDetails(input: {
  surrenderNo: string
  refundDateText?: string
  refundPaymentReference?: string
  additionalClaimJustification?: string
  declarationConfirmed: boolean
  settlementRemarks?: string
  refundSettlementOption?: 'payNow' | 'payLater'
  pendingRepaymentAmount?: number
}) {
  const isPayLater =
    input.refundSettlementOption === 'payLater' || input.refundPaymentReference === 'PENDING_REPAYMENT'
  const ref = isPayLater && !input.refundPaymentReference ? 'PENDING_REPAYMENT' : (input.refundPaymentReference ?? '')
  const dateText =
    isPayLater && !input.refundDateText ? new Date().toISOString().slice(0, 10) : (input.refundDateText ?? '')

  const result = await callSoapMethod('PortalAdvanceSettlementSave', {
    surrenderNo: input.surrenderNo,
    refundDateText: dateText,
    refundPaymentReference: ref,
    additionalClaimJustification: input.additionalClaimJustification ?? '',
    declarationConfirmed: input.declarationConfirmed,
    settlementRemarks: input.settlementRemarks ?? '',
  })
  const ctx = parseAdvanceSettlementContext(result.returnValue)
  if (isPayLater) {
    ctx.refundSettlementOption = 'payLater'
    ctx.pendingRepaymentAmount = input.pendingRepaymentAmount ?? ctx.refundAmount
  }
  return ctx
}

/**
 * BC 1.0.3.669 / 1.0.3.672: Option 1 Full Settlement with Receipt (one amount with its receipt)
 * or Option 2 Partial Settlement (an amount with receipt plus one without). Supports exact match,
 * under-spending (refund due to organization), and over-spending (claim due to staff).
 */
export async function saveAdvanceSettlementOption(input: {
  surrenderNo: string
  settlementOption: 'option1' | 'option2'
  receiptedAmount: number
  nonReceiptedAmount: number
  receiptNo: string
}) {
  try {
    const result = await callSoapMethod('PortalAdvanceSettlementSaveOption', {
      surrenderNo: input.surrenderNo,
      settlementOption: input.settlementOption === 'option2' ? 1 : 0,
      receiptedAmount: input.receiptedAmount,
      nonReceiptedAmount: input.settlementOption === 'option2' ? input.nonReceiptedAmount : 0,
      receiptNo: input.receiptNo.trim().slice(0, 50),
    })
    return parseAdvanceSettlementContext(result.returnValue)
  } catch (error) {
    const message = String((error as { message?: unknown } | null)?.message ?? error ?? '')
    if (/Method '?PortalAdvanceSettlementSaveOption'? is invalid|PortalAdvanceSettlementSaveOption.*(not found|not published)/i.test(message)) {
      throw Object.assign(
        new Error('Settlement options need Business Central 1.0.3.669 or newer. Ask the BC administrator to publish it.'),
        { status: 503 },
      )
    }
    if (/must equal the advance amount/i.test(message)) {
      throw Object.assign(
        new Error(
          'Business Central server is running version 1.0.3.671 which restricts total expenses to equal advance. ' +
          'Please upgrade Business Central to version 1.0.3.672 to enable refunds and additional claims.',
        ),
        { status: 422 },
      )
    }
    throw error
  }
}

export async function addAdvanceSettlementExpense(input: {
  surrenderNo: string
  expenseCategory: string
  expenseDescription: string
  expenseAmount: number
}) {
  const result = await callSoapMethod('PortalAdvanceSettlementAddExpense', {
    surrenderNo: input.surrenderNo,
    expenseCategory: input.expenseCategory,
    expenseDescription: input.expenseDescription,
    expenseAmount: input.expenseAmount,
  })
  return Number(result.returnValue ?? 0)
}

/**
 * BC 1.0.3.663: create (entryNo 0) or change one expense entry — purpose, category, amount and receipt / reference
 * no. Returns the entry no.
 */
export async function saveAdvanceSettlementExpense(input: {
  surrenderNo: string
  entryNo: number
  expenseCategory: string
  expenseDescription: string
  expenseAmount: number
  referenceNo: string
}) {
  const result = await callSoapMethod('PortalAdvanceSettlementSaveExpense', {
    surrenderNo: input.surrenderNo,
    entryNo: input.entryNo,
    expenseCategory: input.expenseCategory,
    expenseDescription: input.expenseDescription,
    expenseAmount: input.expenseAmount,
    referenceNo: input.referenceNo,
  })
  return Number(result.returnValue ?? 0)
}

/** BC 1.0.3.663: remove an expense entry the employee added. */
export async function deleteAdvanceSettlementExpense(surrenderNo: string, entryNo: number) {
  await callSoapMethod('PortalAdvanceSettlementDeleteExpense', { surrenderNo, entryNo })
}

/** BC 1.0.3.653: the requester confirms receipt of the paid advance; settlement is allowed only after it. */
export async function confirmAdvanceReceipt(employeeNo: string, advanceNo: string, remarks: string) {
  const key = advanceNo.trim().toUpperCase()
  let raw: Record<string, unknown> = {}
  try {
    const result = await callSoapMethod('PortalAdvanceConfirmReceipt', {
      employeeNo,
      docNo: key,
      remarks: remarks.trim().slice(0, 250),
    })
    raw = parseSoapJson(result.returnValue)
  } catch (error) {
    const message = String((error as { message?: unknown } | null)?.message ?? error ?? '')
    if (
      /Method '?PortalAdvanceConfirmReceipt'? is invalid|PortalAdvanceConfirmReceipt.*(not found|not published)/i.test(
        message,
      )
    ) {
      // If BC method is not published, still record locally so employee is not blocked
    } else {
      throw error
    }
  }

  // Persist confirmation locally so it is immediately known across all portal queries
  const localRec = await recordAdvanceReceiptConfirmation(employeeNo, key, remarks)

  return {
    advanceNo: str(raw.advanceNo) || key,
    receiptConfirmed: true,
    receiptConfirmedOn: str(raw.receiptConfirmedOn) || localRec.confirmedAt,
    receivedAmount: num(raw.receivedAmount),
  }
}
