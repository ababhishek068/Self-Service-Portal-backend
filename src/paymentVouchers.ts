import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import {
  calculateReceiptWithholdingTax,
  type PurchaseTransactionType,
} from './withholdingTax.js'

export interface PaymentVoucherLine {
  lineNo: number
  description: string
  receiptNo?: string
  receiptDate?: string
  vendorName?: string
  vendorTin?: string
  transactionType?: PurchaseTransactionType | 'custom'
  glAccountNo: string
  glAccountName: string
  divisionCode: string
  departmentCode: string
  grossAmount: number
  vatRate: number // 15 or 0
  vatAmount: number
  whtRate: number // 3 (Goods > 20k / Services > 10k), 2, 30, or 0
  whtAmount: number
  whtEligible?: boolean
  whtRuleSummary?: string
  netAmount: number
}

export type PaymentVoucherStatus =
  | 'Pending COO Acknowledgment'
  | 'Acknowledged for PV Prep'
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Release Authorized'
  | 'Paid'
  | 'Rejected'
export type PaymentMode = 'Bank Transfer' | 'Cheque' | 'Cash'
export type PayeeType = 'Vendor' | 'Employee' | 'Other'

export interface PaymentVoucherSignature {
  name: string
  title: string
  date: string
  signature?: string
  comments?: string
}

export interface PaymentVoucherAttachment {
  id: string
  fileName: string
  fileType: string
  size: number
  description?: string
  uploadedAt: string
  uploadedBy?: string
  contentBase64?: string
}

export interface PaymentVoucherWorkflowEvent {
  actionAt: string
  stage: string
  action: string
  actorName: string
  actorTitle?: string
  comments?: string
}

export const EXEC_RELEASE_LIMIT_ETB = 5_000_000

export function requiredExecReleaseRole(amount: number, limit = EXEC_RELEASE_LIMIT_ETB): 'COO' | 'CEO' {
  return Number(amount || 0) > limit ? 'CEO' : 'COO'
}

export interface PaymentVoucher {
  id: string
  pvNo: string
  paymentReferenceNo: string
  workflowType?: 'coo_4step' | 'standard'
  sourceRequestType?: string
  sourceDocumentNo?: string
  date: string
  payeeType: PayeeType
  payeeNo: string
  payeeName: string
  payeeTin: string
  paymentMode: PaymentMode
  bankAccountNo: string
  bankAccountName: string
  chequeOrRefNo: string
  description: string
  projectNo?: string
  projectName?: string
  status: PaymentVoucherStatus
  lines: PaymentVoucherLine[]
  totalGross: number
  totalVat: number
  totalWht: number
  totalNet: number
  amountInWords: string
  execReleaseLimitEtb?: number
  requiredReleaseRole?: 'COO' | 'CEO'
  cooInitialAcknowledgment?: PaymentVoucherSignature
  ceoInitialAcknowledgment?: PaymentVoucherSignature
  preparedBy: PaymentVoucherSignature
  checkedBy?: PaymentVoucherSignature
  approvedBy?: PaymentVoucherSignature
  cooFinalApproval?: PaymentVoucherSignature
  ceoFinalApproval?: PaymentVoucherSignature
  cooReleaseAuthorization?: PaymentVoucherSignature & {
    paymentMode?: PaymentMode
    releaseReference?: string
  }
  ceoReleaseAuthorization?: PaymentVoucherSignature & {
    paymentMode?: PaymentMode
    releaseReference?: string
  }
  receivedBy?: {
    name: string
    date: string
    idNumber?: string
  }
  rejectionReason?: string
  attachments?: PaymentVoucherAttachment[]
  workflowHistory?: PaymentVoucherWorkflowEvent[]
  createdAt: string
  updatedAt: string
}

const STORAGE_FILE = path.resolve(process.cwd(), 'data', 'payment-vouchers.json')

function ensureStorageDir() {
  const dir = path.dirname(STORAGE_FILE)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

export function numberToWords(num: number): string {
  if (num === 0) return 'Zero Ethiopian Birr Only'
  
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ]
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

  function convertHundreds(n: number): string {
    let str = ''
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred '
      n %= 100
    }
    if (n >= 20) {
      const ten = tens[Math.floor(n / 10)]
      const one = n % 10 > 0 ? ones[n % 10] : ''
      str += one ? `${ten}-${one} ` : `${ten} `
      return str.trim()
    }
    if (n > 0) {
      str += ones[n] + ' '
    }
    return str.trim()
  }

  const intPart = Math.floor(Math.abs(num))
  const cents = Math.round((Math.abs(num) - intPart) * 100)

  if (intPart === 0 && cents > 0) {
    return `${cents}/100 Cents Ethiopian Birr Only`
  }

  let words = ''
  const billions = Math.floor(intPart / 1_000_000_000)
  const millions = Math.floor((intPart % 1_000_000_000) / 1_000_000)
  const thousands = Math.floor((intPart % 1_000_000) / 1000)
  const remainder = intPart % 1000

  if (billions > 0) words += convertHundreds(billions) + ' Billion '
  if (millions > 0) words += convertHundreds(millions) + ' Million '
  if (thousands > 0) words += convertHundreds(thousands) + ' Thousand '
  if (remainder > 0) words += convertHundreds(remainder) + ' '

  words = words.trim() + ' Ethiopian Birr'
  if (cents > 0) {
    words += ` and ${cents}/100 Cents`
  }
  return words + ' Only'
}

