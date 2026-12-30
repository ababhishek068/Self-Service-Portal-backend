import type { PortalRole } from '@/config/roles'

export const requestStatuses = [
  'Draft',
  'Pending Approval',
  'Approved',
  'Rejected',
  'Cancelled',
  'Posted',
  // Sent back by an approver for correction (BC: a rejection with a [RETURNED] comment).
  'Returned',
] as const

/** An approver's decision in My Approvals; Returned is Send Back for Correction. */
export type ApprovalDecision = 'Approved' | 'Rejected' | 'Returned'

export type RequestStatus = (typeof requestStatuses)[number]

export type BadgeStatus =
  | RequestStatus
  | 'Pass'
  | 'Fail'
  | 'Pending'
  | 'Open'
  | 'Synced'
  | 'Error'
  | 'Waiting'

export interface BusinessCentralEntity {
  id: string
  systemId?: string
  number?: string
  etag?: string
  lastModifiedDateTime?: string
}

export interface Employee extends BusinessCentralEntity {
  employeeNo: string
  displayName: string
  email: string
  departmentCode: string
  departmentName: string
  branchCode: string
  branchName: string
  jobTitle: string
  jobGrade: string
  placeOfDuty: string
  accountNumber: string
  managerEmployeeNo: string
  leaveBalance: number
  responsibleCenter: string
  permissionDepartments: string[]
  monthlySalaryBase?: number
  gender?: string
  phoneNumber?: string
  /** Normalized RBAC roles resolved from the backend on login. */
  roles: PortalRole[]
  /** True when the employee can view the CEO function group (master roll, etc.) */
  isCEO?: boolean
  /** True when the employee leads a department (HOD function group). */
  isHOD?: boolean
  /** True when the employee can approve documents, including staff managers with direct reports. */
  canApprove?: boolean
  /** Business Central User ID (matches Approval Entry ApproverID). */
  userID?: string
  /** True when the user signed in with an initial password and must set their own password. */
  mustChangePassword?: boolean
}

export interface Attachment {
  id: string
  fileName: string
  fileType: string
  size: number
  progress: number
  uploadedAt: string
  description?: string
  attachedBy?: string
  contentBase64?: string
}

export interface AttachmentAuditEntry {
  id: string
  tableId: number
  docNo: string
  lineNo?: number
  attachmentId?: string
  action: 'Uploaded' | 'Replaced' | 'Deleted'
  fileName: string
  replacedFileName?: string
  description: string
  actorEmployeeNo: string
  actorName: string
  actorUserId: string
  timestamp: string
}

export interface ApprovalStep {
  id: string
  actorEmployeeNo: string
  actorName: string
  role: 'Maker' | 'Checker' | 'Finance' | 'Facility' | 'HR' | 'System'
  status: RequestStatus | 'Submitted' | 'Waiting' | 'Resubmitted'
  timestamp: string
  note?: string
  sequenceNo?: number
  /** Round of a request sent again after a send back (0 is the first submission). */
  round?: number
  /** On a Resubmitted step: what the requester corrected. */
  changes?: string[]
}

export interface AuditTrailEntry {
  id: string
  actorEmployeeNo: string
  actorName: string
  action: string
  timestamp: string
  comment?: string
}

export interface SourceDocument {
  documentNo: string
  externalDocumentNo?: string
  erpEntity: string
  erpId?: string
}

export interface BaseRequest extends BusinessCentralEntity {
  requestNo: string
  requestType: PortalModuleKey
  title: string
  status: RequestStatus
  makerEmployeeNo: string
  makerName: string
  departmentCode: string
  departmentName: string
  responsibleCenter: string
  amount: number
  sourceDocument: SourceDocument
  createdAt: string
  submittedAt?: string
  approverEmployeeNo?: string
  approverName?: string
  auditTrail: AuditTrailEntry[]
  approvalSteps: ApprovalStep[]
  /** Every round of a request that was sent back and sent again, in order (absent with one round). */
  approvalTrail?: ApprovalStep[]
  /** Approval detail: how long the approver's comment may be (BC 1.0.3.581 keeps 200 characters). */
  approvalComment?: { max: number; sendBackMax: number }
  attachments: Attachment[]
  /** Chronological audit trail of Uploaded / Replaced / Deleted attachment events. */
  attachmentHistory?: AttachmentAuditEntry[]
  /** Explicit server-side delete permission (false on LPRs linked to an approved Store Request). */
  canDelete?: boolean
  /** Raw form payload retained for list filtering and ERP replay. */
  payload?: Record<string, unknown>
}

