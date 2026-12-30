import type { LocalPurchaseRole } from './localPurchaseFlow.js'

export type ForeignProcActionCode =
  | 'CREATE_FPR'
  | 'CREATE_FPR_FROM_STORE'
  | 'CREATE_FPR_FROM_LPR'
  | 'UPSERT_VENDOR'
  | 'ADD_LINE'
  | 'SUBMIT_FPR'
  | 'APPROVE_OPS'
  | 'VERIFY_BUDGET_FINANCE'
  | 'APPROVE_FAD'
  | 'RETURN_FPR'
  | 'REJECT_FPR'
  | 'CANCEL_FPR'
  | 'DELETE_FPR'
  | 'ISSUE_RFQ'
  | 'UPSERT_QUOTE'
  | 'SELECT_WINNER'
  | 'CREATE_PO'
  | 'AMEND_PO'
  | 'APPROVE_PO_FINANCE'
  | 'APPROVE_PO_FAD'
  | 'APPROVE_PO_CEO'
  | 'UPSERT_LC'
  | 'UPSERT_PERMIT'
  | 'UPSERT_SHIPMENT'
  | 'UPSERT_CUSTOMS'
  | 'RECORD_GRN_INSPECTION'
  | 'RECORD_INVOICE_MATCH'
  | 'ADD_LANDED_COST'
  | 'COLLECT_IMPORT_COSTS'
  | 'ALLOCATE_LANDED_COST'
  | 'RECORD_PAYMENT'
  | 'UPSERT_CLAIM_WARRANTY'
  | 'CLOSE_FPR'

const PROCUREMENT_ROLES: LocalPurchaseRole[] = ['procurement', 'projectProcurement']
const ALL_STAFF_REQUESTER: LocalPurchaseRole[] = [
  'operations',
  'storeManager',
  'procurement',
  'projectProcurement',
  'operationsManager',
  'finance',
  'financeChecker',
  'fad',
  'technical',
  'ceo',
  'auditor',
]

export const FOREIGN_PROCUREMENT_ACTIONS: Record<
  ForeignProcActionCode,
  {
    label: string
    roles: LocalPurchaseRole[]
    commentRequired?: boolean
  }