export function calculateVoucherTotals(lines: Array<Partial<PaymentVoucherLine>>): {
  lines: PaymentVoucherLine[]
  totalGross: number
  totalVat: number
  totalWht: number
  totalNet: number
  amountInWords: string
} {
  let totalGross = 0
  let totalVat = 0
  let totalWht = 0
  let totalNet = 0

  const calculatedLines: PaymentVoucherLine[] = (lines || []).map((line, idx) => {
    const gross = Math.max(0, Number(line.grossAmount || 0))
    const vatRate = Number(line.vatRate ?? 15)
    const txType = line.transactionType

    let whtRate = Number(line.whtRate ?? 2)
    let whtAmount = whtRate > 0 ? Math.round(gross * (whtRate / 100) * 100) / 100 : 0
    let whtEligible: boolean | undefined
    let whtRuleSummary: string | undefined

    if (txType === 'goods' || txType === 'services' || txType === 'exempt') {
      const calc = calculateReceiptWithholdingTax({ transactionType: txType, grossAmount: gross })
      whtRate = calc.whtRate
      whtAmount = calc.whtAmount
      whtEligible = calc.whtEligible
      whtRuleSummary = calc.ruleSummary
    } else if (whtRate > 0) {
      whtEligible = true
    }

    const vatAmount = vatRate > 0 ? Math.round(gross * (vatRate / 100) * 100) / 100 : 0
    const netAmount = Math.max(0, Math.round((gross + vatAmount - whtAmount) * 100) / 100)

    totalGross += gross
    totalVat += vatAmount
    totalWht += whtAmount
    totalNet += netAmount

    return {
      lineNo: line.lineNo || idx + 1,
      description: String(line.description || '').trim(),
      ...(line.receiptNo ? { receiptNo: String(line.receiptNo).trim() } : {}),
      ...(line.receiptDate ? { receiptDate: String(line.receiptDate).trim() } : {}),
      ...(line.vendorName ? { vendorName: String(line.vendorName).trim() } : {}),
      ...(line.vendorTin ? { vendorTin: String(line.vendorTin).trim() } : {}),
      ...(txType ? { transactionType: txType } : {}),
      glAccountNo: String(line.glAccountNo || '').trim(),
      glAccountName: String(line.glAccountName || '').trim(),
      divisionCode: String(line.divisionCode || 'ADM').trim(),
      departmentCode: String(line.departmentCode || '').trim(),
      grossAmount: gross,
      vatRate,
      vatAmount,
      whtRate,
      whtAmount,
      ...(whtEligible !== undefined ? { whtEligible } : {}),
      ...(whtRuleSummary ? { whtRuleSummary } : {}),
      netAmount,
    }
  })

  totalGross = Math.round(totalGross * 100) / 100
  totalVat = Math.round(totalVat * 100) / 100
  totalWht = Math.round(totalWht * 100) / 100
  totalNet = Math.round(totalNet * 100) / 100

  return {
    lines: calculatedLines,
    totalGross,
    totalVat,
    totalWht,
    totalNet,
    amountInWords: numberToWords(totalNet),
  }
}

const DEFAULT_VOUCHERS: PaymentVoucher[] = [
  {
    id: 'PV-2026-0001',
    pvNo: 'PV-2026-0001',
    paymentReferenceNo: 'PAY-REF-2026-0001',
    workflowType: 'standard',
    date: '2026-11-20',
    payeeType: 'Vendor',
    payeeNo: 'VEND-00142',
    payeeName: 'Ethio Telecom Enterprise',
    payeeTin: '0001248596',
    paymentMode: 'Bank Transfer',
    bankAccountNo: 'CBE-100014528',
    bankAccountName: 'Commercial Bank of Ethiopia - Main Branch',
    chequeOrRefNo: 'CBE/FT/2026/99412',
    description: 'Payment for dedicated enterprise broadband and cloud lease services for Nov 2026',
    projectNo: 'PROJ-ADM',
    projectName: 'General Administration',
    status: 'Approved',
    lines: [
      {
        lineNo: 1,
        description: 'Monthly high-speed internet connectivity - Head Office',
        glAccountNo: '54100',
        glAccountName: 'Telephone, Internet & Telecommunications',
        divisionCode: 'ADM',
        departmentCode: 'ICT',
        grossAmount: 48500,
        vatRate: 15,
        vatAmount: 7275,
        whtRate: 2,
        whtAmount: 970,
        netAmount: 54805,
      },
    ],
    totalGross: 48500,
    totalVat: 7275,
    totalWht: 970,
    totalNet: 54805,
    amountInWords: 'Fifty-Four Thousand Eight Hundred Five Ethiopian Birr Only',
    preparedBy: {
      name: 'Leah Worku',
      title: 'Finance & Accounts Officer',
      date: '2026-11-20T09:15:00Z',
    },
    checkedBy: {
      name: 'Yohannes Haile',
      title: 'Senior Finance Specialist',
      date: '2026-11-20T11:30:00Z',
      comments: 'Budget code 54100 verified against November allocation. Approved for FAD sign-off.',
    },
    approvedBy: {
      name: 'Tesfaye Abebe',
      title: 'Finance & Administration Director',
      date: '2026-11-20T14:45:00Z',
      comments: 'Approved for electronic fund transfer via CBE.',
    },
    receivedBy: {
      name: 'Ethio Telecom Finance Clearing',
      date: '2026-11-21',
      idNumber: 'FT-ACK-8812',
    },
    createdAt: '2026-11-20T09:15:00Z',
    updatedAt: '2026-11-20T14:45:00Z',
  },
  {
    id: 'PV-2026-0002',
    pvNo: 'PV-2026-0002',
    paymentReferenceNo: 'PAY-REF-2026-0002',
    workflowType: 'coo_4step',
    date: '2026-11-21',
    payeeType: 'Vendor',
    payeeNo: 'VEND-00089',
    payeeName: 'Awash Stationery & General Printing PLC',
    payeeTin: '0028914432',
    paymentMode: 'Cheque',
    bankAccountNo: 'AWASH-902148',
    bankAccountName: 'Awash Bank - Bole Branch',
    chequeOrRefNo: 'CHQ-0045812',
    description: 'Procurement of project training manuals and field survey stationery materials',
    projectNo: 'PROJ-SAFARICOM',
    projectName: 'Safaricom Ethiopia Project',
    status: 'Under Review',
    lines: [
      {
        lineNo: 1,
        description: 'Printing of 500 copies of field enumeration guides',
        glAccountNo: '53200',
        glAccountName: 'Printing & Stationery Supplies',
        divisionCode: 'OPS',
        departmentCode: 'SURVEY',
        grossAmount: 32000,
        vatRate: 15,
        vatAmount: 4800,
        whtRate: 2,
        whtAmount: 640,
        netAmount: 36160,
      },
    ],
    totalGross: 32000,
    totalVat: 4800,
    totalWht: 640,
    totalNet: 36160,
    amountInWords: 'Thirty-Six Thousand One Hundred Sixty Ethiopian Birr Only',
    preparedBy: {
      name: 'Leah Worku',
      title: 'Finance & Accounts Officer',
      date: '2026-11-21T10:00:00Z',
    },
    checkedBy: {
      name: 'Yohannes Haile',
      title: 'Senior Finance Specialist',
      date: '2026-11-21T13:20:00Z',
      comments: 'Invoices matched with GRN. Transmitted to Tesfaye Abebe for final authorization.',
    },
    createdAt: '2026-11-21T10:00:00Z',
    updatedAt: '2026-11-21T13:20:00Z',
  },
]

