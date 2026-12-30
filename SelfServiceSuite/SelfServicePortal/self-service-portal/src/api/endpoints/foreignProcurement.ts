import { authDelete, authGet, authHttp, authPost } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'
import { saveBlobAs } from '@/api/endpoints/requestEndpoint'
import type { Attachment, AttachmentAuditEntry } from '@/types/erp.types'

export interface ForeignNextAction {
  actionCode: string
  label: string
  commentRequired?: boolean
}

export interface ForeignVendor {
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

export interface ForeignFprSummary {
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
  ceoApprovedBy?: string
  ceoApprovedDate?: string
  highValueEscalated?: boolean
  closed: boolean
  allowedActions?: ForeignNextAction[]
}

export interface ForeignAlert {
  kind: string
  fprNo: string
  refNo: string
  dueDate: string
  message: string
}

export interface ForeignWorkspaceResponse {
  source: 'bc' | 'portal-store'
  roles: string[]
  isTechnicalOnly?: boolean
  setup?: {
    autoCreateBcVendorCard?: boolean
    autoCreateBcPurchaseOrder?: boolean
    enforceSegregationOfDuties?: boolean
    lcExpiryAlertDays?: number
    permitExpiryAlertDays?: number
    highValueThresholdLcy?: number
  } | null
  requests: ForeignFprSummary[]
  vendors: ForeignVendor[]
  alerts: ForeignAlert[]
  approvedStoreReqs: Array<{ no: string; purpose: string; store: string; requiredDate: string }>
  approvedLocalPrs?: Array<{ no: string; description: string; departmentCode: string; requiredDate: string }>
  bcVendors: Array<{ vendorNo: string; vendorName: string; countryCode: string; currencyCode: string }>
  projects: Array<{ code: string; name?: string; description?: string }>
}

export interface ForeignFprDetailResponse {
  source: 'bc' | 'portal-store'
  roles: string[]
  isTechnicalOnly?: boolean
  technicalRedacted?: boolean
  request: ForeignFprSummary
  allowedActions: ForeignNextAction[]
  lines: Array<Record<string, unknown>>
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
  attachments: Attachment[]
  attachmentHistory: AttachmentAuditEntry[]
}

export interface ForeignReportsResponse {
  summary: {
    totalRequests: number
    openPosCount: number
    pendingClosingCount: number
    totalCommittedLcy: number
    totalCustomsDutyVatLcy: number
    totalLandedCostLcy: number
    totalPaidFcy: number
    totalPaidLcy: number
    totalFxGainLossLcy: number
  }
  vendors: ForeignVendor[]
  alerts: ForeignAlert[]
  reconciliationRows: Array<Record<string, unknown>>
}

export async function getForeignWorkspace() {
  requireAuthApiUrl()
  return authGet<ForeignWorkspaceResponse>('/api/foreign-procurement/workspace')
}

export async function getForeignDetail(fprNo: string) {
  requireAuthApiUrl()
  return authGet<ForeignFprDetailResponse>(`/api/foreign-procurement/requests/${encodeURIComponent(fprNo)}`)
}

export async function createForeignFpr(payload: Record<string, unknown>) {
  requireAuthApiUrl()
  return authPost<{ ok: boolean; fprNo?: string; detail?: ForeignFprDetailResponse }>(
    '/api/foreign-procurement/requests',
    payload,
  )
}

export async function runForeignAction(
  fprNo: string,
  actionCode: string,
  payload: Record<string, unknown> = {},
  actionComment = '',
) {
  requireAuthApiUrl()
  return authPost<Record<string, unknown>>(
    `/api/foreign-procurement/requests/${encodeURIComponent(fprNo)}/action`,
    { actionCode, actionComment, payload },
  )
}

export async function upsertForeignVendor(vendor: Record<string, unknown>) {
  requireAuthApiUrl()
  return authPost<{ ok: boolean; vendor?: ForeignVendor }>('/api/foreign-procurement/vendors', vendor)
}

export async function uploadForeignAttachment(
  fprNo: string,
  attachment: { fileName: string; contentBase64: string; description: string },
) {
  requireAuthApiUrl()
  return authPost<{ attachments: Attachment[]; attachmentHistory: AttachmentAuditEntry[] }>(
    `/api/foreign-procurement/requests/${encodeURIComponent(fprNo)}/attachments`,
    attachment,
  )
}

export async function deleteForeignAttachment(fprNo: string, attachmentId: string) {
  requireAuthApiUrl()
  return authDelete<{ attachments: Attachment[]; attachmentHistory: AttachmentAuditEntry[] }>(
    `/api/foreign-procurement/requests/${encodeURIComponent(fprNo)}/attachments/${encodeURIComponent(attachmentId)}`,
  )
}

export async function fetchForeignAttachmentBlob(fprNo: string, attachment: Attachment) {
  requireAuthApiUrl()
  const res = await authHttp.get<Blob>(
    `/api/foreign-procurement/requests/${encodeURIComponent(fprNo)}/attachments/${encodeURIComponent(attachment.id)}/download`,
    {
      params: { fileName: attachment.fileName, fileType: attachment.fileType },
      responseType: 'blob',
    },
  )
  return res.data
}

export async function downloadForeignAttachment(fprNo: string, attachment: Attachment) {
  saveBlobAs(await fetchForeignAttachmentBlob(fprNo, attachment), attachment.fileName)
}

export async function getForeignReports() {
  requireAuthApiUrl()
  return authGet<ForeignReportsResponse>('/api/foreign-procurement/reports')
}