export interface ImprestLine {
  id: string
  expenseType: string
  description: string
  amount: number
}

export interface ImprestRequest extends BaseRequest {
  requestType: 'imprest'
  requisitionDate: string
  startDate: string
  returnDate: string
  durationDays: number
  placeOfDuty: string
  employeeAccountNumber: string
  jobGrade: string
  lines: ImprestLine[]
  outstandingBalance: number
}

export interface StaffClaimRequest extends BaseRequest {
  requestType: 'staffClaim'
  claimType: 'Per Diem & Accommodation' | 'Medical' | 'Other'
  hospitalCategory?: string
  coveragePercent?: number
  grossAmount: number
  netAmount: number
}

export interface PettyCashRequest extends BaseRequest {
  requestType: 'pettyCash'
  activity: 'Request' | 'Petty Cash Replenishment' | 'Petty Cash Settlement'
  limitAmount: number
  settlementAmount?: number
}

export interface StoreRequisitionLine {
  id: string
  itemCode: string
  description: string
  quantity: number
  uom: string
  availableStock: number
  isFixedAsset: boolean
  faTagNumber?: string
}

export interface StoreRequisition extends BaseRequest {
  requestType: 'storeRequisition'
  lines: StoreRequisitionLine[]
  budgetAvailable: number
}

export interface PurchaseRequisitionLine {
  id: string
  itemType: 'Item' | 'Service' | 'Fixed Asset'
  quantity: number
  uom: string
  description: string
  brand?: string
  standard?: string
  specification?: string
  stake?: string
  amount: number
}

export interface PurchaseRequisition extends BaseRequest {
  requestType: 'purchaseRequisition'
  lines: PurchaseRequisitionLine[]
  duplicateCheckedAt?: string
}

export interface GatePassRequest extends BaseRequest {
  requestType: 'gatePass'
  gatePassType: 'Returnable' | 'Non-Returnable'
  assetTagNumber?: string
  returnDate?: string
  destination: string
}

export interface LeaveRequest extends BaseRequest {
  requestType: 'leave'
  leaveType: 'Annual' | 'Sick' | 'Maternity' | 'Paternity' | 'Leave Without Pay'
  startDate: string
  endDate: string
  days: number
  balanceBefore: number
  payrollLinked: boolean
  postponement?: {
    newStartDate: string
    newEndDate: string
    reason: string
  }
}

export interface GenericRequest extends BaseRequest {
  requestType: PortalModuleKey
  payload: Record<string, unknown>
}

export type PortalRequest =
  | ImprestRequest
  | StaffClaimRequest
  | PettyCashRequest
  | StoreRequisition
  | PurchaseRequisition
  | GatePassRequest
  | LeaveRequest
  | GenericRequest

export interface ApprovalQueueItem {
  id: string
  requestNo: string
  module: string
  /** The document kind when it differs from the module's (Medical Claim, Payment Voucher; BC 1.0.3.648). */
  label?: string
  title: string
  makerEmployeeNo: string
  makerName: string
  amount: number
  status: RequestStatus
  submittedAt: string
  approverEmployeeNo: string
  sourceDocumentNo: string
}

export interface ODataCollection<T> {
  '@odata.context'?: string
  value: T[]
}

export interface ODataError {
  code?: string
  message?: string
  details?: Array<{ code?: string; message?: string }>
}

export type PortalModuleKey =
  | 'imprest'
  | 'imprestSurrender'
  | 'staffClaim'
  | 'pettyCash'
  | 'pettyCashReplenishment'
  | 'storeRequisition'
  | 'purchaseRequisition'
  | 'fuelRequest'
  | 'transport'
  | 'maintenance'
  | 'transferOrder'
  | 'vehicleTransfer'
  | 'gatePass'
  | 'leave'
  | 'overtime'
  | 'overtimeWork'
  | 'overtimePayment'
  | 'travel'
  | 'salaryAdvance'
  | 'training'
  | 'documentRequisition'
  | 'employeeExit'
  | 'hrServiceLetter'
  | 'profileChange'
