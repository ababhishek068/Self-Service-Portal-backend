import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export type PurchaseTransactionType = 'goods' | 'services' | 'exempt'
export type SettlementReceiptType = 'Receipt with TIN No' | 'Non-Receipt' | 'Per Diem'

export const GOODS_WHT_THRESHOLD_ETB = 20_000
export const SERVICES_WHT_THRESHOLD_ETB = 10_000
export const STANDARD_WHT_RATE_PERCENT = 3

function round2(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100
}

export interface WithholdingTaxCalculation {
  receiptType: SettlementReceiptType
  transactionType: PurchaseTransactionType
  grossAmount: number
  beforeVatAmount: number
  vatPercent: number
  vatAmount: number
  includingTotal: number
  thresholdAmount: number
  whtEligible: boolean
  whtRate: number
  whtAmount: number
  netAmount: number
  ruleSummary: string
}

export interface SettlementReceiptEntry {
  id: string
  entryNo?: number
  surrenderNo: string
  receiptNo: string
  receiptDate: string
  vendorName: string
  vendorTin: string
  receiptType?: SettlementReceiptType
  transactionType: PurchaseTransactionType
  description: string
  grossAmount: number
  beforeVatAmount?: number
  vatPercent?: number
  vatAmount?: number
  includingTotal?: number
  thresholdAmount: number
  whtEligible: boolean
  whtRate: number
  whtAmount: number
  netAmount: number
  taxRemark?: string
  verifiedByFinance: boolean
  verifiedBy?: string
  verifiedAt?: string
  recordedBy?: string
  updatedAt: string
}

export function normalizePurchaseTransactionType(value: unknown): PurchaseTransactionType {
  const text = String(value ?? '').trim().toLowerCase()
  if (text === 'goods' || text === 'purchase of goods' || text === '1') return 'goods'
  if (text === 'services' || text === 'service' || text === 'purchase of services' || text === '2') {
    return 'services'
  }
  return 'exempt'
}