export function loadPaymentVouchers(): PaymentVoucher[] {
  ensureStorageDir()
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const data = fs.readFileSync(STORAGE_FILE, 'utf-8')
      const parsed = JSON.parse(data)
      if (Array.isArray(parsed)) {
        return (parsed as PaymentVoucher[]).map((v) => ({
          ...v,
          execReleaseLimitEtb: v.execReleaseLimitEtb ?? EXEC_RELEASE_LIMIT_ETB,
          requiredReleaseRole: v.requiredReleaseRole ?? requiredExecReleaseRole(v.totalNet || v.totalGross),
        }))
      }
    }
  } catch (err) {
    console.warn('[PaymentVouchers] Error loading vouchers from file, using memory fallback:', err)
  }
  // Initialize with defaults
  savePaymentVouchers(DEFAULT_VOUCHERS)
  return DEFAULT_VOUCHERS.map((v) => ({
    ...v,
    execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    requiredReleaseRole: requiredExecReleaseRole(v.totalNet || v.totalGross),
  }))
}

/**
 * Fetch Payment Vouchers from Business Central OData (Paymentsheader / QyPaymentsHeader)
 * with graceful fallback to local persistent store.
 */
export async function fetchPaymentVouchersWithBc(): Promise<PaymentVoucher[]> {
  const localVouchers = loadPaymentVouchers()
  try {
    const { fetchOData } = await import('./bcClient.js')
    const bcRows = (await fetchOData('Paymentsheader', {
      $top: 100,
    }).catch(async () => {
      return (await fetchOData('QyPaymentsHeader', { $top: 100 }).catch(() => []))
    })) as Array<Record<string, unknown>> | null

    if (Array.isArray(bcRows) && bcRows.length > 0) {
      const bcVouchers: PaymentVoucher[] = bcRows.map((row) => {
        const no = String(row.No || row.No_ || '').trim()
        const gross = Number(row.TotalPaymentAmount || 0)
        const vat = Number(row.TotalVATAmount || 0)
        const wht = Number(row.TotalWitholdingTaxAmount || 0)
        const net = Number(row.TotalNetAmount || (gross + vat - wht))
        const statusRaw = String(row.Status || 'Draft')
        const statusMap: Record<string, PaymentVoucherStatus> = {
          Pending: 'Draft',
          'Pending Approval': 'Submitted',
          Approved: 'Approved',
          Posted: 'Paid',
          Cancelled: 'Rejected',
        }
        const cooAck = Boolean(row.COOInitialAcknowledged || row.COO_Initial_Acknowledged || row.ABHCOOInitialAcked)
        const ceoAck = Boolean(row.CEOInitialAcknowledged || row.CEO_Initial_Acknowledged || row.ABHCEOInitialAcked)
        const cooFinal = Boolean(row.COOFinalApproved || row.COO_Final_Approved || row.ABHCOOFinalApproved)
        const ceoFinal = Boolean(row.CEOFinalApproved || row.CEO_Final_Approved || row.ABHCEOFinalApproved)
        const cooRelease = Boolean(
          row.COOReleaseAuthorized ||
            row.COO_Release_Authorized ||
            row.ABHCOOReleaseAuthorized ||
            row.PaymentReleaseAuthorized,
        )
        const ceoRelease = Boolean(
          row.CEOReleaseAuthorized || row.CEO_Release_Authorized || row.ABHCEOReleaseAuthorized,
        )
        const effectiveNet = net > 0 ? net : gross
        const mappedStatus =
          cooRelease || ceoRelease
            ? 'Release Authorized'
            : statusMap[statusRaw] || (statusRaw as PaymentVoucherStatus)
        return {
          id: no,
          pvNo: no,
          paymentReferenceNo: String(row.ReferenceNo || row.ChequeNo || no).trim(),
          workflowType: cooAck || ceoAck ? 'coo_4step' : 'standard',
          date: String(row.Date || row.PaymentReleaseDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
          payeeType: 'Vendor',
          payeeNo: String(row.PFNo || ''),
          payeeName: String(row.Payee || row.OnBehalfOf || 'Beneficiary'),
          payeeTin: '',
          paymentMode: row.PayMode === 1 ? 'Cheque' : row.PayMode === 0 ? 'Cash' : 'Bank Transfer',
          bankAccountNo: String(row.PayingBankAccount || ''),
          bankAccountName: String(row.BankName || ''),
          chequeOrRefNo: String(row.ChequeNo || row.ReferenceNo || ''),
          description: String(row.PaymentNarration || ''),
          status: mappedStatus,
          lines: [],
          totalGross: gross,
          totalVat: vat,
          totalWht: wht,
          totalNet: net,
          amountInWords: numberToWords(net),
          execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
          requiredReleaseRole: requiredExecReleaseRole(effectiveNet),
          ...(cooAck
            ? {
                cooInitialAcknowledgment: {
                  name: String(row.COOInitialAckBy || row.COOUserID || 'COO'),
                  title: 'Chief Operating Officer',
                  date: String(row.COOInitialAckAt || row.Date || new Date().toISOString()),
                },
              }
            : {}),
          ...(ceoAck
            ? {
                ceoInitialAcknowledgment: {
                  name: String(row.CEOInitialAckBy || row.CEOUserID || 'CEO'),
                  title: 'Chief Executive Officer',
                  date: String(row.CEOInitialAckAt || row.Date || new Date().toISOString()),
                },
              }
            : {}),
          ...(cooFinal
            ? {
                cooFinalApproval: {
                  name: String(row.COOFinalApprovedBy || 'COO'),
                  title: 'Chief Operating Officer',
                  date: String(row.COOFinalApprovedAt || row.Date || new Date().toISOString()),
                },
              }
            : {}),
          ...(ceoFinal
            ? {
                ceoFinalApproval: {
                  name: String(row.CEOFinalApprovedBy || 'CEO'),
                  title: 'Chief Executive Officer',
                  date: String(row.CEOFinalApprovedAt || row.Date || new Date().toISOString()),
                },
              }
            : {}),
          ...(cooRelease
            ? {
                cooReleaseAuthorization: {
                  name: String(row.COOReleaseAuthorizedBy || 'COO'),
                  title: 'Chief Operating Officer',
                  date: String(row.PaymentReleaseDate || row.COOReleaseAuthorizedAt || new Date().toISOString()),
                },
              }
            : {}),
          ...(ceoRelease
            ? {
                ceoReleaseAuthorization: {
                  name: String(row.CEOReleaseAuthorizedBy || 'CEO'),
                  title: 'Chief Executive Officer',
                  date: String(row.PaymentReleaseDate || row.CEOReleaseAuthorizedAt || new Date().toISOString()),
                },
              }
            : {}),
          preparedBy: {
            name: String(row.Cashier || 'Finance Officer'),
            title: 'Finance Officer',
            date: String(row.Date || new Date().toISOString()),
          },
          createdAt: String(row.SystemCreatedAt || new Date().toISOString()),
          updatedAt: String(row.SystemModifiedAt || new Date().toISOString()),
        }
      })

      const merged = [...bcVouchers]
      for (const loc of localVouchers) {
        if (!merged.some((b) => b.pvNo === loc.pvNo)) {
          merged.push(loc)
        }
      }
      return merged
    }
  } catch {
    // Graceful fallback to local cache
  }
  return localVouchers
}

export function savePaymentVouchers(vouchers: PaymentVoucher[]): void {
  ensureStorageDir()
  try {
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(vouchers, null, 2), 'utf-8')
  } catch (err) {
    console.error('[PaymentVouchers] Error saving vouchers to file:', err)
  }
}

