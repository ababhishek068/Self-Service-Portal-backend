import { authDelete, authGet, authHttp, authPost } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'
import { saveBlobAs } from '@/api/endpoints/requestEndpoint'

export type PurchaseTransactionType = 'goods' | 'services' | 'exempt'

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
  vatRate: number
  vatAmount: number
  whtRate: number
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
}

export interface PaymentVoucherWorkflowEvent {
  actionAt: string
  stage: string
  action: string
  actorName: string
  actorTitle?: string
  comments?: string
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

export interface PaymentControlAccess {
  isCoo: boolean
  isCeo: boolean
  isFad?: boolean
  isExec: boolean
  isPayables: boolean
  isFinanceReviewer: boolean
  canActAsCoo: boolean
  canActAsCeo: boolean
  canActAsExec: boolean
  canPreparePv: boolean
  execReleaseLimitEtb: number
  isAdmin: boolean
}

export type ExecPaymentModuleType = 'imprest' | 'salaryAdvance' | 'staffClaim'

export interface ExecGateActionSignature {
  actorUserId: string
  actorName: string
  role: 'COO' | 'CEO'
  date: string
  comments?: string
}

export interface ExecPaymentGateItem {
  id: string
  moduleType: ExecPaymentModuleType
  moduleLabel: string
  docNo: string
  employeeNo: string
  employeeName: string
  purpose: string
  requestDate: string
  status: string
  amount: number
  execReleaseLimitEtb: number
  requiredReleaseRole: 'COO' | 'CEO'
  execAcknowledgeSoapMethod: string
  execAuthorizeReleaseSoapMethod: string
  initialAck?: ExecGateActionSignature
  cooInitialAck?: ExecGateActionSignature
  ceoInitialAck?: ExecGateActionSignature
  releaseAuthorization?: ExecGateActionSignature
  linkedPvNo?: string
  fullyPaid?: boolean
  posted: boolean
  source: 'bc' | 'local'
  updatedAt: string
}

export async function fetchPaymentControlAccess(): Promise<PaymentControlAccess> {
  requireAuthApiUrl()
  return authGet<PaymentControlAccess>('/api/finance/payment-vouchers/access')
}

export async function fetchNextPaymentRefNo(): Promise<string> {
  requireAuthApiUrl()
  const res = await authGet<{ nextPaymentReferenceNo: string }>('/api/finance/payment-vouchers/next-ref')
  return res.nextPaymentReferenceNo
}

export async function fetchPaymentVouchers(params?: {
  search?: string
  status?: string
}): Promise<PaymentVoucher[]> {
  requireAuthApiUrl()
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.status && params.status !== 'all') query.set('status', params.status)
  const qs = query.toString() ? `?${query.toString()}` : ''
  const result = await authGet<{ vouchers: PaymentVoucher[] }>(`/api/finance/payment-vouchers${qs}`)
  return result.vouchers || []
}

export async function fetchPaymentVoucher(id: string): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authGet<{ voucher: PaymentVoucher }>(`/api/finance/payment-vouchers/${encodeURIComponent(id)}`)
  return result.voucher
}

export async function savePaymentVoucher(
  payload: Partial<PaymentVoucher> & { lines: Array<Partial<PaymentVoucherLine>> },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    '/api/finance/payment-vouchers',
    payload,
  )
  return result.voucher
}

export async function submitPaymentVoucher(id: string): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/submit`,
    {},
  )
  return result.voucher
}

export async function submitPaymentRequestForCoo(id: string, comments = ''): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/submit-for-coo`,
    { comments },
  )
  return result.voucher
}

export async function acknowledgePaymentByCoo(id: string, comments = ''): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/coo-acknowledge`,
    { comments },
  )
  return result.voucher
}

export async function acknowledgePaymentByCeo(id: string, comments = ''): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/ceo-acknowledge`,
    { comments },
  )
  return result.voucher
}

export async function acknowledgePaymentByExec(
  id: string,
  comments = '',
  role?: 'COO' | 'CEO',
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/exec-acknowledge`,
    { comments, role },
  )
  return result.voucher
}

export async function preparePvAndSubmitToCoo(
  id: string,
  payload?: Partial<PaymentVoucher> & { comments?: string; lines?: Array<Partial<PaymentVoucherLine>> },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/prepare-pv`,
    payload ?? {},
  )
  return result.voucher
}

