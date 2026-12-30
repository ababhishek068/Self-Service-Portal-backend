import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  allocateLandedCostsAcrossLines,
  computeRealizedFxGainLoss,
  computeThreeWayMatch,
  computeWeightedQuoteScore,
} from './foreignProcurementFlow.js'

export interface ForeignVendorRecord {
  vendorNo: string
  vendorName: string
  vendorGroup: string
  countryCode: string
  countryName: string
  cityPort: string
  address?: string
  contact: string
  email: string
  phone: string
  currencyCode: string
  businessLicenseNo: string
  licenseExpiryDate: string
  complianceDocRef?: string
  bankName: string
  bankAccountIban: string
  swiftCode: string
  correspondentBank: string
  dueDiligenceVerified: boolean
  performanceRating: number
  onTimeScore: number
  qualityScore: number
  status: string
  statusReason: string
  bcVendorNo?: string
}

export interface ForeignFprLine {
  lineNo: number
  itemType: string
  itemNo: string
  description: string
  technicalSpec: string
  hsCode: string
  countryOfOrigin: string
  unitOfMeasure: string
  quantity: number
  estimatedUnitCostFcy: number
  estimatedAmountFcy: number
  medicalPharmaFlag: boolean
  allocatedLandedLcy: number
  finalUnitLandedLcy: number
}

export interface ForeignFprRecord {
  no: string
  requestDate: string
  requesterUserId: string
  requesterName: string
  employeeNo: string
  description: string
  linkedStoreReqNo: string
  linkedLocalPrNo: string
  consolidationGroup: string
  status: string
  priority: string
  budgetType: string
  projectNo: string
  departmentCode: string
  costCenterCode: string
  budgetAvailableLcy: number
  budgetVerified: boolean
  preferredVendorNo: string
  currencyCode: string
  exchangeRate: number
  estimatedTotalFcy: number
  estimatedTotalLcy: number
  requiredDeliveryDate: string
  importJustification: string
  technicalSpecSummary: string
  createdRfqNo: string
  winningVendorNo: string
  createdPoNo: string
  bcPurchaseOrderNo: string
  activeStageNote: string
  returnRejectReason: string
  closed: boolean
  closedDate?: string
}

export interface ForeignFprDetail {
  request: ForeignFprRecord
  lines: ForeignFprLine[]
  quotes: Array<Record<string, unknown>>
  purchaseOrders: Array<Record<string, unknown>>
  lcs: Array<Record<string, unknown>>
  permits: Array<Record<string, unknown>>
  shipments: Array<Record<string, unknown>>
  customs: Array<Record<string, unknown>>
  inspections: Array<Record<string, unknown>>
  invoices: Array<Record<string, unknown>>
  landedCosts: Array<Record<string, unknown>>
  payments: Array<Record<string, unknown>>
  claims: Array<Record<string, unknown>>
  auditLog: Array<Record<string, unknown>>
}

type StoreData = {
  seq: number
  poSeq: number
  shpSeq: number
  entrySeq: number
  vendors: Record<string, ForeignVendorRecord>
  details: Record<string, ForeignFprDetail>
}