export function generateNextPvNo(existingVouchers?: PaymentVoucher[]): string {
  const vouchers = existingVouchers ?? loadPaymentVouchers()
  const year = new Date().getFullYear()
  let maxSeq = 0
  for (const v of vouchers) {
    const match = v.pvNo?.match(/PV-(\d{4})-(\d+)/)
    if (match && Number(match[1]) === year) {
      const seq = Number(match[2])
      if (seq > maxSeq) maxSeq = seq
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(4, '0')
  return `PV-${year}-${nextSeq}`
}

/**
 * Automatic sequential Payment Reference Number generator (`PAY-REF-YYYY-NNNN`).
 * Ensures every payment voucher gets a unique, monotonic system-assigned reference.
 */
export function generateNextPaymentRefNo(existingVouchers?: PaymentVoucher[]): string {
  const vouchers = existingVouchers ?? loadPaymentVouchers()
  const year = new Date().getFullYear()
  const used = new Set<string>()
  let maxSeq = 0
  for (const v of vouchers) {
    for (const candidate of [v.paymentReferenceNo, v.chequeOrRefNo]) {
      const normalized = String(candidate ?? '').trim().toUpperCase()
      if (!normalized) continue
      used.add(normalized)
      const match = normalized.match(/^PAY-REF-(\d{4})-(\d+)$/)
      if (match && Number(match[1]) === year) {
        const seq = Number(match[2])
        if (seq > maxSeq) maxSeq = seq
      }
    }
  }
  let nextNum = maxSeq + 1
  let candidateRef = `PAY-REF-${year}-${String(nextNum).padStart(4, '0')}`
  while (used.has(candidateRef)) {
    nextNum += 1
    candidateRef = `PAY-REF-${year}-${String(nextNum).padStart(4, '0')}`
  }
  return candidateRef
}

function appendWorkflowEvent(
  voucher: PaymentVoucher,
  event: PaymentVoucherWorkflowEvent,
): PaymentVoucherWorkflowEvent[] {
  return [...(voucher.workflowHistory ?? []), event]
}

export function findPaymentVoucherById(id: string): PaymentVoucher | undefined {
  const vouchers = loadPaymentVouchers()
  const found = vouchers.find((v) => v.id === id || v.pvNo === id)
  if (!found) return undefined
  if (!found.paymentReferenceNo) {
    found.paymentReferenceNo = generateNextPaymentRefNo(vouchers)
  }
  return found
}

export function createOrUpdatePaymentVoucher(
  payload: Omit<Partial<PaymentVoucher>, 'lines'> & { lines?: Array<Partial<PaymentVoucherLine>> },
  actor: { name: string; title: string; employeeNo?: string },
): PaymentVoucher {
  const vouchers = loadPaymentVouchers()
  const now = new Date().toISOString()
  const today = now.slice(0, 10)

  const isExisting = Boolean(payload.id && vouchers.some((v) => v.id === payload.id))
  const id = isExisting ? payload.id! : generateNextPvNo(vouchers)
  const pvNo = payload.pvNo || id

  const calculated = calculateVoucherTotals(payload.lines || [])
  const existing = isExisting ? vouchers.find((v) => v.id === id) : undefined

  // System ALWAYS assigns/preserves the sequential Payment Reference No automatically.
  const paymentReferenceNo =
    existing?.paymentReferenceNo || generateNextPaymentRefNo(vouchers)

  const nextStatus = (payload.status || existing?.status || 'Draft') as PaymentVoucherStatus
  const workflowType = payload.workflowType || existing?.workflowType || 'standard'

  const voucher: PaymentVoucher = {
    id,
    pvNo,
    paymentReferenceNo,
    workflowType,
    sourceRequestType: payload.sourceRequestType ?? existing?.sourceRequestType,
    sourceDocumentNo: payload.sourceDocumentNo ?? existing?.sourceDocumentNo,
    date: payload.date || existing?.date || today,
    payeeType: (payload.payeeType || existing?.payeeType || 'Vendor') as PayeeType,
    payeeNo: payload.payeeNo || existing?.payeeNo || '',
    payeeName: payload.payeeName || existing?.payeeName || '',
    payeeTin: payload.payeeTin || existing?.payeeTin || '',
    paymentMode: (payload.paymentMode || existing?.paymentMode || 'Bank Transfer') as PaymentMode,
    bankAccountNo: payload.bankAccountNo || existing?.bankAccountNo || '',
    bankAccountName: payload.bankAccountName || existing?.bankAccountName || '',
    chequeOrRefNo: payload.chequeOrRefNo ?? existing?.chequeOrRefNo ?? '',
    description: payload.description || existing?.description || '',
    projectNo: payload.projectNo || existing?.projectNo,
    projectName: payload.projectName || existing?.projectName,
    status: nextStatus,
    lines: calculated.lines,
    totalGross: calculated.totalGross,
    totalVat: calculated.totalVat,
    totalWht: calculated.totalWht,
    totalNet: calculated.totalNet,
    amountInWords: calculated.amountInWords,
    execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    requiredReleaseRole: requiredExecReleaseRole(calculated.totalNet || calculated.totalGross),
    cooInitialAcknowledgment: existing?.cooInitialAcknowledgment,
    preparedBy: existing?.preparedBy || {
      name: actor.name || 'Liya (Payables)',
      title: actor.title || 'Finance & Accounts Officer',
      date: now,
    },
    checkedBy: payload.checkedBy || existing?.checkedBy,
    approvedBy: payload.approvedBy || existing?.approvedBy,
    cooFinalApproval: existing?.cooFinalApproval,
    cooReleaseAuthorization: existing?.cooReleaseAuthorization,
    receivedBy: payload.receivedBy || existing?.receivedBy,
    rejectionReason: payload.rejectionReason,
    attachments: existing?.attachments ?? payload.attachments ?? [],
    workflowHistory: existing?.workflowHistory ?? [
      {
        actionAt: now,
        stage: nextStatus,
        action: isExisting ? 'Updated' : 'Created',
        actorName: actor.name || 'Finance Staff',
        actorTitle: actor.title,
        comments: `Payment Reference ${paymentReferenceNo} auto-assigned`,
      },
    ],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  }

  const updatedVouchers = isExisting
    ? vouchers.map((v) => (v.id === id ? voucher : v))
    : [voucher, ...vouchers]

  savePaymentVouchers(updatedVouchers)
  return voucher
}

export function submitPaymentVoucher(
  id: string,
  actor: { name: string; title: string },
): PaymentVoucher {
  const vouchers = loadPaymentVouchers()
  const voucher = vouchers.find((v) => v.id === id || v.pvNo === id)
  if (!voucher) {
    throw Object.assign(new Error(`Payment Voucher ${id} not found`), { status: 404 })
  }
  if (voucher.status !== 'Draft' && voucher.status !== 'Rejected') {
    throw Object.assign(new Error(`Payment Voucher is already in status '${voucher.status}'`), { status: 422 })
  }
  if (!voucher.lines || voucher.lines.length === 0) {
    throw Object.assign(new Error('At least one accounting distribution line is required before submission.'), { status: 422 })
  }
  if (!voucher.payeeName) {
    throw Object.assign(new Error('Payee name is required before submission.'), { status: 422 })
  }

  const now = new Date().toISOString()
  voucher.status = 'Submitted'
  voucher.preparedBy = {
    name: actor.name || voucher.preparedBy.name,
    title: actor.title || voucher.preparedBy.title,
    date: now,
  }
  voucher.updatedAt = now

  savePaymentVouchers(vouchers)
  return voucher
}

export function approvePaymentVoucher(
  id: string,
  actor: { name: string; title: string; comments?: string; step?: 'check' | 'approve' },
): PaymentVoucher {
  const vouchers = loadPaymentVouchers()
  const voucher = vouchers.find((v) => v.id === id || v.pvNo === id)
  if (!voucher) {
    throw Object.assign(new Error(`Payment Voucher ${id} not found`), { status: 404 })
  }

  const now = new Date().toISOString()
  const isChecker =
    actor.step === 'check' ||
    /yohannes|johannes|accountant|specialist|checker/i.test(actor.name + ' ' + actor.title)

  if (voucher.status === 'Submitted' && isChecker) {
    voucher.status = 'Under Review'
    voucher.checkedBy = {
      name: actor.name || 'Yohannes Haile',
      title: actor.title || 'Senior Finance Specialist',
      date: now,
      comments: actor.comments || 'Verified budget codes and calculations.',
    }
  } else if (voucher.status === 'Under Review' || voucher.status === 'Submitted') {
    voucher.status = 'Approved'
    voucher.approvedBy = {
      name: actor.name || 'Tesfaye Abebe',
      title: actor.title || 'Finance & Administration Director',
      date: now,
      comments: actor.comments || 'Authorized for disbursement.',
    }
    if (!voucher.checkedBy) {
      voucher.checkedBy = {
        name: 'Yohannes Haile',
        title: 'Senior Finance Specialist',
        date: now,
        comments: 'Verified.',
      }
    }
  } else if (voucher.status === 'Approved') {
    if (voucher.workflowType === 'coo_4step' && !voucher.cooReleaseAuthorization) {
      throw Object.assign(
        new Error('COO Payment Release Authorization is required before payment release (Cheque or Bank Transfer).'),
        { status: 422, code: 'COO_RELEASE_AUTH_REQUIRED' },
      )
    }
    // Mark as Paid
    voucher.status = 'Paid'
    voucher.receivedBy = {
      name: voucher.payeeName,
      date: now.slice(0, 10),
      idNumber: voucher.paymentReferenceNo || voucher.chequeOrRefNo,
    }
  } else if (voucher.status === 'Release Authorized') {
    voucher.status = 'Paid'
    voucher.receivedBy = {
      name: voucher.payeeName,
      date: now.slice(0, 10),
      idNumber: voucher.paymentReferenceNo || voucher.chequeOrRefNo,
    }
  }

  voucher.updatedAt = now
  savePaymentVouchers(vouchers)
  return voucher
}

function mutateVoucher(
  id: string,
  mutator: (voucher: PaymentVoucher, allVouchers: PaymentVoucher[]) => void,
): PaymentVoucher {
  const vouchers = loadPaymentVouchers()
  const voucher = vouchers.find((v) => v.id === id || v.pvNo === id)
  if (!voucher) {
    throw Object.assign(new Error(`Payment Voucher ${id} not found`), { status: 404 })
  }
  if (!voucher.paymentReferenceNo) {
    voucher.paymentReferenceNo = generateNextPaymentRefNo(vouchers)
  }
  mutator(voucher, vouchers)
  voucher.updatedAt = new Date().toISOString()
  savePaymentVouchers(vouchers)
  return voucher
}

/** Step 1: Submit payment request to COO for Initial Review & Acknowledgment before PV preparation. */
export function submitPaymentRequestForCooAck(
  id: string,
  actor: { name: string; title: string; comments?: string },
): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    if (voucher.status !== 'Draft' && voucher.status !== 'Rejected') {
      throw Object.assign(new Error(`Only Draft or Rejected requests can be submitted for COO acknowledgment (current: ${voucher.status}).`), { status: 422 })
    }
    if (!voucher.payeeName.trim()) {
      throw Object.assign(new Error('Payee / Beneficiary name is required before submitting to COO.'), { status: 422 })
    }
    const now = new Date().toISOString()
    voucher.workflowType = 'coo_4step'
    voucher.status = 'Pending COO Acknowledgment'
    voucher.rejectionReason = undefined
    voucher.workflowHistory = appendWorkflowEvent(voucher, {
      actionAt: now,
      stage: 'Step 1: Initial COO Acknowledgment',
      action: 'Submitted for Initial COO Review',
      actorName: actor.name || 'Requester',
      actorTitle: actor.title,
      comments: actor.comments || 'Submitted to COO for review and acknowledgment before PV preparation.',
    })
  })
}