> = {
  CREATE_FPR: { label: 'Create Foreign Purchase Request', roles: ALL_STAFF_REQUESTER },
  CREATE_FPR_FROM_STORE: {
    label: 'Create FPR from Store Requisition',
    roles: ['storeManager', 'operations', ...PROCUREMENT_ROLES],
  },
  CREATE_FPR_FROM_LPR: {
    label: 'Create FPR from Approved Local PR',
    roles: [...PROCUREMENT_ROLES, 'operations', 'operationsManager', 'fad'],
  },
  UPSERT_VENDOR: {
    label: 'Manage Foreign Vendor Profile',
    roles: [...PROCUREMENT_ROLES, 'operationsManager', 'fad'],
  },
  ADD_LINE: { label: 'Add Import Item Line', roles: ALL_STAFF_REQUESTER },
  SUBMIT_FPR: { label: 'Submit FPR for Operations Review', roles: ALL_STAFF_REQUESTER },
  APPROVE_OPS: { label: 'Approve FPR (Operations Manager)', roles: ['operationsManager'] },
  VERIFY_BUDGET_FINANCE: {
    label: 'Verify Budget & Approve (Finance)',
    roles: ['financeChecker', 'finance'],
  },
  APPROVE_FAD: { label: 'Approve FPR (FAD)', roles: ['fad'] },
  RETURN_FPR: {
    label: 'Return FPR for Revision',
    roles: ['operationsManager', 'financeChecker', 'finance', 'fad'],
    commentRequired: true,
  },
  REJECT_FPR: {
    label: 'Reject FPR',
    roles: ['operationsManager', 'financeChecker', 'finance', 'fad'],
    commentRequired: true,
  },
  CANCEL_FPR: {
    label: 'Cancel FPR',
    roles: [...PROCUREMENT_ROLES, 'operationsManager', 'fad', 'ceo', 'operations', 'storeManager', 'finance', 'financeChecker'],
    commentRequired: true,
  },
  DELETE_FPR: {
    label: 'Delete Draft FPR',
    roles: ALL_STAFF_REQUESTER,
  },
  ISSUE_RFQ: { label: 'Issue Foreign RFQ', roles: PROCUREMENT_ROLES },
  UPSERT_QUOTE: { label: 'Register Proforma / Quote & Eval', roles: [...PROCUREMENT_ROLES, 'technical'] },
  SELECT_WINNER: {
    label: 'Select Winning Foreign Supplier (FAD)',
    roles: ['fad', 'operationsManager', ...PROCUREMENT_ROLES],
    commentRequired: true,
  },
  CREATE_PO: { label: 'Create Import Purchase Order', roles: PROCUREMENT_ROLES },
  AMEND_PO: {
    label: 'Amend Import Purchase Order',
    roles: PROCUREMENT_ROLES,
    commentRequired: true,
  },
  APPROVE_PO_FINANCE: {
    label: 'Verify Funds & Commit FX (Finance)',
    roles: ['financeChecker', 'finance'],
  },
  APPROVE_PO_FAD: { label: 'Approve Import PO (FAD)', roles: ['fad'] },
  APPROVE_PO_CEO: { label: 'Approve High-Value Import PO (CEO)', roles: ['ceo'] },
  UPSERT_LC: {
    label: 'Manage LC / Bank Guarantee',
    roles: ['financeChecker', 'finance', 'cashier', 'fad', ...PROCUREMENT_ROLES],
  },
  UPSERT_PERMIT: {
    label: 'Manage Import Permit / Regulatory',
    roles: [...PROCUREMENT_ROLES, 'technical', 'operationsManager'],
  },
  UPSERT_SHIPMENT: {
    label: 'Manage Freight & Shipment Tracking',
    roles: [...PROCUREMENT_ROLES, 'operations', 'storeManager'],
  },
  UPSERT_CUSTOMS: {
    label: 'Manage Customs Clearance & Duty',
    roles: [...PROCUREMENT_ROLES, 'operations', 'financeChecker', 'finance'],
  },
  RECORD_GRN_INSPECTION: {
    label: 'Record Port/Warehouse GRN & Inspection',
    roles: ['operations', 'storeManager', 'technical'],
  },
  RECORD_INVOICE_MATCH: {
    label: 'Record Foreign Invoice & 3-Way Match',
    roles: [...PROCUREMENT_ROLES, 'financeChecker', 'finance'],
  },
  ADD_LANDED_COST: {
    label: 'Add Import Cost Entry',
    roles: ['financeChecker', 'finance', ...PROCUREMENT_ROLES],
  },
  COLLECT_IMPORT_COSTS: {
    label: 'Collect Costs from Shipments & Customs',
    roles: ['financeChecker', 'finance', ...PROCUREMENT_ROLES],
  },
  ALLOCATE_LANDED_COST: {
    label: 'Allocate Landed Costs to Items',
    roles: ['financeChecker', 'finance', 'fad'],
  },
  RECORD_PAYMENT: {
    label: 'Record Foreign Payment & FX Gain/Loss',
    roles: ['financeChecker', 'finance', 'cashier', 'fad'],
  },
  UPSERT_CLAIM_WARRANTY: {
    label: 'Record Claim / Debit Note / Warranty',
    roles: [...PROCUREMENT_ROLES, 'operations', 'storeManager', 'technical'],
  },
  CLOSE_FPR: {
    label: 'Verify Reconciliation & Close FPR',
    roles: ['financeChecker', 'fad', 'auditor'],
  },
}

export function assertForeignProcActionAllowed(
  roles: LocalPurchaseRole[],
  actionCode: string,
  comment = '',
  hasProcurementAccess = false,
): ForeignProcActionCode {
  const code = actionCode.trim().toUpperCase() as ForeignProcActionCode
  const rule = FOREIGN_PROCUREMENT_ACTIONS[code]
  if (!rule) {
    throw Object.assign(new Error(`Unsupported Foreign Procurement action: ${actionCode}`), {
      status: 400,
      code: 'FOREIGN_PROC_INVALID_ACTION',
    })
  }
  const hasRole =
    roles.some((r) => rule.roles.includes(r)) ||
    (hasProcurementAccess && rule.roles === ALL_STAFF_REQUESTER)
  if (!hasRole) {
    throw Object.assign(
      new Error(`Your role does not permit "${rule.label}".`),
      { status: 403, code: 'FOREIGN_PROC_FORBIDDEN' },
    )
  }
  if (rule.commentRequired && !comment.trim()) {
    throw Object.assign(
      new Error(`A comment / reason is required for "${rule.label}".`),
      { status: 422, code: 'FOREIGN_PROC_COMMENT_REQUIRED' },
    )
  }
  return code
}

export function computeWeightedQuoteScore(technicalScore: number, commercialScore: number): number {
  const t = Number.isFinite(technicalScore) ? technicalScore : 0
  const c = Number.isFinite(commercialScore) ? commercialScore : 0
  return Math.round((t * 0.5 + c * 0.5) * 100) / 100
}