export async function finalApprovePvByCoo(id: string, comments = ''): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/coo-final-approve`,
    { comments },
  )
  return result.voucher
}

export async function finalApprovePvByCeo(id: string, comments = ''): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/ceo-final-approve`,
    { comments },
  )
  return result.voucher
}

export async function finalApprovePvByExec(
  id: string,
  comments = '',
  role?: 'COO' | 'CEO',
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/exec-final-approve`,
    { comments, role },
  )
  return result.voucher
}

export async function authorizePaymentReleaseByCoo(
  id: string,
  payload: { paymentMode?: PaymentMode; releaseReference?: string; comments?: string },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/coo-authorize-release`,
    payload,
  )
  return result.voucher
}

export async function authorizePaymentReleaseByCeo(
  id: string,
  payload: { paymentMode?: PaymentMode; releaseReference?: string; comments?: string },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/ceo-authorize-release`,
    payload,
  )
  return result.voucher
}

export async function authorizePaymentReleaseByExec(
  id: string,
  payload: { paymentMode?: PaymentMode; releaseReference?: string; comments?: string; role?: 'COO' | 'CEO' },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/exec-authorize-release`,
    payload,
  )
  return result.voucher
}

export async function fetchExecPaymentGateItems(moduleType?: ExecPaymentModuleType): Promise<{
  items: ExecPaymentGateItem[]
  execReleaseLimitEtb: number
}> {
  requireAuthApiUrl()
  const qs = moduleType ? `?moduleType=${encodeURIComponent(moduleType)}` : ''
  return authGet<{ items: ExecPaymentGateItem[]; execReleaseLimitEtb: number }>(
    `/api/finance/exec-payment-gate${qs}`,
  )
}

export async function fetchExecPaymentGateItem(
  moduleType: ExecPaymentModuleType,
  docNo: string,
): Promise<ExecPaymentGateItem | null> {
  requireAuthApiUrl()
  const res = await authGet<{ item: ExecPaymentGateItem | null }>(
    `/api/finance/exec-payment-gate/${encodeURIComponent(moduleType)}/${encodeURIComponent(docNo)}`,
  )
  return res.item
}

export async function acknowledgeExecPaymentGateItem(payload: {
  moduleType: ExecPaymentModuleType
  docNo: string
  role?: 'COO' | 'CEO'
  comments?: string
}): Promise<{ ok: boolean; item: ExecPaymentGateItem; soapSynced: boolean; bcUnsupported?: boolean }> {
  requireAuthApiUrl()
  return authPost('/api/finance/exec-payment-gate/acknowledge', payload)
}

export async function authorizeReleaseExecPaymentGateItem(payload: {
  moduleType: ExecPaymentModuleType
  docNo: string
  role?: 'COO' | 'CEO'
  comments?: string
}): Promise<{ ok: boolean; item: ExecPaymentGateItem; soapSynced: boolean; bcUnsupported?: boolean }> {
  requireAuthApiUrl()
  return authPost('/api/finance/exec-payment-gate/authorize-release', payload)
}

/** BC 1.0.3.731 — Step 5: Payables creates a Normal Payment Voucher linked to an approved Advance Request. */
export async function createPvFromAdvance(advanceNo: string): Promise<{
  ok: boolean
  advanceNo: string
  pvNo: string
  soapSynced: boolean
}> {
  requireAuthApiUrl()
  return authPost(`/api/advance-payment/${encodeURIComponent(advanceNo)}/create-pv`, {})
}

export async function markPaymentReleasedAndPaid(
  id: string,
  payload?: { releaseReference?: string; comments?: string },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/mark-paid`,
    payload ?? {},
  )
  return result.voucher
}

export async function approvePaymentVoucher(
  id: string,
  payload?: { comments?: string; step?: 'check' | 'approve' },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/approve`,
    payload ?? {},
  )
  return result.voucher
}