export function normalizeSettlementReceiptType(value: unknown): SettlementReceiptType {
  const text = String(value ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ')
  if (!text) return 'Receipt with TIN No'
  if (text.includes('per diem') || text.includes('perdiem') || text === '2') return 'Per Diem'
  if (text.includes('non') || text.includes('without') || text === '1') return 'Non-Receipt'
  return 'Receipt with TIN No'
}

export function whtThresholdForType(transactionType: PurchaseTransactionType): number {
  if (transactionType === 'goods') return GOODS_WHT_THRESHOLD_ETB
  if (transactionType === 'services') return SERVICES_WHT_THRESHOLD_ETB
  return 0
}

/**
 * Confirmed Tax Formula (BC 1.0.3.728 — matches summery and perdime.xlsx):
 * - Receipt with TIN No:
 *     Before VAT = Actual Spent / (1 + VAT%)
 *     VAT Amount = Actual Spent - Before VAT
 *     Including Total = Before VAT + VAT Amount
 *     3% WHT on Before VAT (Goods > ETB 20,000 or Services > ETB 10,000)
 *     Net Amount = Including Total - WHT Amount
 * - Non-Receipt / Per Diem:
 *     No VAT, no WHT (Net Amount = Actual Spent).
 */
export function calculateReceiptWithholdingTax(input: {
  receiptType?: unknown
  vatPercent?: number
  transactionType: unknown
  grossAmount: number
}): WithholdingTaxCalculation {
  const receiptType = normalizeSettlementReceiptType(input.receiptType)
  const transactionType = normalizePurchaseTransactionType(input.transactionType)
  const grossAmount = Math.max(0, round2(Number(input.grossAmount) || 0))

  if (receiptType === 'Non-Receipt' || receiptType === 'Per Diem') {
    return {
      receiptType,
      transactionType: 'exempt',
      grossAmount,
      beforeVatAmount: grossAmount,
      vatPercent: 0,
      vatAmount: 0,
      includingTotal: grossAmount,
      thresholdAmount: 0,
      whtEligible: false,
      whtRate: 0,
      whtAmount: 0,
      netAmount: grossAmount,
      ruleSummary: `${receiptType}: No VAT, no WHT (Net = Actual Spent).`,
    }
  }

  const vatPercent = Math.max(0, round2(Number(input.vatPercent ?? 0) || 0))
  const beforeVatAmount = vatPercent > 0 ? round2(grossAmount / (1 + vatPercent / 100)) : grossAmount
  const vatAmount = vatPercent > 0 ? round2(grossAmount - beforeVatAmount) : 0
  const includingTotal = round2(beforeVatAmount + vatAmount)

  const thresholdAmount = whtThresholdForType(transactionType)
  const whtEligible =
    transactionType !== 'exempt' && thresholdAmount > 0 && beforeVatAmount > thresholdAmount
  const whtRate = whtEligible ? STANDARD_WHT_RATE_PERCENT : 0
  const whtAmount = whtEligible ? round2(beforeVatAmount * (whtRate / 100)) : 0
  const netAmount = Math.max(0, round2(includingTotal - whtAmount))

  let ruleSummary = 'No withholding tax (Exempt / Non-WHT).'
  if (transactionType === 'goods') {
    ruleSummary = whtEligible
      ? `Goods: Before VAT > ETB ${GOODS_WHT_THRESHOLD_ETB.toLocaleString('en-US')} → 3% WHT on Before VAT`
      : `Goods: Before VAT ≤ ETB ${GOODS_WHT_THRESHOLD_ETB.toLocaleString('en-US')} → below WHT threshold`
  } else if (transactionType === 'services') {
    ruleSummary = whtEligible
      ? `Services: Before VAT > ETB ${SERVICES_WHT_THRESHOLD_ETB.toLocaleString('en-US')} → 3% WHT on Before VAT`
      : `Services: Before VAT ≤ ETB ${SERVICES_WHT_THRESHOLD_ETB.toLocaleString('en-US')} → below WHT threshold`
  }

  return {
    receiptType,
    transactionType,
    grossAmount,
    beforeVatAmount,
    vatPercent,
    vatAmount,
    includingTotal,
    thresholdAmount,
    whtEligible,
    whtRate,
    whtAmount,
    netAmount,
    ruleSummary,
  }
}

export function summarizeReceiptWithholding(receipts: SettlementReceiptEntry[]) {
  let totalGross = 0
  let totalBeforeVat = 0
  let totalVat = 0
  let totalIncludingVat = 0
  let totalWhtEligibleBase = 0
  let totalWht = 0
  let totalNet = 0
  let eligibleCount = 0

  for (const r of receipts) {
    const gross = Number(r.grossAmount || 0)
    const beforeVat = Number(r.beforeVatAmount ?? gross)
    const vat = Number(r.vatAmount ?? 0)
    const incl = Number(r.includingTotal ?? gross)
    totalGross += gross
    totalBeforeVat += beforeVat
    totalVat += vat
    totalIncludingVat += incl
    if (r.whtEligible) {
      eligibleCount += 1
      totalWhtEligibleBase += beforeVat
    }
    totalWht += Number(r.whtAmount || 0)
    totalNet += Number(r.netAmount || 0)
  }

  return {
    receiptCount: receipts.length,
    eligibleCount,
    totalGross: round2(totalGross),
    totalBeforeVat: round2(totalBeforeVat),
    totalVat: round2(totalVat),
    totalIncludingVat: round2(totalIncludingVat),
    totalWhtEligibleBase: round2(totalWhtEligibleBase),
    totalWht: round2(totalWht),
    totalNet: round2(totalNet),
  }
}

function storeFilePath() {
  const base =
    process.env.PORTAL_DATA_DIR ||
    process.env.PORTAL_DATA ||
    (process.platform === 'win32'
      ? join(process.env.ProgramData || 'C:\\ProgramData', 'ABH-Portal')
      : resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data'))
  return join(base, 'advance-settlement-receipts.json')
}

function readStore(): Record<string, SettlementReceiptEntry[]> {
  try {
    const file = storeFilePath()
    if (!existsSync(file)) return {}
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SettlementReceiptEntry[]>) : {}
  } catch {
    return {}
  }
}

function writeStore(store: Record<string, SettlementReceiptEntry[]>) {
  const file = storeFilePath()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8')
  renameSync(tmp, file)
}

export function listStoredSettlementReceipts(surrenderNo: string): SettlementReceiptEntry[] {
  const key = surrenderNo.trim().toUpperCase()
  if (!key) return []
  const list = readStore()[key]
  return Array.isArray(list) ? list : []
}

export function upsertStoredSettlementReceipt(input: {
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
}): SettlementReceiptEntry[] {
  const key = input.surrenderNo.trim().toUpperCase()
  if (!key) throw Object.assign(new Error('Settlement document number is required.'), { status: 422 })
  const receiptNo = String(input.receiptNo ?? '').trim()
  if (!receiptNo) throw Object.assign(new Error('Receipt / Invoice number is required.'), { status: 422 })
  const grossAmount = Number(input.grossAmount || 0)
  if (!(grossAmount > 0)) throw Object.assign(new Error('Receipt gross amount must be greater than zero.'), { status: 422 })

  const calc = calculateReceiptWithholdingTax({
    receiptType: input.receiptType,
    vatPercent: input.vatPercent,
    transactionType: input.transactionType,
    grossAmount,
  })
  const store = readStore()
  const existingList = Array.isArray(store[key]) ? [...store[key]!] : []
  const now = new Date().toISOString()
  const id =
    String(input.id ?? '').trim() ||
    (input.entryNo && input.entryNo > 0 ? `bc-${input.entryNo}` : `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`)
  const prevIdx = existingList.findIndex(
    (row) => row.id === id || (input.entryNo && row.entryNo === input.entryNo),
  )
  const verifiedByFinance = Boolean(input.verifiedByFinance)
  const next: SettlementReceiptEntry = {
    id,
    ...(input.entryNo ? { entryNo: input.entryNo } : {}),
    surrenderNo: key,
    receiptNo,
    receiptDate: String(input.receiptDate ?? '').trim() || now.slice(0, 10),
    vendorName: String(input.vendorName ?? '').trim() || 'Supplier / Payee',
    vendorTin: String(input.vendorTin ?? '').trim(),
    receiptType: calc.receiptType,
    transactionType: calc.transactionType,
    description: String(input.description ?? '').trim() || receiptNo,
    grossAmount: calc.grossAmount,
    beforeVatAmount: calc.beforeVatAmount,
    vatPercent: calc.vatPercent,
    vatAmount: calc.vatAmount,
    includingTotal: calc.includingTotal,
    thresholdAmount: calc.thresholdAmount,
    whtEligible: calc.whtEligible,
    whtRate: calc.whtRate,
    whtAmount: calc.whtAmount,
    netAmount: calc.netAmount,
    taxRemark: String(input.taxRemark ?? '').trim() || calc.ruleSummary,
    verifiedByFinance,
    ...(verifiedByFinance ? { verifiedBy: input.verifiedBy || existingList[prevIdx]?.verifiedBy || '', verifiedAt: existingList[prevIdx]?.verifiedAt || now } : {}),
    recordedBy: input.recordedBy || existingList[prevIdx]?.recordedBy || '',
    updatedAt: now,
  }
  if (prevIdx >= 0) existingList[prevIdx] = next
  else existingList.push(next)
  store[key] = existingList
  writeStore(store)
  return existingList
}

export function deleteStoredSettlementReceipt(surrenderNo: string, receiptId: string): SettlementReceiptEntry[] {
  const key = surrenderNo.trim().toUpperCase()
  const store = readStore()
  const existingList = Array.isArray(store[key]) ? store[key]! : []
  const filtered = existingList.filter(
    (row) => row.id !== receiptId && String(row.entryNo ?? '') !== receiptId,
  )
  store[key] = filtered
  writeStore(store)
  return filtered
}