/** Step 1 -> Step 2: COO or CEO provides parallel Initial Acknowledgment before PV prep. */
export function acknowledgePaymentByExec(
  id: string,
  role: 'COO' | 'CEO',
  actor: { name: string; title: string; comments?: string },
): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    const isParallelFollowup =
      voucher.status === 'Acknowledged for PV Prep' ||
      voucher.status === 'Submitted' ||
      voucher.status === 'Under Review' ||
      voucher.status === 'Approved'
    if (voucher.status !== 'Pending COO Acknowledgment' && voucher.status !== 'Draft' && !isParallelFollowup) {
      throw Object.assign(
        new Error(`Payment request ${voucher.pvNo} is not awaiting Initial ${role} Acknowledgment (status: ${voucher.status}).`),
        { status: 422 },
      )
    }
    const now = new Date().toISOString()
    voucher.workflowType = 'coo_4step'
    if (voucher.status === 'Pending COO Acknowledgment' || voucher.status === 'Draft') {
      voucher.status = 'Acknowledged for PV Prep'
    }
    const defaultTitle = role === 'CEO' ? 'Chief Executive Officer' : 'Chief Operating Officer'
    const sig: PaymentVoucherSignature = {
      name: actor.name || defaultTitle,
      title: actor.title || defaultTitle,
      date: now,
      comments:
        actor.comments ||
        `Initial ${role} acknowledgment granted. Forwarded to Payables for Payment Voucher preparation.`,
    }
    if (role === 'CEO') {
      voucher.ceoInitialAcknowledgment = sig
    } else {
      voucher.cooInitialAcknowledgment = sig
    }
    voucher.requiredReleaseRole = requiredExecReleaseRole(voucher.totalNet || voucher.totalGross)
    voucher.execReleaseLimitEtb = EXEC_RELEASE_LIMIT_ETB
    voucher.workflowHistory = appendWorkflowEvent(voucher, {
      actionAt: now,
      stage: 'Step 2: PV Preparation (Payables / Liya)',
      action: `${role} Initial Acknowledgment`,
      actorName: sig.name,
      actorTitle: sig.title,
      comments: sig.comments,
    })
  })
}

