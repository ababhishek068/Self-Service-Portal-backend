import {
  Building2,
  ClipboardCheck,
  FileText,
  Landmark,
  UserRound,
  type LucideIcon,
} from 'lucide-react'

/** Fired by the API client when the backend answers 403 MODULE_DISABLED. */
export const PORTAL_MODULES_CHANGED_EVENT = 'portal:modules-changed'

/**
 * Portal routes → SSP module feature keys (see backend src/portalModules.ts).
 * First match wins; a rule with several features stays open while any is on.
 * Routes without a rule are never toggled: Dashboard, Change Password,
 * Administration, HOD, CEO, and reports (including the gate pass log).
 */
const ROUTE_FEATURE_RULES: ReadonlyArray<{ path: string; features: string[]; exact?: boolean }> = [
  { path: '/hr/leave-request', features: ['hr.leave'] },
  { path: '/hr/leave-statement', features: ['hr.leaveStatement'] },
  { path: '/hr/attendance', features: ['hr.attendance'] },
  { path: '/hr/performance', features: ['hr.performance'] },
  { path: '/hr/training-request', features: ['hr.training'] },
  { path: '/hr/payslip', features: ['hr.payslip'] },
  { path: '/hr/salary-advance', features: ['hr.salaryAdvance'] },
  { path: '/hr/medical-claim', features: ['hr.medicalClaim'] },
  // The list page also tracks Emergency Staff Loan requests.
  { path: '/hr/request-letters', exact: true, features: ['hr.requestLetters', 'hr.emergencyStaffLoan'] },
  { path: '/hr/request-letters/emergency-staff-loan', features: ['hr.emergencyStaffLoan'] },
  { path: '/hr/request-letters', features: ['hr.requestLetters'] },
  { path: '/hr/document-requisition', features: ['hr.requestLetters'] },
  { path: '/hr/employee-exit', features: ['hr.employeeExit'] },
  { path: '/finance/imprest-surrender', features: ['finance.imprestSurrender'] },
  { path: '/finance/imprest', features: ['finance.imprest'] },
  { path: '/finance/staff-claim', features: ['finance.staffClaims'] },
  { path: '/finance/petty-cash-replenishment', features: ['finance.pettyCashRequest'] },
  { path: '/finance/petty-cash', features: ['finance.pettyCash'] },
  { path: '/facility/gate-pass', features: ['general.gatePass'] },
  { path: '/facility/transport-request', features: ['general.transport'] },
  { path: '/facility/fuel-request', features: ['general.fuel'] },
  { path: '/facility/maintenance-request', features: ['general.maintenance'] },
  { path: '/facility/work-tickets', features: ['general.workTickets'] },
  { path: '/facility/asset-transfer', features: ['general.assetTransfer'] },
  { path: '/facility/vehicle-transfer', features: ['general.assetTransfer'] },
  { path: '/facility/purchase-requisition', features: ['store.purchaseRequisition'] },
  { path: '/facility/store-requisition', features: ['store.storeRequisition'] },
  { path: '/facility/procurement-plan', features: ['store.procurementPlan'] },
  { path: '/facility/transfer-order', features: ['store.transferOrder'] },
  { path: '/profile', features: ['profile.employeeProfile'] },
  { path: '/downloads', features: ['profile.documentDownloads'] },
  { path: '/approvals', features: ['approvals.queue'] },
]

export function featuresForPath(pathname: string): string[] | null {
  const path = pathname.replace(/\/+$/, '') || '/'
  const rule = ROUTE_FEATURE_RULES.find((candidate) =>
    candidate.exact ? path === candidate.path : path === candidate.path || path.startsWith(`${candidate.path}/`),
  )
  return rule ? rule.features : null
}

/** Feature that controls each HR service-letter type on the request form. */
export function letterTypeFeature(letterType: string) {
  return letterType === 'emergency-staff-loan' ? 'hr.emergencyStaffLoan' : 'hr.requestLetters'
}

export const portalModuleIcons: Record<string, LucideIcon> = {
  hr: FileText,
  finance: Landmark,
  facilities: Building2,
  profile: UserRound,
  approvals: ClipboardCheck,
}