export function computeThreeWayMatch(input: {
  poAmountFcy: number
  grnAmountFcy: number
  invoiceAmountFcy: number
  qtyVariance?: number
}) {
  const po = Number(input.poAmountFcy || 0)
  const grn = Number(input.grnAmountFcy || 0)
  const inv = Number(input.invoiceAmountFcy || 0)
  const qtyVariance = Number(input.qtyVariance || 0)
  const priceVarianceFcy = Math.round((inv - po) * 100) / 100
  const threeWayMatchOk =
    Math.abs(qtyVariance) <= 0.01 &&
    Math.abs(inv - grn) <= 0.05 &&
    Math.abs(priceVarianceFcy) <= 0.05
  return { priceVarianceFcy, qtyVariance, threeWayMatchOk }
}

export function computeRealizedFxGainLoss(
  bookingRate: number,
  paymentRate: number,
  amountFcy: number,
): number {
  const b = bookingRate > 0 ? bookingRate : 1
  const p = paymentRate > 0 ? paymentRate : b
  const a = Number(amountFcy || 0)
  return Math.round((b - p) * a * 100) / 100
}

export type LandedCostLineInput = {
  lineNo: number
  quantity: number
  estimatedAmountFcy: number
  weight?: number
}

export type LandedCostEntryInput = {
  amountLcy: number
  allocationMethod: 'By Value' | 'By Quantity' | 'By Weight' | 'Equal'
  targetLineNo?: number
}

export function allocateLandedCostsAcrossLines(
  lines: LandedCostLineInput[],
  costs: LandedCostEntryInput[],
  exchangeRate: number,
): Array<{ lineNo: number; allocatedLandedLcy: number; finalUnitLandedLcy: number }> {
  const rate = exchangeRate > 0 ? exchangeRate : 1
  const allocMap = new Map<number, number>(lines.map((l) => [l.lineNo, 0]))
  for (const cost of costs) {
    const pool = Number(cost.amountLcy || 0)
    if (pool === 0 || lines.length === 0) continue
    if (cost.targetLineNo && allocMap.has(cost.targetLineNo)) {
      allocMap.set(cost.targetLineNo, Math.round(((allocMap.get(cost.targetLineNo) ?? 0) + pool) * 100) / 100)
      continue
    }
    const method = cost.allocationMethod
    const totalBase = lines.reduce((sum, l) => {
      if (method === 'By Quantity') return sum + Math.max(0, l.quantity)
      if (method === 'By Weight') return sum + Math.max(0, l.weight ?? l.quantity)
      if (method === 'Equal') return sum + 1
      return sum + Math.max(0, l.estimatedAmountFcy)
    }, 0)
    for (const line of lines) {
      const share =
        method === 'By Quantity'
          ? Math.max(0, line.quantity)
          : method === 'By Weight'
            ? Math.max(0, line.weight ?? line.quantity)
            : method === 'Equal'
              ? 1
              : Math.max(0, line.estimatedAmountFcy)
      const part =
        totalBase > 0
          ? Math.round((share / totalBase) * pool * 100) / 100
          : Math.round((pool / lines.length) * 100) / 100
      allocMap.set(line.lineNo, Math.round(((allocMap.get(line.lineNo) ?? 0) + part) * 100) / 100)
    }
  }
  return lines.map((line) => {
    const allocatedLandedLcy = allocMap.get(line.lineNo) ?? 0
    const baseLcy = Math.round(line.estimatedAmountFcy * rate * 100) / 100
    const finalUnitLandedLcy =
      line.quantity > 0 ? Math.round(((baseLcy + allocatedLandedLcy) / line.quantity) * 10000) / 10000 : 0
    return { lineNo: line.lineNo, allocatedLandedLcy, finalUnitLandedLcy }
  })
}

const COMMERCIAL_AND_GOVERNANCE_ROLES: LocalPurchaseRole[] = [
  'procurement',
  'projectProcurement',
  'operationsManager',
  'finance',
  'financeChecker',
  'cashier',
  'fad',
  'ceo',
  'auditor',
]

export function isTechnicalOnlyForeignViewer(roles: LocalPurchaseRole[]): boolean {
  return roles.includes('technical') && !roles.some((r) => COMMERCIAL_AND_GOVERNANCE_ROLES.includes(r))
}