/** Step 1 -> Step 2: COO provides Initial Acknowledgment and forwards request to Liya (Payables) for PV prep. */
export function acknowledgePaymentByCoo(
  id: string,
  actor: { name: string; title: string; comments?: string },
): PaymentVoucher {
  return acknowledgePaymentByExec(id, 'COO', actor)
}

/** Step 2 -> Step 3: Liya / Payables prepares PV lines + auto Payment Ref No and submits to COO for Final Review & Approval. */
export function preparePvAndSubmitToCoo(
  id: string,
  actor: { name: string; title: string; comments?: string },
  updates?: Partial<Pick<PaymentVoucher, 'date' | 'paymentMode' | 'bankAccountNo' | 'bankAccountName' | 'description' | 'payeeTin'>> & {
    lines?: Array<Partial<PaymentVoucherLine>>
  },
): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    if (
      voucher.status !== 'Acknowledged for PV Prep' &&
      voucher.status !== 'Draft' &&
      voucher.status !== 'Rejected'
    ) {
      throw Object.assign(new Error(`Payment Voucher ${voucher.pvNo} cannot be prepared for Final COO Approval in status '${voucher.status}'.`), { status: 422 })
    }
    if (updates?.lines && updates.lines.length > 0) {
      const calc = calculateVoucherTotals(updates.lines)
      voucher.lines = calc.lines
      voucher.totalGross = calc.totalGross
      voucher.totalVat = calc.totalVat
      voucher.totalWht = calc.totalWht
      voucher.totalNet = calc.totalNet
      voucher.amountInWords = calc.amountInWords
    }
    if (!voucher.lines || voucher.lines.length === 0) {
      throw Object.assign(new Error('At least one accounting distribution line is required before submitting the prepared PV to COO.'), { status: 422 })
    }
    if (updates?.date) voucher.date = updates.date
    if (updates?.paymentMode) voucher.paymentMode = updates.paymentMode
    if (updates?.bankAccountNo !== undefined) voucher.bankAccountNo = updates.bankAccountNo
    if (updates?.bankAccountName !== undefined) voucher.bankAccountName = updates.bankAccountName
    if (updates?.description !== undefined) voucher.description = updates.description
    if (updates?.payeeTin !== undefined) voucher.payeeTin = updates.payeeTin

    const now = new Date().toISOString()
    voucher.workflowType = 'coo_4step'
    voucher.status = 'Submitted'
    voucher.rejectionReason = undefined
    voucher.preparedBy = {
      name: actor.name || 'Liya (Payables)',
      title: actor.title || 'Finance Payables Officer',
      date: now,
      comments: actor.comments || `PV prepared with Reference ${voucher.paymentReferenceNo}.`,
    }
    voucher.workflowHistory = appendWorkflowEvent(voucher, {
      actionAt: now,
      stage: 'Step 3: Final COO Review & Approval',
      action: 'PV Prepared & Submitted to COO',
      actorName: voucher.preparedBy.name,
      actorTitle: voucher.preparedBy.title,
      comments: actor.comments || `Prepared PV (${voucher.paymentReferenceNo}) submitted to COO for second review and final approval.`,
    })
  })
}