function storeFilePath() {
  const base =
    process.env.PORTAL_DATA_DIR ||
    (process.platform === 'win32'
      ? join(process.env.ProgramData || 'C:\\ProgramData', 'ABH-Portal')
      : resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data'))
  return join(base, 'foreign-procurement.json')
}

function readStore(): StoreData {
  try {
    const file = storeFilePath()
    if (!existsSync(file)) {
      return { seq: 0, poSeq: 0, shpSeq: 0, entrySeq: 0, vendors: {}, details: {} }
    }
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<StoreData>
    return {
      seq: Number(parsed.seq ?? 0),
      poSeq: Number(parsed.poSeq ?? 0),
      shpSeq: Number(parsed.shpSeq ?? 0),
      entrySeq: Number(parsed.entrySeq ?? 0),
      vendors: parsed.vendors ?? {},
      details: parsed.details ?? {},
    }
  } catch {
    return { seq: 0, poSeq: 0, shpSeq: 0, entrySeq: 0, vendors: {}, details: {} }
  }
}

function writeStore(data: StoreData) {
  const file = storeFilePath()
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
  renameSync(tmp, file)
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function appendAudit(
  detail: ForeignFprDetail,
  store: StoreData,
  docKind: string,
  docNo: string,
  stage: string,
  action: string,
  actorName: string,
  comment: string,
) {
  store.entrySeq += 1
  detail.auditLog.push({
    entryNo: store.entrySeq,
    documentKind: docKind,
    documentNo: docNo,
    stage,
    action,
    actorName,
    comment,
    actionAt: new Date().toISOString(),
  })
}

function recalcFpr(detail: ForeignFprDetail) {
  const totalFcy = detail.lines.reduce((s, l) => {
    l.estimatedAmountFcy = Math.round(l.quantity * l.estimatedUnitCostFcy * 100) / 100
    return s + l.estimatedAmountFcy
  }, 0)
  detail.request.estimatedTotalFcy = Math.round(totalFcy * 100) / 100
  const rate = detail.request.exchangeRate > 0 ? detail.request.exchangeRate : 1
  detail.request.estimatedTotalLcy = Math.round(detail.request.estimatedTotalFcy * rate * 100) / 100
}

export function buildForeignAlertsFromWorkspace(
  requests: ForeignFprRecord[],
  detailsByNo: Record<string, ForeignFprDetail>,
) {
  const alerts: Array<{ kind: string; fprNo: string; refNo: string; dueDate: string; message: string }> = []
  const cutoff = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  for (const req of requests) {
    const d = detailsByNo[req.no]
    if (!d) continue
    for (const lc of d.lcs) {
      const exp = String(lc.expiryDate ?? '')
      const st = String(lc.status ?? '')
      if (exp && exp <= cutoff && !['Settled', 'Closed', 'Cancelled'].includes(st)) {
        alerts.push({
          kind: 'LC_EXPIRING',
          fprNo: req.no,
          refNo: String(lc.lcNo ?? ''),
          dueDate: exp,
          message: `LC/BG ${String(lc.lcNo ?? '')} for ${req.no} expires on ${exp}`,
        })
      }
    }
    for (const p of d.permits) {
      const exp = String(p.expiryDate ?? '')
      const st = String(p.status ?? '')
      if (exp && exp <= cutoff && st.toLowerCase().includes('approved')) {
        alerts.push({
          kind: 'PERMIT_EXPIRING',
          fprNo: req.no,
          refNo: String(p.permitNo ?? ''),
          dueDate: exp,
          message: `Import permit ${String(p.permitNo ?? '')} for ${req.no} expires on ${exp}`,
        })
      }
    }
    for (const s of d.shipments) {
      if (String(s.status ?? '').toLowerCase().includes('delay')) {
        alerts.push({
          kind: 'SHIPMENT_DELAYED',
          fprNo: req.no,
          refNo: String(s.shipmentNo ?? ''),
          dueDate: String(s.eta ?? ''),
          message: `Shipment ${String(s.shipmentNo ?? '')} (${req.no}) delayed: ${String(s.delayNote ?? '')}`,
        })
      }
    }
  }
  return alerts
}

export function getForeignWorkspaceStore() {
  const store = readStore()
  const requests = Object.values(store.details)
    .map((d) => d.request)
    .sort((a, b) => b.no.localeCompare(a.no))
  const vendors = Object.values(store.vendors).sort((a, b) => a.vendorNo.localeCompare(b.vendorNo))
  const alerts = buildForeignAlertsFromWorkspace(requests, store.details)
  return {
    requests,
    vendors,
    alerts,
    setup: {
      autoCreateBcVendorCard: true,
      autoCreateBcPurchaseOrder: true,
      enforceSegregationOfDuties: true,
      lcExpiryAlertDays: 30,
      permitExpiryAlertDays: 30,
      highValueThresholdLcy: 0,
    },
    detailsByNo: store.details,
  }
}

export function getForeignDetailStore(fprNo: string): ForeignFprDetail | null {
  const store = readStore()
  return store.details[fprNo.trim().toUpperCase()] ?? null
}

const VENDOR_GROUPS = [
  'OEM / Manufacturer',
  'Authorized Distributor',
  'Medical / Pharma Supplier',
  'IT / Equipment Supplier',
  'Freight Forwarder',
  'Clearing Agent',
  'Service Provider',
]
const VENDOR_STATUSES = ['Pending Verification', 'Approved / Active', 'Suspended', 'Blacklisted']
const INCOTERMS = [' ', 'EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP']
const PAY_METHODS = ['LC', 'TT', 'Advance Payment', 'CAD', 'Documents Against Payment', 'Documents Against Acceptance', 'Other']
const LC_STATUSES = ['Draft Application', 'Application Submitted', 'Opened / Active', 'Amended / Extended', 'Partially Utilized', 'Settled', 'Closed', 'Expired', 'Cancelled']
const PERMIT_TYPES = ['Import Permit', 'EFDA Medical Equipment Reg.', 'Pharma Import Approval', 'Standards / Conformity Cert.', 'Customs Duty Exemption', 'Other Regulatory License']
const PERMIT_STATUSES = ['Draft', 'Applied', 'Approved / Active', 'Expired', 'Rejected', 'Cancelled']
const SHIPMENT_MODES = ['Sea Freight', 'Air Freight', 'Land / Djibouti Corridor', 'Express Courier', 'Multimodal']
const SHIPMENT_STATUSES = ['Booked with Forwarder', 'Dispatched', 'In Transit', 'Arrived at Port', 'Under Customs Clearance', 'Customs Cleared', 'Delivered to Warehouse', 'Delayed / Exception', 'Cancelled']
const INSPECTION_STATUSES = ['Pending Inspection', 'Accepted & Passed', 'Partial / Conditional', 'Quarantined / Quality Hold', 'Rejected / Non-Conforming']
const LANDED_TYPES = ['International Freight', 'Marine / Cargo Insurance', 'Customs Duty', 'Import VAT', 'Surtax / Withholding', 'Port & Handling Charge', 'Clearing Agent Fee', 'Bank / LC Charges', 'Inland Transport', 'Other Import Cost']
const ALLOC_METHODS = ['By Value', 'By Quantity', 'By Weight', 'Equal'] as const
const PAY_STAGES = ['Advance Payment', 'Partial Shipment Payment', 'LC Settlement', 'Final Balance Payment', 'Bank Charges / Fees']
const CLAIM_TYPES = ['Damaged Goods', 'Quantity Shortage', 'Non-Conforming Spec', 'Quality / Expiry Claim', 'Replacement / Re-shipment', 'Debit Note', 'Credit Note']
const CLAIM_STATUSES = ['Open', 'Submitted to Supplier', 'Acknowledged', 'Replacement Shipped', 'Settled', 'Closed', 'Rejected']

function pickEnum(arr: readonly string[], raw: unknown, fallback = 0): string {
  if (typeof raw === 'number' && Number.isInteger(raw) && arr[raw]) return arr[raw]!
  const n = Number(raw)
  if (Number.isInteger(n) && String(raw).trim() !== '' && arr[n]) return arr[n]!
  const text = String(raw ?? '').trim()
  return text || arr[fallback] || ''
}

export function runForeignActionStore(input: {
  fprNo: string
  actionCode: string
  actionComment: string
  actorUserId: string
  actorName: string
  employeeNo: string
  payload: Record<string, unknown>
}) {
  const store = readStore()
  const action = input.actionCode.trim().toUpperCase()
  const p = input.payload

  if (action === 'UPSERT_VENDOR') {
    const vendorNo = String(p.vendorNo ?? '').trim().toUpperCase()
    if (!vendorNo) throw Object.assign(new Error('Vendor No. is required.'), { status: 422 })
    const rec: ForeignVendorRecord = {
      vendorNo,
      vendorName: String(p.vendorName ?? '').trim() || vendorNo,
      vendorGroup: pickEnum(VENDOR_GROUPS, p.vendorGroup),
      countryCode: String(p.countryCode ?? '').trim().toUpperCase(),
      countryName: String(p.countryName ?? '').trim(),
      cityPort: String(p.cityPort ?? '').trim(),
      address: String(p.address ?? '').trim(),
      contact: String(p.contact ?? '').trim(),
      email: String(p.email ?? '').trim(),
      phone: String(p.phone ?? '').trim(),
      currencyCode: String(p.currencyCode ?? 'USD').trim().toUpperCase() || 'USD',
      businessLicenseNo: String(p.businessLicenseNo ?? '').trim(),
      licenseExpiryDate: String(p.licenseExpiryDate ?? '').trim(),
      complianceDocRef: String(p.complianceDocRef ?? '').trim(),
      bankName: String(p.bankName ?? '').trim(),
      bankAccountIban: String(p.bankAccountIban ?? '').trim(),
      swiftCode: String(p.swiftCode ?? '').trim().toUpperCase(),
      correspondentBank: String(p.correspondentBank ?? '').trim(),
      dueDiligenceVerified: Boolean(p.dueDiligenceVerified),
      performanceRating: Number(p.performanceRating ?? 0) || 0,
      onTimeScore: Number(p.onTimeScore ?? 0) || 0,
      qualityScore: Number(p.qualityScore ?? 0) || 0,
      status: pickEnum(VENDOR_STATUSES, p.status, 1),
      statusReason: String(p.statusReason ?? '').trim(),
    }
    store.vendors[vendorNo] = rec
    writeStore(store)
    return { ok: true, vendor: rec }
  }

  if (action === 'CREATE_FPR' || action === 'CREATE_FPR_FROM_STORE' || action === 'CREATE_FPR_FROM_LPR') {
    const linkedLpr = String(p.localPrNo ?? p.linkedLocalPrNo ?? '').trim()
    if (action === 'CREATE_FPR_FROM_LPR' && linkedLpr) {
      const existing = Object.values(store.details).find(
        (d) => d.request.linkedLocalPrNo.toUpperCase() === linkedLpr.toUpperCase(),
      )
      if (existing) {
        return { ok: true, fprNo: existing.request.no, detail: existing }
      }
    }
    store.seq += 1
    const no = `FPR-${String(store.seq).padStart(5, '0')}`
    const rawLines = Array.isArray(p.lines) ? (p.lines as Array<Record<string, unknown>>) : []
    const lines: ForeignFprLine[] = rawLines.map((l, idx) => {
      const qty = Number(l.quantity ?? 0) || 0
      const unit = Number(l.estimatedUnitCostFcy ?? 0) || 0
      return {
        lineNo: (idx + 1) * 10000,
        itemType: String(l.itemType ?? 'Item'),
        itemNo: String(l.itemNo ?? '').trim(),
        description: String(l.description ?? '').trim(),
        technicalSpec: String(l.technicalSpec ?? '').trim(),
        hsCode: String(l.hsCode ?? '').trim(),
        countryOfOrigin: String(l.countryOfOrigin ?? '').trim(),
        unitOfMeasure: String(l.unitOfMeasure ?? 'PCS').trim(),
        quantity: qty,
        estimatedUnitCostFcy: unit,
        estimatedAmountFcy: Math.round(qty * unit * 100) / 100,
        medicalPharmaFlag: Boolean(l.medicalPharmaFlag),
        allocatedLandedLcy: 0,
        finalUnitLandedLcy: 0,
      }
    })
    const linkedStore = String(p.storeRequisitionNo ?? p.linkedStoreReqNo ?? '').trim()
    const linkedPr = String(p.localPrNo ?? p.linkedLocalPrNo ?? '').trim()
    const detail: ForeignFprDetail = {
      request: {
        no,
        requestDate: todayIso(),
        requesterUserId: input.actorUserId,
        requesterName: input.actorName || input.actorUserId,
        employeeNo: String(p.employeeNo ?? input.employeeNo ?? '').trim(),
        description:
          String(p.description ?? '').trim() ||
          (linkedPr
            ? `Foreign Import from Local PR ${linkedPr}`
            : linkedStore
              ? `Foreign Import for Store Req. ${linkedStore}`
              : `Foreign Purchase ${no}`),
        linkedStoreReqNo: linkedStore,
        linkedLocalPrNo: linkedPr,
        consolidationGroup: String(p.consolidationGroup ?? '').trim(),
        status: 'Draft',
        priority: pickEnum(['Low', 'Normal', 'High', 'Urgent', 'Critical'], p.priority, 1),
        budgetType: Number(p.budgetType) === 1 || String(p.budgetType).toLowerCase() === 'project' ? 'Project' : 'Non-Project',
        projectNo: String(p.projectNo ?? '').trim(),
        departmentCode: String(p.departmentCode ?? '').trim(),
        costCenterCode: String(p.costCenterCode ?? '').trim(),
        budgetAvailableLcy: Number(p.budgetAvailableLcy ?? 0) || 0,
        budgetVerified: false,
        preferredVendorNo: String(p.preferredVendorNo ?? '').trim(),
        currencyCode: String(p.currencyCode ?? 'USD').trim().toUpperCase() || 'USD',
        exchangeRate: Number(p.exchangeRate ?? 1) || 1,
        estimatedTotalFcy: 0,
        estimatedTotalLcy: 0,
        requiredDeliveryDate: String(p.requiredDeliveryDate ?? todayIso()).trim(),
        importJustification: String(p.importJustification ?? '').trim(),
        technicalSpecSummary: String(p.technicalSpecSummary ?? '').trim(),
        createdRfqNo: '',
        winningVendorNo: '',
        createdPoNo: '',
        bcPurchaseOrderNo: '',
        activeStageNote: linkedStore ? `Draft FPR linked to ${linkedStore}` : 'Draft FPR created',
        returnRejectReason: '',
        closed: false,
      },
      lines,
      quotes: [],
      purchaseOrders: [],
      lcs: [],
      permits: [],
      shipments: [],
      customs: [],
      inspections: [],
      invoices: [],
      landedCosts: [],
      payments: [],
      claims: [],
      auditLog: [],
    }
    recalcFpr(detail)
    appendAudit(detail, store, 'FPR', no, 'Draft', 'Created Foreign Purchase Request', input.actorName, detail.request.description)
    store.details[no] = detail
    writeStore(store)
    return { ok: true, fprNo: no, detail }
  }

  const key = input.fprNo.trim().toUpperCase()
  const detail = store.details[key]
  if (!detail) {
    throw Object.assign(new Error(`Foreign Purchase Request ${input.fprNo} was not found.`), { status: 404 })
  }
  const req = detail.request

  switch (action) {
    case 'ADD_LINE': {
      if (!['Draft', 'Returned', 'Returned for Revision'].includes(req.status)) {
        throw Object.assign(new Error(`Lines can only be added when FPR is Draft or Returned.`), { status: 422 })
      }
      const nextNo = (detail.lines[detail.lines.length - 1]?.lineNo ?? 0) + 10000
      const qty = Number(p.quantity ?? 0) || 0
      const unit = Number(p.estimatedUnitCostFcy ?? 0) || 0
      const line: ForeignFprLine = {
        lineNo: nextNo,
        itemType: String(p.itemType ?? 'Item'),
        itemNo: String(p.itemNo ?? '').trim(),
        description: String(p.description ?? '').trim(),
        technicalSpec: String(p.technicalSpec ?? '').trim(),
        hsCode: String(p.hsCode ?? '').trim(),
        countryOfOrigin: String(p.countryOfOrigin ?? '').trim(),
        unitOfMeasure: String(p.unitOfMeasure ?? 'PCS').trim(),
        quantity: qty,
        estimatedUnitCostFcy: unit,
        estimatedAmountFcy: Math.round(qty * unit * 100) / 100,
        medicalPharmaFlag: Boolean(p.medicalPharmaFlag),
        allocatedLandedLcy: 0,
        finalUnitLandedLcy: 0,
      }
      detail.lines.push(line)
      recalcFpr(detail)
      appendAudit(detail, store, 'FPR Line', req.no, req.status, `Added line: ${line.description}`, input.actorName, '')
      break
    }
    case 'SUBMIT_FPR': {
      if (!detail.lines.length) throw Object.assign(new Error('Add at least one item line before submitting.'), { status: 422 })
      if (!req.importJustification.trim()) throw Object.assign(new Error('Import Justification is required.'), { status: 422 })
      recalcFpr(detail)
      req.status = 'Pending Ops Review'
      req.returnRejectReason = ''
      req.activeStageNote = 'Submitted for Operations Review'
      appendAudit(detail, store, 'FPR', req.no, req.status, 'Submitted FPR', input.actorName, input.actionComment)
      break
    }
    case 'APPROVE_OPS': {
      if (req.status !== 'Pending Ops Review') throw Object.assign(new Error('FPR is not pending Operations Review.'), { status: 422 })
      req.status = 'Pending Finance Review'
      req.activeStageNote = 'Operations approved; awaiting Finance Budget Verification'
      appendAudit(detail, store, 'FPR', req.no, req.status, 'Operations Approved FPR', input.actorName, input.actionComment)
      break
    }
    case 'VERIFY_BUDGET_FINANCE': {
      if (req.status !== 'Pending Finance Review') throw Object.assign(new Error('FPR is not pending Finance Review.'), { status: 422 })
      const avail = Number(p.budgetAvailableLcy ?? req.budgetAvailableLcy ?? 0) || 0
      if (avail > 0) req.budgetAvailableLcy = avail
      if (req.budgetAvailableLcy > 0 && req.estimatedTotalLcy > req.budgetAvailableLcy) {
        throw Object.assign(new Error(`Estimated Total (${req.estimatedTotalLcy} ETB) exceeds verified budget (${req.budgetAvailableLcy} ETB).`), { status: 422 })
      }
      req.budgetVerified = true
      req.status = 'Pending FAD Approval'
      req.activeStageNote = 'Budget verified; awaiting FAD final approval'
      appendAudit(detail, store, 'FPR', req.no, req.status, 'Finance Verified Budget & Approved', input.actorName, input.actionComment)
      break
    }
    case 'APPROVE_FAD': {
      if (req.status !== 'Pending FAD Approval') throw Object.assign(new Error('FPR is not pending FAD Approval.'), { status: 422 })
      req.status = 'Approved'
      req.activeStageNote = 'FPR approved by FAD; ready to issue Foreign RFQ'
      appendAudit(detail, store, 'FPR', req.no, req.status, 'FAD Approved FPR', input.actorName, input.actionComment)
      break
    }
    case 'RETURN_FPR': {
      req.status = 'Returned for Revision'
      req.returnRejectReason = input.actionComment
      req.activeStageNote = `Returned for revision: ${input.actionComment}`
      appendAudit(detail, store, 'FPR', req.no, req.status, 'Returned FPR for Revision', input.actorName, input.actionComment)
      break
    }
    case 'REJECT_FPR': {
      req.status = 'Rejected'
      req.returnRejectReason = input.actionComment
      req.activeStageNote = `Rejected: ${input.actionComment}`
      appendAudit(detail, store, 'FPR', req.no, req.status, 'Rejected FPR', input.actorName, input.actionComment)
      break
    }
    case 'ISSUE_RFQ': {
      if (req.status !== 'Approved') throw Object.assign(new Error('FPR must be Approved before issuing RFQ.'), { status: 422 })
      req.createdRfqNo = req.createdRfqNo || `FRQ-${req.no}`
      req.status = 'RFQ & Proforma Open'
      req.activeStageNote = `RFQ ${req.createdRfqNo} open for Foreign Quotes & Proforma Invoices`
      appendAudit(detail, store, 'RFQ', req.createdRfqNo, req.status, 'Issued Foreign RFQ', input.actorName, input.actionComment)
      break
    }
    case 'UPSERT_QUOTE': {
      store.entrySeq += 1
      const vendorNo = String(p.vendorNo ?? '').trim().toUpperCase()
      const vendor = store.vendors[vendorNo]
      const vendorName = String(p.vendorName ?? vendor?.vendorName ?? vendorNo).trim()
      const fob = Number(p.fobAmountFcy ?? 0) || 0
      const freight = Number(p.freightAmountFcy ?? 0) || 0
      const insurance = Number(p.insuranceAmountFcy ?? 0) || 0
      const totalFcy = Math.round((fob + freight + insurance || Number(p.totalAmountFcy ?? 0) || 0) * 100) / 100
      const rate = Number(p.exchangeRate ?? req.exchangeRate ?? 1) || 1
      const techScore = Number(p.technicalScore ?? 0) || 0
      const commScore = Number(p.commercialScore ?? 0) || 0
      const quote = {
        entryNo: store.entrySeq,
        rfqNo: req.createdRfqNo || `FRQ-${req.no}`,
        vendorNo,
        vendorName,
        proformaInvoiceNo: String(p.proformaInvoiceNo ?? '').trim(),
        proformaDate: String(p.proformaDate ?? todayIso()).trim(),
        currencyCode: String(p.currencyCode ?? req.currencyCode).trim().toUpperCase() || req.currencyCode,
        exchangeRate: rate,
        incoterms: pickEnum(INCOTERMS, p.incoterms, 6),
        fobAmountFcy: fob,
        freightAmountFcy: freight,
        insuranceAmountFcy: insurance,
        totalAmountFcy: totalFcy,
        totalAmountLcy: Math.round(totalFcy * rate * 100) / 100,
        leadTimeDays: Number(p.leadTimeDays ?? 0) || 0,
        warrantyMonths: Number(p.warrantyMonths ?? 0) || 0,
        paymentMethod: pickEnum(PAY_METHODS, p.paymentMethod, 0),
        technicalCompliant: Boolean(p.technicalCompliant),
        technicalScore: techScore,
        commercialScore: commScore,
        totalWeightedScore: computeWeightedQuoteScore(techScore, commScore),
        technicalNotes: String(p.technicalNotes ?? '').trim(),
        negotiationHistory: String(p.negotiationHistory ?? '').trim(),
        selectedWinner: false,
        selectionReason: '',
      }
      detail.quotes.push(quote)
      appendAudit(detail, store, 'Quote', quote.proformaInvoiceNo || String(quote.entryNo), req.status, `Registered quote from ${vendorName}`, input.actorName, '')
      break
    }
    case 'SELECT_WINNER': {
      const entryNo = Number(p.quoteEntryNo ?? 0)
      const target = detail.quotes.find((q) => Number(q.entryNo) === entryNo)
      if (!target) throw Object.assign(new Error('Selected quote not found.'), { status: 404 })
      const vendProfile = store.vendors[String(target.vendorNo ?? '')]
      if (vendProfile && ['Suspended', 'Blacklisted'].includes(vendProfile.status)) {
        throw Object.assign(new Error(`Vendor ${vendProfile.vendorName} is ${vendProfile.status} and cannot be selected.`), { status: 422 })
      }
      if (!target.technicalCompliant) {
        throw Object.assign(new Error('Quote must pass Technical Specification & Compliance before selection.'), { status: 422 })
      }
      for (const q of detail.quotes) q.selectedWinner = false
      target.selectedWinner = true
      target.selectionReason = input.actionComment
      req.winningVendorNo = String(target.vendorNo ?? '')
      req.currencyCode = String(target.currencyCode ?? req.currencyCode)
      req.exchangeRate = Number(target.exchangeRate ?? req.exchangeRate) || req.exchangeRate
      req.status = 'Technical & Commercial Eval.'
      req.activeStageNote = `Winner selected: ${String(target.vendorName)} (${req.currencyCode} ${String(target.totalAmountFcy)})`
      appendAudit(detail, store, 'Evaluation', String(target.proformaInvoiceNo ?? entryNo), req.status, `Selected winner ${String(target.vendorName)}`, input.actorName, input.actionComment)
      break
    }
    case 'CREATE_PO': {
      if (req.createdPoNo) throw Object.assign(new Error(`Import PO ${req.createdPoNo} already exists.`), { status: 422 })
      const winner = detail.quotes.find((q) => q.selectedWinner === true)
      if (!winner) throw Object.assign(new Error('Select a winning supplier before creating Import PO.'), { status: 422 })
      store.poSeq += 1
      const poNo = `FPO-${String(store.poSeq).padStart(5, '0')}`
      const po = {
        poNo,
        bcPurchaseOrderNo: `BC-PO-${String(store.poSeq).padStart(4, '0')}`,
        orderDate: todayIso(),
        vendorNo: winner.vendorNo,
        vendorName: winner.vendorName,
        currencyCode: winner.currencyCode,
        exchangeRate: winner.exchangeRate,
        amountFcy: winner.totalAmountFcy,
        amountLcy: winner.totalAmountLcy,
        incoterms: winner.incoterms,
        deliveryPort: String(p.deliveryPort ?? 'Djibouti Port / Addis Ababa').trim(),
        paymentMethod: pickEnum(PAY_METHODS, p.paymentMethod ?? winner.paymentMethod, 0),
        paymentTerms: String(p.paymentTerms ?? 'Irrevocable LC at sight').trim(),
        freightTerms: String(p.freightTerms ?? '').trim(),
        insuranceTerms: String(p.insuranceTerms ?? '').trim(),
        warrantyMonths: Number(p.warrantyMonths ?? winner.warrantyMonths ?? 12) || 12,
        afterSalesTerms: String(p.afterSalesTerms ?? '').trim(),
        amendmentNo: 0,
        lastAmendmentReason: '',
        financeChecked: false,
        fxCommitmentRef: '',
        fxCommittedLcy: 0,
        fadApproved: false,
      }
      detail.purchaseOrders.push(po)
      req.createdPoNo = poNo
      req.bcPurchaseOrderNo = String(po.bcPurchaseOrderNo)
      req.status = 'Import PO Created'
      req.activeStageNote = `Import PO ${poNo} created; awaiting Finance FX commitment & FAD approval`
      appendAudit(detail, store, 'Import PO', poNo, req.status, 'Created Foreign Purchase Order', input.actorName, String(po.vendorName))
      break
    }
    case 'AMEND_PO': {
      const po = detail.purchaseOrders[0]
      if (!po) throw Object.assign(new Error('No Import PO exists yet.'), { status: 404 })
      po.amendmentNo = Number(po.amendmentNo ?? 0) + 1
      po.lastAmendmentReason = input.actionComment
      if (Number(p.amountFcy ?? 0) > 0) {
        po.amountFcy = Number(p.amountFcy)
        po.amountLcy = Math.round(Number(po.amountFcy) * Number(po.exchangeRate ?? 1) * 100) / 100
      }
      if (p.deliveryPort) po.deliveryPort = String(p.deliveryPort)
      if (p.paymentTerms) po.paymentTerms = String(p.paymentTerms)
      appendAudit(detail, store, 'Import PO', String(po.poNo), req.status, `Amended Import PO #${String(po.amendmentNo)}`, input.actorName, input.actionComment)
      break
    }
    case 'APPROVE_PO_FINANCE': {
      const po = detail.purchaseOrders[0]
      if (!po) throw Object.assign(new Error('No Import PO exists yet.'), { status: 404 })
      const fxRef = String(p.fxCommitmentRef ?? `FX-${req.no}`).trim()
      po.financeChecked = true
      po.fxCommitmentRef = fxRef
      po.fxCommittedLcy = po.amountLcy
      appendAudit(detail, store, 'Import PO', String(po.poNo), 'Finance FX Review', `Finance Verified & Committed FX (${fxRef})`, input.actorName, input.actionComment)
      break
    }
    case 'APPROVE_PO_FAD': {
      const po = detail.purchaseOrders[0]
      if (!po) throw Object.assign(new Error('No Import PO exists yet.'), { status: 404 })
      if (!po.financeChecked) throw Object.assign(new Error('Finance must commit FX before FAD approves the Import PO.'), { status: 422 })
      po.fadApproved = true
      req.status = 'PO & FX Approved'
      req.activeStageNote = `Import PO ${String(po.poNo)} approved; proceed to LC & Import Permits`
      appendAudit(detail, store, 'Import PO', String(po.poNo), req.status, 'FAD Approved Foreign PO', input.actorName, input.actionComment)
      break
    }
    case 'APPROVE_PO_CEO': {
      const po = detail.purchaseOrders[0]
      if (!po) throw Object.assign(new Error('No Import PO exists yet.'), { status: 404 })
      if (!po.fadApproved) throw Object.assign(new Error('FAD must approve the Import PO before CEO approval.'), { status: 422 })
      ;(req as unknown as Record<string, unknown>).ceoApprovedBy = input.actorUserId
      ;(req as unknown as Record<string, unknown>).ceoApprovedDate = todayIso()
      req.status = 'PO & FX Approved'
      req.activeStageNote = `CEO approved High-Value Import PO ${String(po.poNo)}; proceed to LC & Import Permits`
      appendAudit(detail, store, 'Import PO', String(po.poNo), req.status, 'CEO Approved High-Value Foreign PO', input.actorName, input.actionComment)
      break
    }
    case 'CANCEL_FPR': {
      if (req.closed || req.status === 'Closed & Reconciled') {
        throw Object.assign(new Error('Closed FPR cannot be cancelled.'), { status: 422 })
      }
      if (!input.actionComment.trim()) {
        throw Object.assign(new Error('Cancellation reason is required.'), { status: 422 })
      }
      if (detail.payments.length > 0) {
        throw Object.assign(new Error('Cannot cancel FPR after foreign payments have been recorded.'), { status: 422 })
      }
      if (detail.inspections.length > 0) {
        throw Object.assign(new Error('Cannot cancel FPR after GRN inspection has been recorded.'), { status: 422 })
      }
      req.status = 'Cancelled'
      req.returnRejectReason = input.actionComment
      req.activeStageNote = `Cancelled: ${input.actionComment}`
      appendAudit(detail, store, 'FPR', req.no, req.status, 'Cancelled FPR', input.actorName, input.actionComment)
      break
    }
    case 'DELETE_FPR': {
      const s = req.status.toLowerCase()
      if (!['draft', 'returned', 'returned for revision', 'cancelled', 'rejected'].includes(s)) {
        throw Object.assign(new Error(`Only a Draft, Returned, Cancelled, or Rejected Foreign Purchase Request can be deleted (current: ${req.status}).`), { status: 422 })
      }
      if (req.createdRfqNo || req.createdPoNo || detail.purchaseOrders.length > 0) {
        throw Object.assign(new Error(`Foreign Purchase Request ${req.no} already has RFQ/PO created and cannot be deleted.`), { status: 422 })
      }
      delete store.details[key]
      writeStore(store)
      return { ok: true, deleted: true, fprNo: req.no }
    }
    case 'UPSERT_LC': {
      store.entrySeq += 1
      const status = pickEnum(LC_STATUSES, p.status, 2)
      const amtFcy = Number(p.amountFcy ?? 0) || 0
      const rate = Number(p.exchangeRate ?? req.exchangeRate ?? 1) || 1
      const lc = {
        entryNo: store.entrySeq,
        instrumentType: ['Letter of Credit (LC)', 'Bank Guarantee', 'Standby LC'][Number(p.instrumentType ?? 0)] ?? 'Letter of Credit (LC)',
        lcNo: String(p.lcNo ?? '').trim(),
        issuingBank: String(p.issuingBank ?? '').trim(),
        advisingBank: String(p.advisingBank ?? '').trim(),
        currencyCode: String(p.currencyCode ?? req.currencyCode).trim().toUpperCase(),
        amountFcy: amtFcy,
        amountLcy: Math.round(amtFcy * rate * 100) / 100,
        issueDate: String(p.issueDate ?? todayIso()).trim(),
        expiryDate: String(p.expiryDate ?? '').trim(),
        latestShipmentDate: String(p.latestShipmentDate ?? '').trim(),
        status,
        terms: String(p.terms ?? '').trim(),
        bankChargesLcy: Number(p.bankChargesLcy ?? 0) || 0,
        settledAmountFcy: 0,
        docsVerified: Boolean(p.docsVerified),
      }
      detail.lcs.push(lc)
      if (status.includes('Opened') && ['PO & FX Approved', 'Import PO Created'].includes(req.status)) {
        req.status = 'LC / Guarantee Opened'
        req.activeStageNote = `LC ${lc.lcNo} opened with ${lc.issuingBank}`
      }
      appendAudit(detail, store, 'LC / Guarantee', lc.lcNo, status, 'Recorded LC / Bank Guarantee', input.actorName, lc.issuingBank)
      break
    }
    case 'UPSERT_PERMIT': {
      store.entrySeq += 1
      const status = pickEnum(PERMIT_STATUSES, p.status, 2)
      const permit = {
        entryNo: store.entrySeq,
        permitType: pickEnum(PERMIT_TYPES, p.permitType, 0),
        permitNo: String(p.permitNo ?? '').trim(),
        issuingAuthority: String(p.issuingAuthority ?? '').trim(),
        productRegNo: String(p.productRegNo ?? '').trim(),
        pharmaMedicalRef: String(p.pharmaMedicalRef ?? '').trim(),
        issueDate: String(p.issueDate ?? todayIso()).trim(),
        expiryDate: String(p.expiryDate ?? '').trim(),
        complianceVerified: Boolean(p.complianceVerified),
        status,
        notes: String(p.notes ?? '').trim(),
      }
      detail.permits.push(permit)
      if (status.includes('Approved')) {
        req.status = 'Import Permit Approved'
        req.activeStageNote = `Import Permit ${permit.permitNo} approved (${permit.issuingAuthority})`
      }
      appendAudit(detail, store, 'Import Permit', permit.permitNo, status, 'Recorded Import Permit', input.actorName, permit.issuingAuthority)
      break
    }
    case 'UPSERT_SHIPMENT': {
      store.shpSeq += 1
      const shpNo = `FSHP-${String(store.shpSeq).padStart(5, '0')}`
      const status = pickEnum(SHIPMENT_STATUSES, p.status, 2)
      const shp = {
        shipmentNo: shpNo,
        forwarderName: String(p.forwarderName ?? '').trim(),
        shipmentMode: pickEnum(SHIPMENT_MODES, p.shipmentMode, 0),
        bookingRef: String(p.bookingRef ?? '').trim(),
        blAwbNo: String(p.blAwbNo ?? '').trim(),
        commercialInvoiceNo: String(p.commercialInvoiceNo ?? '').trim(),
        packingListNo: String(p.packingListNo ?? '').trim(),
        certOfOriginNo: String(p.certOfOriginNo ?? '').trim(),
        insurancePolicyNo: String(p.insurancePolicyNo ?? '').trim(),
        portOfLoading: String(p.portOfLoading ?? '').trim(),
        portOfDischarge: String(p.portOfDischarge ?? 'Djibouti / Modjo').trim(),
        partialShipment: Boolean(p.partialShipment),
        shipmentSequence: Number(p.shipmentSequence ?? 1) || 1,
        currencyCode: String(p.currencyCode ?? req.currencyCode).trim().toUpperCase(),
        freightCostFcy: Number(p.freightCostFcy ?? 0) || 0,
        insuranceCostFcy: Number(p.insuranceCostFcy ?? 0) || 0,
        etd: String(p.etd ?? '').trim(),
        eta: String(p.eta ?? '').trim(),
        ata: String(p.ata ?? '').trim(),
        status,
        delayNote: String(p.delayNote ?? '').trim(),
      }
      detail.shipments.push(shp)
      req.status = 'Shipment In Transit'
      req.activeStageNote = `Shipment ${shpNo} (${status})`
      appendAudit(detail, store, 'Shipment', shpNo, status, `Recorded shipment ${shp.blAwbNo}`, input.actorName, shp.forwarderName)
      break
    }
    case 'UPSERT_CUSTOMS': {
      store.entrySeq += 1
      const importDutyLcy = Number(p.importDutyLcy ?? 0) || 0
      const exciseSurtaxLcy = Number(p.exciseSurtaxLcy ?? 0) || 0
      const customsVatLcy = Number(p.customsVatLcy ?? 0) || 0
      const withholdingTaxLcy = Number(p.withholdingTaxLcy ?? 0) || 0
      const portHandlingLcy = Number(p.portHandlingLcy ?? 0) || 0
      const demurrageLcy = Number(p.demurrageLcy ?? 0) || 0
      const totalCustomsCostLcy = Math.round((importDutyLcy + exciseSurtaxLcy + customsVatLcy + withholdingTaxLcy + portHandlingLcy + demurrageLcy) * 100) / 100
      const cleared = Boolean(p.cleared)
      const cust = {
        entryNo: store.entrySeq,
        shipmentNo: String(p.shipmentNo ?? '').trim(),
        declarationNo: String(p.declarationNo ?? '').trim(),
        clearingAgent: String(p.clearingAgent ?? '').trim(),
        customsValuationLcy: Number(p.customsValuationLcy ?? 0) || 0,
        importDutyLcy,
        exciseSurtaxLcy,
        customsVatLcy,
        withholdingTaxLcy,
        portHandlingLcy,
        demurrageLcy,
        totalCustomsCostLcy,
        receiptNo: String(p.receiptNo ?? '').trim(),
        cleared,
      }
      detail.customs.push(cust)
      if (cleared) {
        req.status = 'Customs Cleared'
        req.activeStageNote = `Customs cleared (${cust.declarationNo})`
      }
      appendAudit(detail, store, 'Customs', cust.declarationNo, req.status, 'Recorded Customs Clearance', input.actorName, cust.clearingAgent)
      break
    }
    case 'RECORD_GRN_INSPECTION': {
      store.entrySeq += 1
      const inspectionStatus = pickEnum(INSPECTION_STATUSES, p.inspectionStatus, 1)
      const grn = {
        entryNo: store.entrySeq,
        shipmentNo: String(p.shipmentNo ?? '').trim(),
        grnNo: String(p.grnNo ?? `FGRN-${store.entrySeq}`).trim(),
        receivingLocation: String(p.receivingLocation ?? 'MAIN').trim(),
        itemNo: String(p.itemNo ?? '').trim(),
        description: String(p.description ?? '').trim(),
        orderedQty: Number(p.orderedQty ?? 0) || 0,
        receivedQty: Number(p.receivedQty ?? 0) || 0,
        acceptedQty: Number(p.acceptedQty ?? 0) || 0,
        rejectedQty: Number(p.rejectedQty ?? 0) || 0,
        batchNo: String(p.batchNo ?? '').trim(),
        serialNo: String(p.serialNo ?? '').trim(),
        expiryDate: String(p.expiryDate ?? '').trim(),
        inspectionStatus,
        discrepancyNotes: String(p.discrepancyNotes ?? '').trim(),
      }
      detail.inspections.push(grn)
      req.status = inspectionStatus.includes('Accepted') ? 'Technical Inspection Done' : 'Goods Received (GRN)'
      req.activeStageNote = `GRN ${grn.grnNo} — ${inspectionStatus}`
      appendAudit(detail, store, 'GRN & Inspection', grn.grnNo, inspectionStatus, 'Recorded GRN & Tech Inspection', input.actorName, grn.discrepancyNotes)
      break
    }
    case 'RECORD_INVOICE_MATCH': {
      store.entrySeq += 1
      const poAmountFcy = Number(p.poAmountFcy ?? 0) || 0
      const grnAmountFcy = Number(p.grnAmountFcy ?? 0) || 0
      const invoiceAmountFcy = Number(p.invoiceAmountFcy ?? 0) || 0
      const rate = Number(p.exchangeRate ?? req.exchangeRate ?? 1) || 1
      const match = computeThreeWayMatch({
        poAmountFcy,
        grnAmountFcy,
        invoiceAmountFcy,
        qtyVariance: Number(p.qtyVariance ?? 0) || 0,
      })
      const inv = {
        entryNo: store.entrySeq,
        shipmentNo: String(p.shipmentNo ?? '').trim(),
        vendorInvoiceNo: String(p.vendorInvoiceNo ?? '').trim(),
        currencyCode: String(p.currencyCode ?? req.currencyCode).trim().toUpperCase(),
        poAmountFcy,
        grnAmountFcy,
        invoiceAmountFcy,
        invoiceAmountLcy: Math.round(invoiceAmountFcy * rate * 100) / 100,
        qtyVariance: match.qtyVariance,
        priceVarianceFcy: match.priceVarianceFcy,
        threeWayMatchOk: match.threeWayMatchOk,
        discrepancyNotes: String(p.discrepancyNotes ?? '').trim(),
      }
      detail.invoices.push(inv)
      if (match.threeWayMatchOk) {
        req.status = '3-Way Match Invoiced'
        req.activeStageNote = `3-Way Match Verified for Invoice ${inv.vendorInvoiceNo}`
      }
      appendAudit(detail, store, '3-Way Match', inv.vendorInvoiceNo, req.status, 'Recorded Foreign Invoice Match', input.actorName, inv.discrepancyNotes)
      break
    }
    case 'ADD_LANDED_COST': {
      store.entrySeq += 1
      const rate = Number(p.exchangeRate ?? 1) || 1
      const amtFcy = Number(p.amountFcy ?? 0) || 0
      const amtLcy = Number(p.amountLcy ?? 0) || Math.round(amtFcy * rate * 100) / 100
      const cost = {
        entryNo: store.entrySeq,
        costType: pickEnum(LANDED_TYPES, p.costType, 0),
        allocationMethod: pickEnum(ALLOC_METHODS, p.allocationMethod, 0),
        currencyCode: String(p.currencyCode ?? '').trim().toUpperCase(),
        amountFcy: amtFcy,
        amountLcy: amtLcy,
        targetLineNo: Number(p.targetLineNo ?? 0) || 0,
        allocated: false,
        description: String(p.description ?? '').trim(),
      }
      detail.landedCosts.push(cost)
      appendAudit(detail, store, 'Landed Cost', String(cost.entryNo), req.status, `Added ${cost.costType}`, input.actorName, cost.description)
      break
    }
    case 'COLLECT_IMPORT_COSTS': {
      const hasSource = (sourceRef: string) => detail.landedCosts.some((c) => String(c.sourceRef ?? '') === sourceRef)
      let added = 0
      const pushCollected = (
        sourceRef: string,
        shipmentNo: string,
        costType: string,
        currencyCode: string,
        amountFcy: number,
        amountLcy: number,
        description: string,
      ) => {
        if (hasSource(sourceRef) || amountLcy <= 0) return
        store.entrySeq += 1
        detail.landedCosts.push({
          entryNo: store.entrySeq,
          shipmentNo,
          sourceRef,
          costType,
          allocationMethod: 'By Value',
          currencyCode,
          amountFcy,
          amountLcy,
          targetLineNo: 0,
          allocated: false,
          description,
        })
        added += 1
      }
      for (const shp of detail.shipments) {
        const rate = req.exchangeRate || 1
        const ccy = String(shp.currencyCode ?? req.currencyCode ?? 'USD').toUpperCase()
        const frtFcy = Number(shp.freightCostFcy ?? 0) || 0
        const insFcy = Number(shp.insuranceCostFcy ?? 0) || 0
        if (frtFcy > 0) {
          pushCollected(`SHP-FRT-${String(shp.shipmentNo)}`, String(shp.shipmentNo), 'International Freight', ccy, frtFcy, Math.round(frtFcy * rate * 100) / 100, `Freight from Shipment ${String(shp.shipmentNo)}`)
        }
        if (insFcy > 0) {
          pushCollected(`SHP-INS-${String(shp.shipmentNo)}`, String(shp.shipmentNo), 'Marine / Cargo Insurance', ccy, insFcy, Math.round(insFcy * rate * 100) / 100, `Insurance from Shipment ${String(shp.shipmentNo)}`)
        }
      }
      for (const cust of detail.customs) {
        const eno = String(cust.entryNo ?? '')
        const dno = String(cust.declarationNo ?? '')
        const sno = String(cust.shipmentNo ?? '')
        pushCollected(`CST-DUTY-${eno}`, sno, 'Customs Duty', 'ETB', 0, Number(cust.importDutyLcy ?? 0) || 0, `Import Duty (${dno})`)
        pushCollected(`CST-VAT-${eno}`, sno, 'Import VAT', 'ETB', 0, Number(cust.customsVatLcy ?? 0) || 0, `Import VAT (${dno})`)
        pushCollected(`CST-EXC-${eno}`, sno, 'Surtax / Withholding', 'ETB', 0, Number(cust.exciseSurtaxLcy ?? 0) || 0, `Excise / Surtax (${dno})`)
        pushCollected(`CST-WHT-${eno}`, sno, 'Surtax / Withholding', 'ETB', 0, Number(cust.withholdingTaxLcy ?? 0) || 0, `Withholding Tax (${dno})`)
        pushCollected(`CST-PORT-${eno}`, sno, 'Port & Handling Charge', 'ETB', 0, Number(cust.portHandlingLcy ?? 0) || 0, `Port & Handling (${dno})`)
        pushCollected(`CST-DEM-${eno}`, sno, 'Other Import Cost', 'ETB', 0, Number(cust.demurrageLcy ?? 0) || 0, `Demurrage / Storage (${dno})`)
      }
      for (const lc of detail.lcs) {
        const eno = String(lc.entryNo ?? '')
        pushCollected(`LC-CHG-${eno}`, '', 'Bank / LC Charges', 'ETB', 0, Number(lc.bankChargesLcy ?? 0) || 0, `Bank charges for LC ${String(lc.lcNo ?? eno)}`)
      }
      appendAudit(detail, store, 'Landed Cost', req.no, req.status, `Collected ${added} Import Cost Entries`, input.actorName, 'From Shipments, Customs & LC')
      break
    }
    case 'ALLOCATE_LANDED_COST': {
      const allocated = allocateLandedCostsAcrossLines(
        detail.lines.map((l) => ({ lineNo: l.lineNo, quantity: l.quantity, estimatedAmountFcy: l.estimatedAmountFcy })),
        detail.landedCosts.map((c) => ({
          amountLcy: Number(c.amountLcy ?? 0),
          allocationMethod: (String(c.allocationMethod ?? 'By Value') as (typeof ALLOC_METHODS)[number]),
          targetLineNo: Number(c.targetLineNo ?? 0) || undefined,
        })),
        req.exchangeRate,
      )
      for (const res of allocated) {
        const line = detail.lines.find((l) => l.lineNo === res.lineNo)
        if (line) {
          line.allocatedLandedLcy = res.allocatedLandedLcy
          line.finalUnitLandedLcy = res.finalUnitLandedLcy
        }
      }
      for (const cost of detail.landedCosts) cost.allocated = true
      req.status = 'Landed Cost Allocated'
      req.activeStageNote = 'Landed costs allocated across imported items'
      appendAudit(detail, store, 'Landed Cost', req.no, req.status, 'Allocated Landed Costs to Items', input.actorName, '')
      break
    }
    case 'RECORD_PAYMENT': {
      store.entrySeq += 1
      const bookingRate = Number(detail.purchaseOrders[0]?.exchangeRate ?? req.exchangeRate ?? 1) || 1
      const payRate = Number(p.paymentExchangeRate ?? bookingRate) || bookingRate
      const amtFcy = Number(p.amountFcy ?? 0) || 0
      const fxGainLossLcy = computeRealizedFxGainLoss(bookingRate, payRate, amtFcy)
      const stage = pickEnum(PAY_STAGES, p.paymentStage, 2)
      const pay = {
        entryNo: store.entrySeq,
        paymentStage: stage,
        paymentMethod: pickEnum(PAY_METHODS, p.paymentMethod, 0),
        bankAccountNo: String(p.bankAccountNo ?? '').trim(),
        bankTransactionRef: String(p.bankTransactionRef ?? '').trim(),
        currencyCode: String(p.currencyCode ?? req.currencyCode).trim().toUpperCase(),
        bookingExchangeRate: bookingRate,
        paymentExchangeRate: payRate,
        amountFcy: amtFcy,
        amountLcy: Math.round(amtFcy * payRate * 100) / 100,
        bankChargesLcy: Number(p.bankChargesLcy ?? 0) || 0,
        fxGainLossLcy,
        paymentDate: todayIso(),
        reconciled: true,
      }
      detail.payments.push(pay)
      if (detail.lcs[0]) {
        const lc = detail.lcs[0]
        lc.settledAmountFcy = Math.round(((Number(lc.settledAmountFcy ?? 0) || 0) + amtFcy) * 100) / 100
        lc.status = Number(lc.settledAmountFcy) >= Number(lc.amountFcy ?? 0) ? 'Settled' : 'Partially Utilized'
      }
      if (stage.includes('Final') || stage.includes('LC Settlement')) {
        req.status = 'Vendor Paid & Settled'
        req.activeStageNote = `Vendor payment settled (${pay.bankTransactionRef})`
      }
      appendAudit(detail, store, 'Payment', pay.bankTransactionRef || String(pay.entryNo), req.status, `Recorded Foreign Payment (${pay.currencyCode} ${amtFcy})`, input.actorName, '')
      break
    }
    case 'UPSERT_CLAIM_WARRANTY': {
      store.entrySeq += 1
      const claim = {
        entryNo: store.entrySeq,
        recordKind: Number(p.recordKind) === 1 ? 'Warranty & Installation' : 'Claim / Return / Debit Note',
        itemNo: String(p.itemNo ?? '').trim(),
        serialBatchNo: String(p.serialBatchNo ?? '').trim(),
        claimType: pickEnum(CLAIM_TYPES, p.claimType, 0),
        claimAmountFcy: Number(p.claimAmountFcy ?? 0) || 0,
        debitCreditNoteNo: String(p.debitCreditNoteNo ?? '').trim(),
        replacementRef: String(p.replacementRef ?? '').trim(),
        warrantyStartDate: String(p.warrantyStartDate ?? '').trim(),
        warrantyEndDate: String(p.warrantyEndDate ?? '').trim(),
        installationDate: String(p.installationDate ?? '').trim(),
        commissionedBy: String(p.commissionedBy ?? '').trim(),
        trainingCompleted: Boolean(p.trainingCompleted),
        afterSalesScore: Number(p.afterSalesScore ?? 0) || 0,
        status: pickEnum(CLAIM_STATUSES, p.status, 0),
        notes: String(p.notes ?? '').trim(),
      }
      detail.claims.push(claim)
      appendAudit(detail, store, 'Claim / Warranty', claim.debitCreditNoteNo || String(claim.entryNo), claim.status, `Recorded ${claim.recordKind}`, input.actorName, claim.notes)
      break
    }
    case 'CLOSE_FPR': {
      if (req.closed) throw Object.assign(new Error('FPR is already closed.'), { status: 422 })
      if (!detail.inspections.length) {
        throw Object.assign(new Error('Record at least one GRN & Technical Inspection before closing.'), { status: 422 })
      }
      const openClaim = detail.claims.find(
        (c) =>
          String(c.recordKind ?? '').includes('Claim') &&
          ['Open', 'Submitted to Supplier', 'Acknowledged'].includes(String(c.status ?? '')),
      )
      if (openClaim) {
        throw Object.assign(new Error(`Resolve open claim (${String(openClaim.claimType ?? '')}) before closing.`), { status: 422 })
      }
      if (detail.invoices.some((i) => i.threeWayMatchOk !== true)) {
        throw Object.assign(new Error('All 3-Way Invoice Matches must be verified before closing.'), { status: 422 })
      }
      if (detail.landedCosts.some((c) => c.allocated !== true)) {
        throw Object.assign(new Error('Allocate all Landed Costs before closing.'), { status: 422 })
      }
      if (!detail.payments.length) {
        throw Object.assign(new Error('Record at least one settled Foreign Payment before closing.'), { status: 422 })
      }
      req.closed = true
      req.closedDate = todayIso()
      req.status = 'Closed & Reconciled'
      req.activeStageNote = 'Closed & Reconciled (PO, GRN, Invoice, Landed Cost, Payment verified)'
      appendAudit(detail, store, 'Closing', req.no, req.status, 'Period-End Close & Reconciliation Completed', input.actorName, input.actionComment)
      break
    }
    default:
      throw Object.assign(new Error(`Unsupported Foreign Procurement action: ${action}`), { status: 400 })
  }

  writeStore(store)
  return detail
}