export function redactForeignDetailForRole(
  detail: Record<string, unknown>,
  roles: LocalPurchaseRole[],
): Record<string, unknown> {
  if (!isTechnicalOnlyForeignViewer(roles)) return detail
  const quotes = Array.isArray(detail.quotes)
    ? (detail.quotes as Array<Record<string, unknown>>).map((q) => ({
        ...q,
        fobAmountFcy: 0,
        freightAmountFcy: 0,
        insuranceAmountFcy: 0,
        totalAmountFcy: 0,
        totalAmountLcy: 0,
        commercialScore: 0,
        commercialRedacted: true,
      }))
    : []
  return {
    ...detail,
    quotes,
    purchaseOrders: [],
    payments: [],
    landedCosts: [],
    invoices: [],
    technicalRedacted: true,
  }
}

export function foreignProcNextActionsForStatus(
  status: string,
  roles: LocalPurchaseRole[],
  opts?: { highValueEscalated?: boolean; ceoApprovedBy?: string; closed?: boolean; hasRfqOrPo?: boolean },
): Array<{ actionCode: ForeignProcActionCode; label: string; commentRequired?: boolean }> {
  if (opts?.closed) return []
  const s = status.trim().toLowerCase()
  if (s.includes('closed')) return []
  if (s === 'cancelled' || s === 'rejected') {
    if (opts?.hasRfqOrPo) return []
    return roles.some((r) => FOREIGN_PROCUREMENT_ACTIONS.DELETE_FPR.roles.includes(r))
      ? [{ actionCode: 'DELETE_FPR', label: FOREIGN_PROCUREMENT_ACTIONS.DELETE_FPR.label }]
      : []
  }
  const candidates: ForeignProcActionCode[] = []
  if (s === 'draft' || s.includes('returned')) {
    candidates.push('ADD_LINE', 'SUBMIT_FPR', 'CANCEL_FPR')
    if (!opts?.hasRfqOrPo) candidates.push('DELETE_FPR')
  } else if (s.includes('pending ops')) {
    candidates.push('APPROVE_OPS', 'RETURN_FPR', 'REJECT_FPR', 'CANCEL_FPR')
  } else if (s.includes('pending finance')) {
    candidates.push('VERIFY_BUDGET_FINANCE', 'RETURN_FPR', 'REJECT_FPR', 'CANCEL_FPR')
  } else if (s.includes('pending fad')) {
    candidates.push('APPROVE_FAD', 'RETURN_FPR', 'REJECT_FPR', 'CANCEL_FPR')
  } else if (s === 'approved') {
    candidates.push('ISSUE_RFQ', 'REJECT_FPR', 'CANCEL_FPR')
  } else if (s.includes('rfq open')) {
    candidates.push('UPSERT_QUOTE', 'SELECT_WINNER', 'REJECT_FPR', 'CANCEL_FPR')
  } else if (s.includes('evaluation')) {
    candidates.push('UPSERT_QUOTE', 'SELECT_WINNER', 'CREATE_PO', 'REJECT_FPR', 'CANCEL_FPR')
  } else if (s.includes('po created')) {
    candidates.push('AMEND_PO', 'APPROVE_PO_FINANCE', 'APPROVE_PO_FAD', 'REJECT_FPR')
    if (opts?.highValueEscalated && !opts?.ceoApprovedBy) {
      candidates.push('APPROVE_PO_CEO')
    }
    candidates.push('CANCEL_FPR')
  } else if (
    s.includes('po & fx approved') ||
    s.includes('po approved') ||
    s.includes('lc') ||
    s.includes('permit') ||
    s.includes('transit') ||
    s.includes('customs') ||
    s.includes('received') ||
    s.includes('inspected') ||
    s.includes('invoiced') ||
    s.includes('landed') ||
    s.includes('paid')
  ) {
    candidates.push(
      'AMEND_PO',
      'UPSERT_LC',
      'UPSERT_PERMIT',
      'UPSERT_SHIPMENT',
      'UPSERT_CUSTOMS',
      'RECORD_GRN_INSPECTION',
      'RECORD_INVOICE_MATCH',
      'ADD_LANDED_COST',
      'COLLECT_IMPORT_COSTS',
      'ALLOCATE_LANDED_COST',
      'RECORD_PAYMENT',
      'UPSERT_CLAIM_WARRANTY',
      'CLOSE_FPR',
      'CANCEL_FPR',
    )
  }
  return candidates
    .filter((code) => roles.some((r) => FOREIGN_PROCUREMENT_ACTIONS[code].roles.includes(r)))
    .map((code) => ({
      actionCode: code,
      label: FOREIGN_PROCUREMENT_ACTIONS[code].label,
      commentRequired: FOREIGN_PROCUREMENT_ACTIONS[code].commentRequired,
    }))
}