/** Step 3 -> Step 4: COO or CEO performs second review of the prepared PV and grants Final Approval (parallel, requires COO or CEO initial ack). */
export function finalApprovePvByExec(
  id: string,
  role: 'COO' | 'CEO',
  actor: { name: string; title: string; comments?: string },
): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    if (voucher.status !== 'Submitted' && voucher.status !== 'Under Review' && voucher.status !== 'Approved') {
      throw Object.assign(
        new Error(`Payment Voucher ${voucher.pvNo} is not awaiting Final ${role} Approval (status: ${voucher.status}).`),
        { status: 422 },
      )
    }
    if (voucher.workflowType === 'coo_4step' && !voucher.cooInitialAcknowledgment && !voucher.ceoInitialAcknowledgment) {
      throw Object.assign(
        new Error(`Payment Voucher ${voucher.pvNo} requires initial COO or CEO acknowledgment before Final Approval.`),
        { status: 422 },
      )
    }
    const now = new Date().toISOString()
    voucher.workflowType = 'coo_4step'
    voucher.status = 'Approved'
    const defaultTitle = role === 'CEO' ? 'Chief Executive Officer' : 'Chief Operating Officer'
    const sig: PaymentVoucherSignature = {
      name: actor.name || defaultTitle,
      title: actor.title || defaultTitle,
      date: now,
      comments: actor.comments || `Prepared PV reviewed and granted Final ${role} Approval.`,
    }
    if (role === 'CEO') {
      voucher.ceoFinalApproval = sig
    } else {
      voucher.cooFinalApproval = sig
    }
    voucher.approvedBy = voucher.approvedBy || sig
    voucher.execReleaseLimitEtb = EXEC_RELEASE_LIMIT_ETB
    voucher.requiredReleaseRole = requiredExecReleaseRole(voucher.totalNet || voucher.totalGross)
    voucher.workflowHistory = appendWorkflowEvent(voucher, {
      actionAt: now,
      stage: 'Step 3: Final Exec Review & Approval',
      action: `Final ${role} Approval Granted`,
      actorName: sig.name,
      actorTitle: sig.title,
      comments: sig.comments,
    })
  })
}

/** Step 3 -> Step 4: COO performs second review of the prepared PV and grants Final Approval. */
export function finalApprovePvByCoo(
  id: string,
  actor: { name: string; title: string; comments?: string },
): PaymentVoucher {
  return finalApprovePvByExec(id, 'COO', actor)
}

