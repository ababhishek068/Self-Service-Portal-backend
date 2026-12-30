import {
  Building2,
  ClipboardCheck,
  CloudDownload,
  DoorOpen,
  FileText,
  Headphones,
  Landmark,
  ShoppingCart,
  Ticket,
  UserRound,
  type LucideIcon,
} from 'lucide-react'

/** Fired by the API client when the backend answers 403 MODULE_DISABLED. */
export const PORTAL_MODULES_CHANGED_EVENT = 'portal:modules-changed'

const GATE_PASS_FEATURES = [
  'gatePass.storeIssue',
  'gatePass.transferOrder',
  'gatePass.assetTransfer',
  'gatePass.maintenance',
]

/**
 * Portal routes → ESSP module feature keys (see backend src/portalModules.ts).
 * First match wins; a rule with several features stays open while any is on.
 * Routes without a rule are never switched off: Dashboard, Change Password,
 * Administration, HOD and CEO functions, and reports (including the gate pass log).
 */
const ROUTE_FEATURE_RULES: ReadonlyArray<{ path: string; features: string[] }> = [
  { path: '/hr/leave-request', features: ['hr.leave'] },
  { path: '/hr/leave-statement', features: ['hr.leaveStatement'] },
  { path: '/hr/leave-planner', features: ['hr.leavePlanner'] },
  { path: '/hr/attendance', features: ['hr.attendance'] },
  { path: '/hr/payslip', features: ['hr.payslip'] },
  { path: '/hr/performance', features: ['hr.performance'] },
  { path: '/hr/training-request', features: ['hr.training'] },
  { path: '/hr/salary-advance', features: ['hr.salaryAdvance'] },
  { path: '/hr/overtime-work-request', features: ['hr.overtime'] },
  { path: '/hr/overtime-request', features: ['hr.overtimePayment'] },
  { path: '/hr/employee-exit', features: ['hr.employeeExit'] },
  { path: '/hr/request-letters', features: ['hr.requestLetters'] },
  { path: '/finance/advance-request', features: ['finance.advance'] },
  { path: '/finance/advance-settlement', features: ['finance.advanceSettlement'] },
  { path: '/finance/staff-claim', features: ['finance.staffClaims'] },
  { path: '/finance/medical-claim', features: ['finance.medicalClaim'] },
  { path: '/finance/payment-voucher', features: ['finance.paymentVouchers'] },
  { path: '/finance/coo-payment-approvals', features: ['finance.paymentVouchers'] },
  { path: '/facility/service-facility-request', features: ['operations.serviceFacility'] },
  { path: '/facility/store-requisition', features: ['operations.storeRequisition'] },
  { path: '/facility/fuel-request', features: ['operations.fuel'] },
  { path: '/facility/maintenance-request', features: ['operations.maintenance'] },
  { path: '/facility/local-purchase-request', features: ['procurement.localPurchase'] },
  { path: '/facility/foreign-purchase-request', features: ['procurement.foreignPurchase'] },
  { path: '/facility/work-tickets', features: ['orders.workTickets'] },
  { path: '/facility/transfer-order', features: ['orders.transferOrders'] },
  { path: '/facility/vehicle-transfer', features: ['orders.assetTransfer'] },
  { path: '/facility/gate-pass/storeissue', features: ['gatePass.storeIssue'] },
  { path: '/facility/gate-pass/transferorder', features: ['gatePass.transferOrder'] },
  { path: '/facility/gate-pass/assettransfer', features: ['gatePass.assetTransfer'] },
  { path: '/facility/gate-pass/maintenance', features: ['gatePass.maintenance'] },
  { path: '/facility/gate-pass', features: GATE_PASS_FEATURES },
  { path: '/downloads', features: ['resources.policies'] },
  { path: '/ict/helpdesk', features: ['ict.helpdesk'] },
  { path: '/approvals', features: ['approvals.queue'] },
  { path: '/profile', features: ['profile.employeeProfile'] },
]

export function featuresForPath(pathname: string): string[] | null {
  const path = (pathname.split('?')[0] ?? '').replace(/\/+$/, '').toLowerCase() || '/'
  const rule = ROUTE_FEATURE_RULES.find(
    (candidate) => path === candidate.path || path.startsWith(`${candidate.path}/`),
  )
  return rule ? rule.features : null
}

export const portalModuleIcons: Record<string, LucideIcon> = {
  hr: FileText,
  finance: Landmark,
  operations: Building2,
  procurement: ShoppingCart,
  orders: Ticket,
  gatePass: DoorOpen,
  resources: CloudDownload,
  ict: Headphones,
  approvals: ClipboardCheck,
  profile: UserRound,
}