export async function rejectPaymentVoucher(
  id: string,
  reason: string,
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/reject`,
    { reason },
  )
  return result.voucher
}

export async function deletePaymentVoucher(id: string): Promise<void> {
  requireAuthApiUrl()
  await authDelete(`/api/finance/payment-vouchers/${encodeURIComponent(id)}`)
}

export async function uploadPaymentVoucherAttachment(
  id: string,
  attachment: { fileName: string; fileType: string; size: number; contentBase64: string; description?: string },
): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authPost<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/attachments`,
    attachment,
  )
  return result.voucher
}

export async function deletePaymentVoucherAttachment(id: string, attachmentId: string): Promise<PaymentVoucher> {
  requireAuthApiUrl()
  const result = await authDelete<{ ok: boolean; voucher: PaymentVoucher }>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`,
  )
  return result.voucher
}

export async function downloadPaymentVoucherAttachment(id: string, attachment: PaymentVoucherAttachment): Promise<void> {
  requireAuthApiUrl()
  const res = await authHttp.get<Blob>(
    `/api/finance/payment-vouchers/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachment.id)}/download`,
    { responseType: 'blob' },
  )
  saveBlobAs(res.data, attachment.fileName)
}

// ----------------------------------------------------------------------------
// BC 1.0.3.735 — Unified ESSP-Only Executive Inbox (CEO / COO / FAD)
// ----------------------------------------------------------------------------

export type ExecActorRole = 'COO' | 'CEO' | 'FAD' | 'USER'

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

export interface BcPvDetail {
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

export interface PayrollExecActionPayload {
  payrollKind: string
  periodCode: string
  projectNo: string
  region: string
  commentText?: string
}

export async function fetchExecPendingQueue(): Promise<ExecPendingQueueResponse> {
  requireAuthApiUrl()
  return authGet<ExecPendingQueueResponse>('/api/finance/exec-inbox')
}

export async function fetchBcPvDetail(pvNo: string): Promise<BcPvDetail> {
  requireAuthApiUrl()
  const res = await authGet<{ voucher: BcPvDetail }>(
    `/api/finance/exec-inbox/pv/${encodeURIComponent(pvNo)}`,
  )
  return res.voucher
}

export async function fetchBcPvPdfBlob(pvNo: string): Promise<Blob> {
  requireAuthApiUrl()
  const res = await authHttp.get<Blob>(
    `/api/finance/exec-inbox/pv/${encodeURIComponent(pvNo)}/pdf`,
    { responseType: 'blob' },
  )
  return res.data
}

export async function downloadBcPvPdf(pvNo: string): Promise<void> {
  const blob = await fetchBcPvPdfBlob(pvNo)
  saveBlobAs(blob, `${pvNo.replace(/[^A-Za-z0-9_-]/g, '_')}_PV.pdf`)
}

export async function approveAndReleaseBcPv(
  pvNo: string,
  commentText = '',
): Promise<{ ok: boolean; pvNo: string; requiredRole: 'COO' | 'CEO' }> {
  requireAuthApiUrl()
  return authPost(`/api/finance/exec-inbox/pv/${encodeURIComponent(pvNo)}/approve-and-release`, {
    commentText,
  })
}

export async function returnBcPvToPayables(
  pvNo: string,
  commentText: string,
): Promise<{ ok: boolean; pvNo: string; requiredRole: 'COO' | 'CEO' }> {
  requireAuthApiUrl()
  return authPost(`/api/finance/exec-inbox/pv/${encodeURIComponent(pvNo)}/return`, {
    commentText,
  })
}

export async function payrollExecApproveAndRelease(
  payload: PayrollExecActionPayload,
): Promise<{ ok: boolean; method: string }> {
  requireAuthApiUrl()
  return authPost('/api/finance/exec-inbox/payroll/approve-and-release', payload)
}

export async function payrollExecAcknowledge(
  payload: PayrollExecActionPayload,
): Promise<{ ok: boolean; method: string }> {
  requireAuthApiUrl()
  return authPost('/api/finance/exec-inbox/payroll/acknowledge', payload)
}

export async function payrollExecAuthorizeRelease(
  payload: PayrollExecActionPayload,
): Promise<{ ok: boolean; method: string }> {
  requireAuthApiUrl()
  return authPost('/api/finance/exec-inbox/payroll/authorize-release', payload)
}