/** Step 4: COO (<= 5M ETB) or CEO (> 5M ETB) authorizes final payment release. Required before disbursement/Paid. */
export function authorizePaymentReleaseByExec(
  id: string,
  role: 'COO' | 'CEO',
  actor: { name: string; title: string; paymentMode?: PaymentMode; releaseReference?: string; comments?: string },
): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    if (voucher.status !== 'Approved') {
      throw Object.assign(
        new Error(`Final Exec PV Approval is required before Payment Release Authorization (current status: ${voucher.status}).`),
        { status: 422 },
      )
    }
    const effectiveAmount = Number(voucher.totalNet || voucher.totalGross || 0)
    const neededRole = requiredExecReleaseRole(effectiveAmount)
    if (neededRole !== role) {
      throw Object.assign(
        new Error(
          neededRole === 'CEO'
            ? `Amount ETB ${effectiveAmount.toLocaleString()} exceeds ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()}; CEO Release Authorization is required.`
            : `Amount ETB ${effectiveAmount.toLocaleString()} is within ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()}; COO Release Authorization is required.`,
        ),
        { status: 403, code: 'EXEC_RELEASE_THRESHOLD_MISMATCH' },
      )
    }
    const method = actor.paymentMode || voucher.paymentMode
    if (method !== 'Cheque' && method !== 'Bank Transfer' && method !== 'Cash') {
      throw Object.assign(new Error('Choose Cheque or Bank Transfer before authorizing payment release.'), { status: 422 })
    }
    voucher.paymentMode = method
    if (actor.releaseReference?.trim()) {
      voucher.chequeOrRefNo = actor.releaseReference.trim()
    }
    const now = new Date().toISOString()
    voucher.workflowType = 'coo_4step'
    voucher.status = 'Release Authorized'
    voucher.execReleaseLimitEtb = EXEC_RELEASE_LIMIT_ETB
    voucher.requiredReleaseRole = neededRole
    const defaultTitle = role === 'CEO' ? 'Chief Executive Officer' : 'Chief Operating Officer'
    const releaseSig = {
      name: actor.name || defaultTitle,
      title: actor.title || defaultTitle,
      date: now,
      paymentMode: method,
      releaseReference: voucher.chequeOrRefNo || voucher.paymentReferenceNo,
      comments:
        actor.comments ||
        `Payment release authorized by ${role} via ${method} (Ref: ${voucher.paymentReferenceNo}).`,
    }
    if (role === 'CEO') {
      voucher.ceoReleaseAuthorization = releaseSig
    } else {
      voucher.cooReleaseAuthorization = releaseSig
    }
    voucher.workflowHistory = appendWorkflowEvent(voucher, {
      actionAt: now,
      stage: 'Step 4: Payment Release Authorization',
      action: `${role} Authorized ${method} Release`,
      actorName: releaseSig.name,
      actorTitle: releaseSig.title,
      comments: releaseSig.comments,
    })
  })
}

/** Step 4: COO authorizes final payment release (<= 5M ETB). */
export function authorizePaymentReleaseByCoo(
  id: string,
  actor: { name: string; title: string; paymentMode?: PaymentMode; releaseReference?: string; comments?: string },
): PaymentVoucher {
  return authorizePaymentReleaseByExec(id, 'COO', actor)
}

/** Completes payment disbursement after Exec (COO <= 5M or CEO > 5M) Release Authorization. */
export function completePaymentDisbursement(
  id: string,
  actor: { name: string; title: string; releaseReference?: string; comments?: string },
): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    if (voucher.status !== 'Release Authorized' || (!voucher.cooReleaseAuthorization && !voucher.ceoReleaseAuthorization)) {
      throw Object.assign(
        new Error('COO/CEO Payment Release Authorization must be granted before marking payment as Paid/Released.'),
        { status: 422, code: 'COO_RELEASE_AUTH_REQUIRED' },
      )
    }
    if (actor.releaseReference?.trim()) {
      voucher.chequeOrRefNo = actor.releaseReference.trim()
    }
    const now = new Date().toISOString()
    voucher.status = 'Paid'
    voucher.receivedBy = {
      name: voucher.payeeName,
      date: now.slice(0, 10),
      idNumber: voucher.chequeOrRefNo || voucher.paymentReferenceNo,
    }
    voucher.workflowHistory = appendWorkflowEvent(voucher, {
      actionAt: now,
      stage: 'Step 4: Payment Processing & Release',
      action: 'Payment Processed & Released',
      actorName: actor.name || 'Payables',
      actorTitle: actor.title,
      comments: actor.comments || `Released via ${voucher.paymentMode} (${voucher.paymentReferenceNo}).`,
    })
  })
}

export function addPaymentVoucherAttachment(
  id: string,
  attachment: Omit<PaymentVoucherAttachment, 'id' | 'uploadedAt'>,
): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    const next: PaymentVoucherAttachment = {
      id: `pvatt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fileName: attachment.fileName,
      fileType: attachment.fileType || 'application/octet-stream',
      size: Number(attachment.size || 0),
      description: attachment.description || attachment.fileName,
      uploadedAt: new Date().toISOString(),
      uploadedBy: attachment.uploadedBy,
      contentBase64: attachment.contentBase64,
    }
    voucher.attachments = [...(voucher.attachments ?? []), next]
  })
}

export function deletePaymentVoucherAttachment(id: string, attachmentId: string): PaymentVoucher {
  return mutateVoucher(id, (voucher) => {
    voucher.attachments = (voucher.attachments ?? []).filter((a) => a.id !== attachmentId)
  })
}

export function rejectPaymentVoucher(
  id: string,
  actor: { name: string; title: string; reason: string },
): PaymentVoucher {
  const vouchers = loadPaymentVouchers()
  const voucher = vouchers.find((v) => v.id === id || v.pvNo === id)
  if (!voucher) {
    throw Object.assign(new Error(`Payment Voucher ${id} not found`), { status: 404 })
  }
  if (!actor.reason) {
    throw Object.assign(new Error('A rejection reason is required.'), { status: 422 })
  }

  const now = new Date().toISOString()
  voucher.status = 'Rejected'
  voucher.rejectionReason = actor.reason
  voucher.workflowHistory = appendWorkflowEvent(voucher, {
    actionAt: now,
    stage: voucher.status,
    action: 'Returned / Rejected',
    actorName: actor.name || 'Approver',
    actorTitle: actor.title,
    comments: actor.reason,
  })
  voucher.updatedAt = now

  savePaymentVouchers(vouchers)
  return voucher
}

export function deletePaymentVoucher(id: string): boolean {
  const vouchers = loadPaymentVouchers()
  const voucher = vouchers.find((v) => v.id === id || v.pvNo === id)
  if (!voucher) return false
  if (voucher.status !== 'Draft' && voucher.status !== 'Rejected') {
    throw Object.assign(new Error('Only Draft or Rejected payment vouchers can be deleted.'), { status: 422 })
  }
  const filtered = vouchers.filter((v) => v.id !== id && v.pvNo !== id)
  savePaymentVouchers(filtered)
  return true
}
