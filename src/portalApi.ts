import { getSalaryAdvanceContext } from './salaryAdvance.js'
import { fetchPortalProfileDetails } from './profileDetails.js'
import {
  addPaymentVoucherAttachment,
  acknowledgePaymentByCoo,
  acknowledgePaymentByExec,
  authorizePaymentReleaseByCoo,
  authorizePaymentReleaseByExec,
  completePaymentDisbursement,
  createOrUpdatePaymentVoucher,
  deletePaymentVoucher,
  deletePaymentVoucherAttachment,
  EXEC_RELEASE_LIMIT_ETB,
  fetchPaymentVouchersWithBc,
  finalApprovePvByCoo,
  finalApprovePvByExec,
  findPaymentVoucherById,
  generateNextPaymentRefNo,
  loadPaymentVouchers,
  preparePvAndSubmitToCoo,
  rejectPaymentVoucher,
  requiredExecReleaseRole,
  submitPaymentRequestForCooAck,
  submitPaymentVoucher,
  approvePaymentVoucher,
} from './paymentVouchers.js'
import {
  acknowledgeExecPaymentGateItem,
  authorizeReleaseExecPaymentGateItem,
  createPvFromAdvance,
  getExecPaymentGateItem,
  listExecPaymentGateItems,
  parseExecGateItemId,
  type ExecPaymentModuleType,
} from './execPaymentGate.js'
import {
  approveAndReleaseBcPv,
  emptyExecPendingQueue,
  fetchBcPvDetail,
  fetchExecPendingQueue,
  generateBcPvPdf,
  isCooJobTitle,
  payrollExecAction,
  returnBcPvToPayables,
  type ExecActorRole,
} from './execPortal.js'
import { Router, type Request, type Response } from 'express'
import {
  macFromAttendanceLocation,
  normalizeMacAddress,
  persistEmployeeMac,
  persistedEmployeeMac,
  persistDeviceMac,
  persistedDeviceMac,
  resolveAttendanceIdentifier,
  resolveAttendanceMacAddress,
} from './attendanceClient.js'
import { callSoapMethod, configuredODataBases, fetchOData, fetchODataCount, fetchODataFirstBase, fetchODataFromBase, odataString, type ODataRecord } from './bcClient.js'
import { config } from './config.js'
import {
  jobTitleNeedsRefresh,
  requireAuth,
  resolveEmployeeJobTitle,
  type AuthUser,
} from './auth.js'
import {
  fetchEmployeeRecordWithCardFields,
  fetchEmployeeSalaryBaseFast,
  fetchRequestingDepartmentOptions,
  mapAbhEmployeeOrg,
  probeEmployeeSalarySources,
  resolveEmployeeJobTitleByNo,
  resolveRequestingDepartmentCode,
} from './employeeProfile.js'
import {
  APPROVAL_TABLE_IDS,
  approvalModuleFromEntry,
  approvalTableFilter,
  approvalTableIdsFor,
  isSupportedFrontendModule,
  resolveApprovalModuleFromEntry,
  type SupportedFrontendModule,
} from './approvalTableIds.js'
import {
  authUserIsIctAdmin,
  cancelIctHelpdeskTicket,
  confirmIctHelpdeskTicket,
  createIctHelpdeskTicket,
  getIctHelpdeskTicket,
  ictTicketIsFinal,
  listIctHelpdeskOfficers,
  listIctHelpdeskRequestTypes,
  listIctHelpdeskTickets,
  updateIctHelpdeskTicket,
} from './ictHelpdesk.js'
import {
  assertLocalPurchaseActionAllowed,
  cachedLocalPurchaseAccess,
  classifyVendorQuoteAttachment,
  hasBcLocalPurchaseRole,
  isTechnicalOnlyViewer,
  localPurchaseChainDocumentNos,
  localPurchaseEditing,
  localPurchaseNextActions,
  localPurchaseStepWaiting,
  localPurchaseStoreStep,
  localPurchaseProgress,
  normalizeLprVendors,
  parseSoapJson,
  redactLocalPurchaseChainForRole,
  redactVendorQuotesForRole,
  resolveLocalPurchaseAccess,
  type LocalPurchaseChain,
  type LocalPurchaseRole,
} from './localPurchaseFlow.js'
import {
  isUuidLike,
  listAttachmentAudit,
  lookupRecordedAttachmentUploader,
  recordAttachmentAudit,
} from './attachmentAudit.js'
import {
  clearLprReturnNotification,
  getLprReturnOverlay,
  listPendingLprReturnNotifications,
  recordLprResubmitFromStore,
  recordLprReturnToStore,
} from './lprReturnStore.js'
import {
  assertForeignProcActionAllowed,
  foreignProcNextActionsForStatus,
  isTechnicalOnlyForeignViewer,
  redactForeignDetailForRole,
} from './foreignProcurementFlow.js'
import {
  getForeignDetailStore,
  getForeignWorkspaceStore,
  runForeignActionStore,
} from './foreignProcurementStore.js'
import { approvalCorrections, recordCorrection, rememberSentBackLines } from './approvalCorrections.js'
import {
  approverDocumentOutcome,
  buildApprovalTrail,
  enrichLeaveApprovalEntries,
  fallbackApprovalStepsFromHeader,
  leaveDocumentNoCandidates,
  mapApprovalSteps,
  mapApprovalStepsWithSequence,
  mergeApprovalComments,
  newestApprovalEntry,
  BC_APPROVAL_ROLE_LABEL,
  resolveLeaveApprovalSteps,
  resolveLeaveApprovalStepsAsync,
  selectApprovalWorkflowEntries,
} from './leaveApprovalSteps.js'
import { enrichSalaryAdvanceLines, salaryAdvanceLinesTotal } from './salaryAdvanceAmount.js'
import { buildStoreBorrowingFormPdf } from './storeBorrowingForm.js'
import {
  listLprOfficers,
  listStoreFeatures,
  listStoreProjects,
  listStoreUnitsOfMeasure,
  cachedStoreRoles,
  resolveStoreRoles,
  startLprOptionsFromBody,
  storeRequisitionStoreOptions,
  ABH_UNITS_OF_MEASURE_FALLBACK,
} from './storeLookups.js'
import {
  enrichFinanceHeaderFromEmployee,
  enrichFinanceHeaderRow,
  financeSessionHints,
  isFinanceDetailModule,
} from './financeRequestEnrichment.js'
import { documentStatusFromBc, injectSalaryAdvanceSalaryHint, mapEmployee, mapItem, mapRequest, approvalsKeptAfterSendBack, mapSalaryAdvanceLine, moduleUsesApprovalEntryPromotion, promoteDetailAfterApprovalSubmit, SENT_BACK_COMMENT_PREFIX, sentBackApprovalEntry, resolveSentBackDetails, resolveLeaveStatus, resolveModuleRequestStatus, resolveSalaryAdvanceAmount, statusFromBc, type PortalModuleKey } from './erpMappings.js'
import { sortNewestFirst } from './sortNewestFirst.js'
import { employeeAnnualLeaveBalance, parseEmployeeLeaveBalancesReturn } from './leaveBalance.js'
import {
  cancelPortalModuleRequest,
  canModifyAttachmentsBeforeApproval,
  createPortalModuleRequest,
  deletePortalModuleDocument,
  deletePortalModuleLine,
  findFrontendModuleSpec,
  findModuleSpec,
  gatePassLineBinding,
  gatePassSourceFromQuery,
  gatePassSourceFromRow,
  GATE_PASS_SOURCE_SPECS,
  getPortalModuleDocument,
  listPortalModuleRows,
  listPortalModuleLines,
  portalApprovalEntryFilter,
  fetchPortalApprovalEntries,
  savePortalModuleLine,
  setPortalModuleLines,
  submitPortalModuleRequest,
  updatePortalModuleHeader,
  uploadPortalAttachment,
  validatePortalAttachment,
  uploadPortalModuleAttachment,
  moduleSpecSupportsAttachments,
  hospitalCategoryCode,
  parsePurchaseOtherRequirements,
  portalDraftDeleteAllowed,
  portalModuleDocumentOwnedByUser,
  resolveAttachmentDocNo,
  soapMethodMissing,
  storeOriginatedPurchaseVisible,
  type ModuleSpec,
} from './staffModules.js'
import { getLeaveFlexibleSchedule } from './leaveFlexibleSchedules.js'
import {
  createEmployeeExitRequest,
  decideEmployeeExitApproval,
  employeeExitActingUserMayView,
  employeeExitApprovalQueueItem,
  employeeExitToPortalRequest,
  getEmployeeExitRequestByNo,
  listEmployeeExitApprovals,
  listEmployeeExitRequests,
  requestEmployeeExitCancellation,
  withdrawEmployeeExitRequest,
  EMPLOYEE_EXIT_MODULE,
  EMPLOYEE_EXIT_REQUEST_TYPES,
  type EmployeeExitRequestType,
} from './employeeExit.js'
import {
  cancelHrServiceLetterRequest,
  createHrServiceLetterRequest,
  decideHrServiceLetterApproval,
  deleteHrServiceLetterRequest,
  hrLetterApprovalQueueItem,
  hrLetterToPortalRequest,
  listHrServiceLetterApprovals,
  listHrServiceLetterRequests,
  HR_SERVICE_LETTER_MODULE,
  REQUESTABLE_HR_SERVICE_LETTER_TYPES,
  type RequestableHrServiceLetterType,
} from './hrServiceLetters.js'
import {
  listServiceFacilityRequests,
  getServiceFacilityRequest,
  saveServiceFacilityRequest,
  submitServiceFacilityRequest,
  cancelServiceFacilityRequest,
  deleteServiceFacilityRequest,
  approveServiceFacilityRequest,
  rejectServiceFacilityRequest,
  serviceFacilityPayloadSchema,
} from './serviceFacilityRequests.js'
import {
  decideOvertimeApproval,
  sendBackOvertimeApproval,
  deleteOvertimeRequest,
  getOvertimeContext,
  getOvertimeRequestByNo,
  listOvertimeApprovals,
  listOvertimeRequests,
  overtimeActingUserMayView,
  overtimeApprovalQueueItem,
  overtimeApproverOutcome,
  overtimeToPortalRequest,
  saveOvertimeRequest,
  validateOvertimeDetails,
  withdrawOvertimeRequest,
  OVERTIME_MODULE,
  type OvertimeRequest,
} from './overtimeRequests.js'
import {
  addAdvanceSettlementExpense,
  approveSettlementV2Step,
  assertAdvanceRequestAllowed,
  clearSettlementReturnOverlay,
  confirmAdvanceReceipt,
  confirmSettlementSummaryByInitiator,
  deleteAdvanceSettlementExpense,
  generateSettlementPerDiem,
  getAdvanceSettlementContext,
  getSettlementReturnOverlay,
  linkAdvanceToSettlement,
  readAdvanceReceiptConfirmations,
  removeAdvanceSettlementReceipt,
  returnAdvanceSettlementForCorrection,
  saveAdvanceSettlementDetails,
  saveAdvanceSettlementExpense,
  saveAdvanceSettlementOption,
  saveAdvanceSettlementReceipt,
  sendSettlementSummaryFromOd,
  submitSettlementToOd,
  type OutstandingAdvance,
} from './advanceSettlement.js'
import {
  listStoredSettlementReceipts,
  summarizeReceiptWithholding,
} from './withholdingTax.js'
import {
  getPolicyAcknowledgment,
  POLICY_ACKNOWLEDGMENT_COMMITMENTS,
  submitPolicyAcknowledgment,
} from './policyAcknowledgment.js'
import { createOnce, createOnceKey } from './createOnce.js'
import {
  decideOtPaymentApproval,
  sendBackOtPaymentApproval,
  deleteOtPaymentRequest,
  getOtPaymentByNo,
  getOtPaymentContext,
  listOtPaymentApprovals,
  listOtPaymentRequests,
  OT_PAYMENT_MODULE,
  OT_PAYMENT_TABLE_ID,
  otPaymentActingUserMayView,
  otPaymentApprovalQueueItem,
  otPaymentApproverOutcome,
  otPaymentToPortalRequest,
  saveOtPaymentRequest,
  withdrawOtPaymentRequest,
} from './otPaymentRequests.js'
import {
  applyBcStage1,
  mergeBcStage1Rows,
  adoptBcStage1Request,
  bcStage1Snapshot,
  decideOvertimeWorkApproval,
  deleteOvertimeWorkRequest,
  getOvertimeWorkByPayment,
  getOvertimeWorkRequest,
  linkOvertimeWorkToPayment,
  listApprovedOvertimeWorkRequests,
  listOvertimeWorkApprovals,
  listOvertimeWorkRequests,
  overtimeWorkLinesForPayment,
  overtimeWorkToPortalRequest,
  saveOvertimeWorkRequest,
  unlinkOvertimeWorkFromPayment,
  validateOvertimeWorkDetails,
  withdrawOvertimeWorkRequest,
  OVERTIME_WORK_MODULE,
  type OvertimeWorkRequest,
} from './overtimeWorkRequests.js'
import {
  decideProfileChange,
  discardProfileDraft,
  ensureProfileDraft,
  getProfileChangeByNo,
  getProfileEditContext,
  listProfileChangeApprovals,
  listProfileChanges,
  profileChangeActingUserMayView,
  profileChangeApprovalQueueItem,
  profileChangeApproverOutcome,
  profileChangeToPortalRequest,
  saveProfileChanges,
  validateProfileChanges,
  withdrawProfileChange,
  PROFILE_CHANGE_MODULE,
  PROFILE_CHANGE_TABLE_ID,
} from './profileChanges.js'

function safe(handler: (req: Request, res: import('express').Response) => Promise<unknown>) {
  return async (
    req: Request,
    res: import('express').Response,
    next: import('express').NextFunction,
  ) => {
    try {
      await handler(req, res)
    } catch (error) {
      next(error)
    }
  }
}

function user(req: Request) {
  if (!req.session.authUser) {
    throw Object.assign(new Error('Unauthenticated'), { status: 401 })
  }
  return req.session.authUser
}

function text(row: ODataRecord, keys: string[], fallback = '') {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && String(value) !== '') return String(value)
  }
  return fallback
}

export function mapEmployeeDependantLookupRows(rows: ODataRecord[]) {
  return rows
    .filter((row) => {
      const type = text(row, ['Type', 'type']).toLowerCase()
      return !type || type.includes('dependant') || type.includes('dependent')
    })
    .map((row) => {
      // HR Employee Kin."No." is not unique. Use the immutable SystemId as the
      // SOAP selection token so two dependants with the same short number cannot
      // resolve to different people in Business Central.
      const value = text(row, ['SystemId', 'systemId', 'System_ID'])
      const dependantNo = text(row, ['No', 'No_'])
      if (!value) return null
      const surname = text(row, ['SurName', 'Surname', 'Name'])
      const otherNames = text(row, ['OtherNames', 'Other_Names', 'FullName'])
      const name = [surname, otherNames].filter(Boolean).join(' ').trim() || dependantNo || value
      const relationship = text(row, ['Relationship'])
      return {
        value,
        label: relationship ? `${name} (${relationship})` : name,
        meta: {
          dependantNo,
          lineNo: text(row, ['LineNo', 'Line_No']),
          relationship,
          dateOfBirth: text(row, ['DateOfBirth', 'Date_Of_Birth']),
          gender: text(row, ['Gender']),
          type: text(row, ['Type']),
        },
      }
    })
    .filter(Boolean)
}

function number(row: ODataRecord, keys: string[], fallback = 0) {
  const parsed = Number(text(row, keys))
  return Number.isFinite(parsed) ? parsed : fallback
}

export interface EmployeeMedicalBalances {
  /** Available now (BC 1.0.3.638: allocation less posted and submitted claims). */
  self: number
  dependant: number
  /** BC 1.0.3.638+: Basic x 12 x 20% split 50/50, and what claims already use. */
  selfAllocation?: number
  dependantAllocation?: number
  selfUsed?: number
  dependantUsed?: number
  entitlement?: number
  coveragePercent?: number
}

/** Parse the authoritative Employee Card medical balances returned by StaffPortal SOAP. */
export function parseEmployeeMedicalBalancesReturn(value: unknown): EmployeeMedicalBalances | null {
  let parsed: unknown = value
  if (typeof value === 'string') {
    const raw = value.trim()
    if (!raw) return null
    try {
      parsed = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null

  const row = parsed as Record<string, unknown>
  const self = Number(row.self ?? row.Self ?? row.medicalClaimBalanceSelf)
  const dependant = Number(row.dependant ?? row.Dependant ?? row.medicalClaimBalanceDependant)
  if (!Number.isFinite(self) || !Number.isFinite(dependant)) return null
  const balances: EmployeeMedicalBalances = { self, dependant }
  for (const key of [
    'selfAllocation',
    'dependantAllocation',
    'selfUsed',
    'dependantUsed',
    'entitlement',
    'coveragePercent',
  ] as const) {
    const raw = row[key]
    if (raw === undefined || raw === null || raw === '') continue
    const value = Number(raw)
    if (Number.isFinite(value)) balances[key] = value
  }
  return balances
}

export type MedicalClaimDependant = {
  no: string
  systemId: string
  memberId: string
  fullName: string
  relationship: string
  dateOfBirth: string
  identificationType: string
  cardNo: string
  eligible: boolean
  ineligibleReason: string
}

/** BC 1.0.3.642 FnGetMedicalClaimDependants — Spouse/Father/Mother/Child&lt;18 with birth cert. */
export function parseMedicalClaimDependantsReturn(value: unknown): MedicalClaimDependant[] {
  let parsed: unknown = value
  if (typeof value === 'string') {
    const raw = value.trim()
    if (!raw) return []
    try {
      parsed = JSON.parse(raw)
    } catch {
      return []
    }
  }
  const root = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  const rows = Array.isArray(root?.dependants)
    ? root!.dependants
    : Array.isArray(parsed)
      ? parsed
      : []
  return rows
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const item = row as Record<string, unknown>
      const systemId = String(item.systemId ?? item.SystemId ?? '').trim()
      const no = String(item.no ?? item.No ?? item.memberId ?? item.MemberId ?? '').trim()
      const surName = String(item.surName ?? item.SurName ?? '').trim()
      const otherNames = String(item.otherNames ?? item.OtherNames ?? '').trim()
      const fullName =
        String(item.fullName ?? item.FullName ?? '').trim() ||
        [surName, otherNames].filter(Boolean).join(' ').trim() ||
        no
      if (!systemId && !no) return null
      return {
        no,
        systemId: systemId || no,
        memberId: String(item.memberId ?? item.MemberId ?? no).trim(),
        fullName,
        relationship: String(item.relationship ?? item.Relationship ?? '').trim(),
        dateOfBirth: String(item.dateOfBirth ?? item.DateOfBirth ?? '').trim().slice(0, 10),
        identificationType: String(item.identificationType ?? item.IdentificationType ?? '').trim(),
        cardNo: String(item.cardNo ?? item.CardNo ?? '').trim(),
        eligible: item.eligible === true || item.Eligible === true || String(item.eligible ?? '').toLowerCase() === 'true',
        ineligibleReason: String(item.ineligibleReason ?? item.IneligibleReason ?? '').trim(),
      } satisfies MedicalClaimDependant
    })
    .filter((row): row is MedicalClaimDependant => Boolean(row))
}

function portalError(message: string, status = 400, code?: string) {
  return Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
}

const HR_POLICY_TABLE_ID = 51007
const HR_POLICY_MAX_BYTES = 10_000_000
const HR_POLICY_CATEGORIES = new Set(['Policy Document', 'Contract', 'PIN', 'Exit Form'])
const HR_POLICY_MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

export interface HrPolicyUploadPayload {
  title: string
  category: string
  published: boolean
  fileName: string
  contentBase64: string
  byteLength: number
}

export function authUserCanManageHrPolicies(
  authUser: Partial<Pick<AuthUser, 'roles' | 'HR'>>,
) {
  return authUser.HR === true || authUser.roles?.some((role) => role.toLowerCase() === 'hr') === true
}

export function parseHrPolicyUpload(value: unknown): HrPolicyUploadPayload {
  const body = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const title = String(body.title ?? '').trim()
  if (!title) throw portalError('Document title is required', 422, 'DOCUMENT_TITLE_REQUIRED')
  if (title.length > 150) {
    throw portalError('Document title cannot exceed 150 characters', 422, 'DOCUMENT_TITLE_TOO_LONG')
  }

  const category = String(body.category ?? 'Policy Document').trim() || 'Policy Document'
  if (!HR_POLICY_CATEGORIES.has(category)) {
    throw portalError('Select a valid HR document category', 422, 'INVALID_DOCUMENT_CATEGORY')
  }

  const rawFileName = String(body.fileName ?? '').replaceAll('\\', '/').split('/').pop()?.trim() ?? ''
  if (!rawFileName || rawFileName.length > 250 || /[\r\n\0]/.test(rawFileName)) {
    throw portalError('A valid file name is required', 422, 'INVALID_DOCUMENT_FILE_NAME')
  }
  const extension = rawFileName.split('.').pop()?.toLowerCase() ?? ''
  if (!Object.hasOwn(HR_POLICY_MIME_TYPES, extension)) {
    throw portalError(
      'Only PDF, Word, Excel, and PowerPoint documents can be uploaded',
      422,
      'INVALID_DOCUMENT_FILE_TYPE',
    )
  }

  const contentBase64 = String(body.contentBase64 ?? '').replace(/^data:[^,]+,/, '').replace(/\s/g, '')
  if (!contentBase64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(contentBase64)) {
    throw portalError('Document content is missing or invalid', 422, 'INVALID_DOCUMENT_CONTENT')
  }
  const byteLength = Buffer.from(contentBase64, 'base64').byteLength
  if (byteLength <= 0) {
    throw portalError('The selected document is empty', 422, 'EMPTY_DOCUMENT')
  }
  if (byteLength > HR_POLICY_MAX_BYTES) {
    throw portalError('The selected document exceeds the 10 MB limit', 422, 'DOCUMENT_TOO_LARGE')
  }

  return {
    title,
    category,
    published: body.published !== false,
    fileName: rawFileName,
    contentBase64,
    byteLength,
  }
}

export type PortalApprovalDecision = 'Approved' | 'Rejected' | 'Returned'

export function parseApprovalDecision(
  value: unknown,
  commentValue: unknown,
  longComments = false,
): { decision: PortalApprovalDecision; comment: string; soapComment: string } {
  const normalized = String(value ?? '').trim().toLowerCase()
  const decision =
    normalized === 'approved'
      ? 'Approved'
      : normalized === 'rejected'
        ? 'Rejected'
        : normalized === 'returned'
          ? 'Returned'
          : null
  if (!decision) {
    throw portalError(
      'Decision must be Approved, Rejected, or Returned.',
      422,
      'INVALID_APPROVAL_DECISION',
    )
  }
  const comment = String(commentValue ?? '').trim()
  if ((decision === 'Rejected' || decision === 'Returned') && comment.length < 3) {
    throw portalError(
      `A reason of at least 3 characters is required when a request is ${decision.toLowerCase()}.`,
      422,
      'APPROVAL_REASON_REQUIRED',
    )
  }
  const soapComment = decision === 'Returned' ? `${SENT_BACK_COMMENT_PREFIX} ${comment}` : comment
  if (longComments) {
    if (comment.length > PORTAL_APPROVAL_COMMENT_MAX) {
      throw portalError(
        `Keep the comment to ${PORTAL_APPROVAL_COMMENT_MAX} characters.`,
        422,
        'APPROVAL_COMMENT_TOO_LONG',
      )
    }
    return { decision, comment, soapComment }
  }
  if (soapComment.length > BC_APPROVAL_COMMENT_MAX) {
    const room = BC_APPROVAL_COMMENT_MAX - (soapComment.length - comment.length)
    throw portalError(
      `Keep the comment to ${room} characters. Business Central stores an approval comment in up to ${BC_APPROVAL_COMMENT_MAX} characters.`,
      422,
      'APPROVAL_COMMENT_TOO_LONG',
    )
  }
  return { decision, comment, soapComment }
}

/** Approval Comment Line.Comment is Text[80] in Business Central. */
export const BC_APPROVAL_COMMENT_MAX = 80
/**
 * From BC 1.0.3.581 a longer comment is kept as several Approval Comment lines (DocumentApproval
 * takes up to 250 characters, the send back prefix included).
 */
export const PORTAL_APPROVAL_COMMENT_MAX = 200

let longApprovalComments: { supported: boolean; at: number } | null = null
const LONG_COMMENTS_RETRY_MS = 5 * 60_000

/** Whether BC keeps comments longer than one 80-character line (asked once, again after a miss). */
async function bcTakesLongApprovalComments(now = Date.now()) {
  if (longApprovalComments && (longApprovalComments.supported || now - longApprovalComments.at < LONG_COMMENTS_RETRY_MS)) {
    return longApprovalComments.supported
  }
  const result = await callSoapMethod('PortalApprovalCommentMaxLength', {}).catch(() => null)
  const supported = Number(result?.returnValue ?? 0) >= PORTAL_APPROVAL_COMMENT_MAX + SENT_BACK_COMMENT_PREFIX.length + 1
  longApprovalComments = { supported, at: now }
  return supported
}

/** The comment an approver may write: 200 characters, or one BC line (80, a send back 69) on older BC. */
async function approvalCommentLimits() {
  return (await bcTakesLongApprovalComments())
    ? { max: PORTAL_APPROVAL_COMMENT_MAX, sendBackMax: PORTAL_APPROVAL_COMMENT_MAX }
    : { max: BC_APPROVAL_COMMENT_MAX, sendBackMax: BC_APPROVAL_COMMENT_MAX - SENT_BACK_COMMENT_PREFIX.length - 1 }
}

/**
 * Overtime approvals (BC 1.0.3.654) offer Send Back for Correction; the remarks are kept in full (250).
 */
async function withOvertimeSendBack<T extends { payload?: unknown }>(detail: T) {
  const limits = await approvalCommentLimits()
  return {
    ...detail,
    approvalComment: { max: limits.max, sendBackMax: limits.max },
    payload: { ...((detail.payload as Record<string, unknown> | undefined) ?? {}), sendBackSupported: true },
  }
}

/**
 * Send Back for Correction needs the requester to reopen (Cancel Approval) and send the document
 * again (Request Approval) from the portal, so only modules with both actions offer it.
 */
export function sendBackSupported(module: string) {
  if (module === 'leave') return true
  const spec = findFrontendModuleSpec(module as SupportedFrontendModule)
  return Boolean(spec?.soap.submit && spec.soap.cancel)
}

export function approvalDecisionSoapRequest(
  module: string,
  input: {
    entryNo: string | number
    docNo: string
    userID: string
    isApprove: boolean
    comments: string
  },
) {
  if (module === 'leave') {
    return {
      method: 'LeaveDocumentApproval' as const,
      params: {
        entryNo: input.entryNo,
        docNo: input.docNo,
        userID: input.userID,
        isApprove: input.isApprove,
        comments: input.comments,
        // The reliever is already stored on the Leave Application header. A
        // blank value tells BC to keep it while still running leave-specific
        // requester, next-approver, rejection, and final-approval emails.
        leaveReliever: '',
      },
    }
  }

  return {
    method: 'DocumentApproval' as const,
    params: input,
  }
}

function medicalClaimCoveragePercent(
  medicalAmount: number,
  amountToRefund: number,
  stored: number,
) {
  if (stored > 0) return stored
  if (medicalAmount <= 0 || amountToRefund < 0) return 0
  return Math.round((amountToRefund / medicalAmount) * 10000) / 100
}

/** ABH Medical Claim & Reimbursement Policy: company covers 80% of accepted receipts. */
const MEDICAL_CLAIM_COMPANY_COVERAGE_PERCENT = 80

function localMedicalRefundAmounts(_hospitalCategory: number, medicalAmount: number) {
  if (medicalAmount <= 0) return { amount: 0, amountToRefund: 0, coveragePercent: 0 }
  // Hospital category is classification only — reimbursement rate is always 80%,
  // then capped by Self / Dependant remaining budget (see validate-hospital-category).
  const coveragePercent = MEDICAL_CLAIM_COMPANY_COVERAGE_PERCENT
  const amountToRefund = Math.round(medicalAmount * (coveragePercent / 100) * 100) / 100
  return { amount: amountToRefund, amountToRefund, coveragePercent }
}

function isDependantMedicalPatient(value: unknown) {
  const normalized = String(value ?? '').trim().toLowerCase()
  return normalized === 'dependant' || normalized === 'dependent' || normalized === '2'
}

function applyMedicalBudgetCap(
  amountToRefund: number,
  patient: unknown,
  balances: EmployeeMedicalBalances | null,
) {
  if (!balances || amountToRefund <= 0) {
    return { amountToRefund, availableBalance: null as number | null, capped: false }
  }
  const availableBalance = isDependantMedicalPatient(patient) ? balances.dependant : balances.self
  if (!Number.isFinite(availableBalance)) {
    return { amountToRefund, availableBalance: null, capped: false }
  }
  const cappedAmount = Math.max(0, Math.min(amountToRefund, availableBalance))
  return {
    amountToRefund: Math.round(cappedAmount * 100) / 100,
    availableBalance,
    capped: cappedAmount < amountToRefund - 0.0001,
  }
}

function claimTypeLookupCode(value: unknown) {
  const raw = String(value ?? '').trim()
  const base = raw.split(' - ')[0]?.trim() || raw
  const upper = base.toUpperCase()
  if (upper.includes('MEDICAL') || upper.startsWith('MED')) return 'MEDICAL'
  if (upper.startsWith('ACC')) return 'ACC'
  return upper
}

function mergeClaimTypeLookupRows(
  mapped: Array<{ value: string; label: string; meta?: Record<string, string> }>,
) {
  const seeds = [
    { value: 'MEDICAL', label: 'Medical Claim' },
    { value: 'ACC', label: 'Accommodation Claim' },
    { value: 'TRAVEL', label: 'Travel Claim' },
    { value: 'OTHER', label: 'Other Claim' },
  ]
  const byCode = new Map<string, { value: string; label: string; meta?: Record<string, string> }>()
  for (const seed of seeds) byCode.set(seed.value, { ...seed })
  for (const row of mapped) {
    const code = claimTypeLookupCode(row.value)
    if (!code) continue
    const previous = byCode.get(code)
    byCode.set(code, {
      value: code,
      label: row.label || previous?.label || code,
      meta: row.meta ?? previous?.meta,
    })
  }
  return [...byCode.values()]
}

/**
 * Deploy-tracking stamp. Bumped on every build of this file so the running
 * version is visible in the portal (Profile page) and via GET /api/portal-build.
 * If the Profile page shows an older stamp than expected, the deployed
 * dist/portalApi.js is stale.
 */
export const PORTAL_API_BUILD = 'v455 — 1.0.4.616 (Sync Reconciliation Total from Individual Receipts Sum + Per-Receipt Upload/Edit/Preview + 5000 Balance Block; port 5000)'

void readAdvanceReceiptConfirmations().catch(() => {})

interface LookupSpec {
  service: string
  valueKeys: string[]
  labelKeys: string[]
  filter?: string
  meta?: Record<string, string[]>
  match?: { keys: string[]; value: string }
  plainLabel?: boolean
  /** Show "Name (Code)" so users search by description without knowing the BC code. */
  nameFirst?: boolean
  /** Used when the primary service is not published/available in BC. */
  fallback?: LookupSpec
}

const RECEIPTS_PAYMENTS_GL_META = {
  accountNo: [
    'GLAccount',
    'GL_Account',
    'G_L_Account',
    'GLAccountNo',
    'GL_Account_No',
    'G_L_Account_No',
    'AccountNo',
    'Account_No',
  ],
  accountName: ['GLAccountName', 'GL_Account_Name', 'G_L_Account_Name'],
}

const RECEIPTS_PAYMENTS_ODATA_SERVICES = [
  'QyReceiptsPayments',
  'QyReceipt_Payment_Types',
  'QyReceiptPaymentTypes',
  'Receipt_Payment_Types',
] as const

function receiptPaymentTypeIsBlocked(row: ODataRecord) {
  const blocked = row.Blocked ?? row.blocked
  return blocked === true || blocked === 1 || String(blocked).toLowerCase() === 'true'
}

function receiptPaymentTypeMatches(value: unknown, expected: string) {
  const normalized = String(value ?? '').trim().toLowerCase()
  return normalized === expected.toLowerCase()
}

function isReceiptPaymentClaimRow(row: ODataRecord) {
  if (receiptPaymentTypeIsBlocked(row)) return false
  const type = text(row, ['Type', 'type'])
  return !type || receiptPaymentTypeMatches(type, 'Claim')
}

function isReceiptPaymentPaymentRow(row: ODataRecord) {
  if (receiptPaymentTypeIsBlocked(row)) return false
  const type = text(row, ['Type', 'type'])
  return !type || receiptPaymentTypeMatches(type, 'Payment')
}

function receiptPaymentGlAccountNo(row: ODataRecord) {
  return text(row, RECEIPTS_PAYMENTS_GL_META.accountNo).trim()
}

async function fetchReceiptPaymentTypeRows(
  matchRow: (row: ODataRecord) => boolean,
  filters: string[],
) {
  for (const service of RECEIPTS_PAYMENTS_ODATA_SERVICES) {
    for (const $filter of filters) {
      try {
        const rows = (await fetchOData(service, { $filter })) as ODataRecord[] | null
        const matched = (Array.isArray(rows) ? rows : []).filter(matchRow)
        if (matched.length > 0) return matched
      } catch {
        // try next filter / service
      }
    }

    try {
      const rows = (await fetchOData(service, {})) as ODataRecord[] | null
      const matched = (Array.isArray(rows) ? rows : []).filter(matchRow)
      if (matched.length > 0) return matched
    } catch {
      // try next service
    }
  }

  return []
}

async function fetchReceiptPaymentClaimTypeRows() {
  return fetchReceiptPaymentTypeRows(isReceiptPaymentClaimRow, [
    `Type eq 'Claim' and Blocked eq false`,
    `Type eq 'Claim'`,
    `Description ne '' and Type eq 'Claim'`,
  ])
}

async function fetchReceiptPaymentPettyCashTypeRows() {
  return fetchReceiptPaymentTypeRows(isReceiptPaymentPaymentRow, [
    `Type eq 'Payment' and Blocked eq false`,
    `Type eq 'Payment'`,
    `AccountType eq 'G/L Account' and Type eq 'Payment'`,
    `Account_Type eq 'G/L Account' and Type eq 'Payment'`,
  ])
}

async function fetchReceiptPaymentImprestTypeRows() {
  return fetchReceiptPaymentTypeRows(
    (row) => {
      if (receiptPaymentTypeIsBlocked(row)) return false
      const type = text(row, ['Type', 'type'])
      return !type || receiptPaymentTypeMatches(type, 'Imprest')
    },
    [
      `Type eq 'Imprest' and Blocked eq false`,
      `Type eq 'Imprest'`,
      `Description ne '' and Type eq 'Imprest'`,
    ],
  )
}

async function filterPettyCashTypesByUsableGl(rows: ODataRecord[]) {
  const glRows = (await fetchOData('QyGlAccounts', {
    $filter: 'DirectPosting eq true',
    $top: 5000,
  }).catch(() => null)) as ODataRecord[] | null
  if (!Array.isArray(glRows) || glRows.length === 0) return rows

  const usableGl = new Set(
    glRows
      .filter((row) => {
        const blocked = row.Blocked ?? row.blocked
        return !(blocked === true || blocked === 1 || String(blocked).toLowerCase() === 'true')
      })
      .map((row) => text(row, ['No', 'No_']).trim())
      .filter(Boolean),
  )

  const filtered = rows.filter((row) => {
    const accountNo = receiptPaymentGlAccountNo(row)
    return Boolean(accountNo) && usableGl.has(accountNo)
  })

  return filtered.length > 0 ? filtered : rows
}

const LOOKUP_SPECS: Record<string, LookupSpec> = {
  'imprest-types': {
    service: 'QyReceiptsPayments',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
    filter: `Description ne '' and Type eq 'Imprest'`,
    meta: RECEIPTS_PAYMENTS_GL_META,
    fallback: {
      service: 'QyReceipt_Payment_Types',
      valueKeys: ['Code'],
      labelKeys: ['Description', 'Code'],
      filter: `Description ne '' and Type eq 'Imprest'`,
      meta: RECEIPTS_PAYMENTS_GL_META,
    },
  },
  'travel-destinations': {
    service: 'QyTravelDestinations',
    valueKeys: ['DestinationCode', 'Code'],
    labelKeys: ['DestinationName', 'Description', 'DestinationCode'],
  },
  'claim-types': {
    service: 'QyReceiptsPayments',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
    filter: `Type eq 'Claim' and Blocked eq false`,
    meta: RECEIPTS_PAYMENTS_GL_META,
    fallback: {
      service: 'QyReceipt_Payment_Types',
      valueKeys: ['Code'],
      labelKeys: ['Description', 'Code'],
      filter: `Type eq 'Claim' and Blocked eq false`,
      meta: RECEIPTS_PAYMENTS_GL_META,
      fallback: {
        service: 'Receipt_Payment_Types',
        valueKeys: ['Code'],
        labelKeys: ['Description', 'Code'],
        filter: `Type eq 'Claim' and Blocked eq false`,
        meta: RECEIPTS_PAYMENTS_GL_META,
      },
    },
  },
  'petty-cash-types': {
    // BC 1.0.3.632+ — Petty Cash Request expense categories only (not supplier/vendor types).
    service: 'QyPettyCashExpenseTypes',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
    meta: {
      accountNo: ['GLAccount', 'G_L_Account', 'GL_Account'],
      accountName: ['Description'],
    },
    fallback: {
      service: 'PettyCashExpenseTypes',
      valueKeys: ['Code'],
      labelKeys: ['Description', 'Code'],
      meta: {
        accountNo: ['GLAccount', 'G_L_Account', 'GL_Account'],
        accountName: ['Description'],
      },
      fallback: {
        service: 'QyReceiptsPayments',
        valueKeys: ['Code'],
        labelKeys: ['Description', 'Code'],
        filter: `Type eq 'Payment' and Blocked eq false`,
        meta: RECEIPTS_PAYMENTS_GL_META,
      },
    },
  },
  'gl-accounts': {
    service: 'QyGlAccounts',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
    filter: 'DirectPosting eq true',
  },
  // Every G/L account, as the BC lookup on a Purchase Order line's Item G/L Budget Account (UAT-2, 4 Nov).
  'chart-of-accounts': {
    service: 'QyGlAccounts',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
    nameFirst: true,
  },
  locations: {
    service: 'QyLocation',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
  },
  'regular-locations': {
    service: 'QyLocation',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
    filter: 'UseAsInTransit eq false',
  },
  'in-transit-locations': {
    service: 'QyLocation',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
    filter: 'UseAsInTransit eq true',
  },
  customers: {
    service: 'QyCustomer',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
    fallback: {
      service: 'Customer',
      valueKeys: ['No'],
      labelKeys: ['Name', 'No'],
    },
  },
  items: {
    service: 'QyItem',
    valueKeys: ['No'],
    labelKeys: ['Description', 'No'],
    nameFirst: true,
  },
  assets: {
    service: 'QyFixedAssets',
    valueKeys: ['No', 'No_', 'Code'],
    labelKeys: ['Description', 'Name', 'No', 'No_'],
    nameFirst: true,
  },
  'purchase-assets': {
    service: 'QyFixedAssets',
    // Purchase Line.Type = Fixed Asset relates to the stable Fixed Asset No.
    valueKeys: ['No', 'No_'],
    labelKeys: ['Description', 'Name', 'No', 'No_'],
    meta: { assetTag: ['AssetTag', 'Asset_Tag'] },
    nameFirst: true,
  },
  services: {
    service: 'QyGlAccounts',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
    filter: 'DirectPosting eq true',
    nameFirst: true,
  },
  'shipping-agents': {
    service: 'QyShippingAgents',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
  },
  'responsibility-centers': {
    service: 'QyResponsibilityCenters',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
  },
  employees: {
    service: 'QyHREmployee',
    valueKeys: ['No'],
    labelKeys: ['FullName', 'Name', 'No'],
    meta: { jobTitle: ['JobTitle', 'Job_Title'] },
  },
  vehicles: {
    service: 'QyVehicleHeader',
    valueKeys: ['RegistrationNo', 'Registration_No'],
    labelKeys: ['Description', 'RegistrationNo', 'Registration_No'],
  },
  'fuel-cards': {
    service: 'QyFuelCardSetups',
    valueKeys: ['CardNo', 'Card_No'],
    labelKeys: ['CardNo', 'Card_No'],
  },
  vendors: {
    service: 'QyVendorsList',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
  },
  'training-courses': {
    service: 'QyTrainingCourses',
    // The target field is Course Title and is table-related by title in this
    // BC tenant. Sending the display code (for example IND) is rejected.
    valueKeys: ['CourseTittle', 'CourseTitle', 'Course_Title', 'Description', 'CourseCode', 'Course_Code', 'Code'],
    labelKeys: ['CourseTittle', 'CourseTitle', 'Course_Title', 'Description', 'CourseName', 'CourseCode'],
    plainLabel: true,
  },
  'payroll-posting-groups': {
    service: 'QyPREmployeePostingGroups',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
  },
  'bank-accounts': {
    service: 'PgBankAccounts',
    valueKeys: ['No', 'No_'],
    labelKeys: ['Search_Name', 'SearchName', 'Name', 'No', 'No_'],
    plainLabel: true,
  },
  sectors: {
    service: 'QyDimensionValues',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
    match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1'], value: 'SECTOR' },
    plainLabel: true,
  },
  divisions: {
    service: 'PgBranchesList',
    valueKeys: ['Division_Branch_Code', 'DivisionBranchCode', 'Code'],
    labelKeys: ['Division_Branch_Name', 'DivisionBranchName', 'Name', 'Division_Branch_Code'],
    filter: `level eq 'Division'`,
    plainLabel: true,
    fallback: {
      service: 'QyDimensionValues',
      valueKeys: ['Code'],
      labelKeys: ['Name', 'Code'],
      match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1'], value: 'DIV/BRANCH' },
      plainLabel: true,
      fallback: {
        service: 'QyDimensionValues',
        valueKeys: ['Code'],
        labelKeys: ['Name', 'Code'],
        filter: `Global_Dimension_No_ eq 1`,
        plainLabel: true,
        fallback: {
          service: 'QyDimensionValues',
          valueKeys: ['Code'],
          labelKeys: ['Name', 'Code'],
          filter: `Dimension_Code eq 'DIVISION'`,
          plainLabel: true,
          fallback: {
            service: 'QyDimensionValues',
            valueKeys: ['Code'],
            labelKeys: ['Name', 'Code'],
            filter: `Dimension_Code eq 'BRANCH'`,
            plainLabel: true,
            fallback: {
              service: 'QyDimensionValues',
              valueKeys: ['Code'],
              labelKeys: ['Name', 'Code'],
              match: { keys: ['Dimension_Code', 'DimensionCode'], value: 'DIVISION' },
              plainLabel: true,
            },
          },
        },
      },
    },
  },
  departments: {
    // ERP parity: the Requesting Department field relates to the custom
    // "Departments/Districts" table (50935) filtered to level = Department —
    // NOT the raw dimension values. Requires page 51479 "Departments List"
    // published as web service "PgDepartmentsList" in BC.
    // ABH UAT often has DEPART/DIST empty — chain Dimension Code = DEPARTMENT.
    service: 'PgDepartmentsList',
    valueKeys: ['Department_Code', 'DepartmentCode', 'Department_x0020_Code', 'Code'],
    labelKeys: ['Department_Name', 'DepartmentName', 'Department_x0020_Name', 'Name', 'Department_Code'],
    filter: `level eq 'Department'`,
    plainLabel: true,
    fallback: {
      service: 'QyDimensionValues',
      valueKeys: ['Code'],
      labelKeys: ['Name', 'Code'],
      match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1', 'Dimension_Code', 'DimensionCode'], value: 'DEPART/DIST' },
      plainLabel: true,
        fallback: {
          service: 'QyDimensionValues',
          valueKeys: ['Code'],
          labelKeys: ['Name', 'Code'],
          filter: `Global_Dimension_No_ eq 2`,
          plainLabel: true,
          fallback: {
            service: 'QyDimensionValues',
            valueKeys: ['Code'],
            labelKeys: ['Name', 'Code'],
            filter: `Dimension_Code eq 'DEPARTMENT'`,
            plainLabel: true,
            fallback: {
              service: 'QyDimensionValues',
              valueKeys: ['Code'],
              labelKeys: ['Name', 'Code'],
              filter: `DimensionCode eq 'DEPARTMENT'`,
              plainLabel: true,
              fallback: {
                service: 'QyDimensionValues',
                valueKeys: ['Code'],
                labelKeys: ['Name', 'Code'],
                match: { keys: ['Dimension_Code', 'DimensionCode'], value: 'DEPARTMENT' },
                plainLabel: true,
              },
            },
          },
      },
    },
  },
  'posted-receipts': {
    // Cash Receipt No. on Imprest Surrender Details → Posted "Receipts Header".
    // Prefer the Posted Receipts List query; fall back to full receipts header filtered to Posted.
    service: 'QyPostedReceiptsList',
    valueKeys: ['No'],
    labelKeys: ['Received_From', 'ReceivedFrom', 'No', 'Amount_Recieved', 'AmountRecieved'],
    fallback: {
      service: 'QyReceiptsHeader',
      valueKeys: ['No'],
      labelKeys: ['ReceivedFrom', 'Received_From', 'No', 'AmountRecieved'],
      filter: 'Posted eq true',
      fallback: {
        service: 'QyReceipts_Header',
        valueKeys: ['No'],
        labelKeys: ['ReceivedFrom', 'No'],
        filter: 'Posted eq true',
        fallback: {
          service: 'PgPostedReceipts',
          valueKeys: ['No'],
          labelKeys: ['ReceivedFrom', 'No'],
        },
      },
    },
  },
  // Gate Pass source-document dropdowns: only offer documents BC will actually
  // accept (the table's own TableRelation restricts "Transfer No" the same way).
  'gate-pass-store-issue': {
    service: 'QyStoreRequisitionHeader',
    valueKeys: ['No'],
    labelKeys: ['RequestDescription'],
    filter: `Status eq 'Posted'`,
  },
  'gate-pass-transfer-order': {
    // Requires query 50126 "Gate Pass Transfer Shipments" published as web
    // service "QyGatePassTransferShipments" (v1.0.2.372).
    service: 'QyGatePassTransferShipments',
    valueKeys: ['No'],
    labelKeys: ['TransferfromCode'],
    filter: `GatePassNo eq ''`,
  },
  'gate-pass-asset-transfer': {
    // Requires query 50127 "Gate Pass Asset Transfers" published as web
    // service "QyGatePassAssetTransfers" (v1.0.2.372).
    service: 'QyGatePassAssetTransfers',
    valueKeys: ['No'],
    labelKeys: ['AssetDescription'],
    filter: `Status eq 'Approved'`,
  },
}

function lookupLabel(row: ODataRecord, spec: LookupSpec, value: string) {
  const description = text(row, spec.labelKeys, value)
  if (spec.plainLabel) return description
  if (spec.nameFirst) return description === value ? value : `${description} (${value})`
  return description === value ? value : `${value} - ${description}`
}

function lookupMatches(row: ODataRecord, spec: LookupSpec) {
  if (!spec.match) return true
  return text(row, spec.match.keys).trim().toUpperCase() === spec.match.value.toUpperCase()
}

const frontendModules = [
  'imprest',
  'imprestSurrender',
  'staffClaim',
  'pettyCash',
  'pettyCashReplenishment',
  'storeRequisition',
  'purchaseRequisition',
  'fuelRequest',
  'transport',
  'maintenance',
  'transferOrder',
  'training',
  'salaryAdvance',
  'gatePass',
  'leave',
] as const satisfies readonly SupportedFrontendModule[]

type SupportedFrontendModuleAlias = (typeof frontendModules)[number]

function isSupportedModule(value: string): value is SupportedFrontendModuleAlias {
  return isSupportedFrontendModule(value)
}

function parseRequestId(id: string) {
  const trimmed = id.trim()
  const lower = trimmed.toLowerCase()
  const module = [...frontendModules]
    .sort((left, right) => right.length - left.length)
    .find((candidate) => lower.startsWith(`${candidate.toLowerCase()}-`))
  if (!module) throw portalError(`Unsupported request id: ${id}`, 400, 'UNSUPPORTED_MODULE')
  return { module, no: trimmed.slice(module.length + 1) }
}

function parseProcurementProcess(raw: unknown) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>
  const textValue = String(raw ?? '').trim()
  if (!textValue) return {}
  try {
    const parsed = JSON.parse(textValue) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    /* BC sometimes returns unquoted text */
  }
  return { raw: textValue }
}

function requestDetailLines(detail: Record<string, unknown>) {
  const lines = detail.lines
  return Array.isArray(lines) ? (lines as Array<Record<string, unknown>>) : []
}

export type StoreStockLineCheck = {
  itemNo: string
  itemName: string
  requested: number
  available: number
  sufficient: boolean
  /** True when ESSP free-text line is not yet mapped to a real BC Item No. */
  needsBcMapping: boolean
}

export type StoreStockCheckResult = {
  issuingStore: string
  allAvailable: boolean
  needsBcPrep: boolean
  prepHints: string[]
  lines: StoreStockLineCheck[]
}

export async function fetchItemLocationBalance(itemNo: string, locationCode: string) {
  const normalizedItem = String(itemNo ?? '').trim()
  const normalizedLocation = String(locationCode ?? '').trim()
  if (!normalizedItem || !normalizedLocation) return 0
  const rows = (await fetchOData('QyItemLedgerEntry', {
    $filter: `ItemNo eq '${odataString(normalizedItem)}' and LocationCode eq '${odataString(normalizedLocation)}'`,
  })) as ODataRecord[] | null
  const balance = Array.isArray(rows)
    ? rows.reduce((sum, entry) => sum + Number(entry?.Quantity ?? 0), 0)
    : 0
  return Math.max(0, Math.round(balance))
}

/** Dashboard donut: map BC/portal statuses into a small set of workflow buckets. */
function dashboardWorkflowBucket(status: unknown) {
  const value = String(status ?? '')
    .trim()
    .toLowerCase()
  if (!value) return 'Draft'
  if (/(reject|cancel|denied)/.test(value)) return 'Rejected'
  if (/(return|sent.?back)/.test(value)) return 'Returned'
  if (/(pending|open|submitted|await)/.test(value)) return 'Pending'
  if (/(draft|new)/.test(value)) return 'Draft'
  if (/(post|approv|releas|complete|closed|paid|issued)/.test(value)) return 'Posted'
  return 'Posted'
}

const DASHBOARD_LOW_STOCK_QTY = 5

/**
 * Stock on hand for the dashboard: open item ledger remaining qty, grouped by item.
 * Fails soft when the Item Ledger query is unavailable.
 */
async function buildDashboardStockAvailability() {
  try {
    const rows = (await fetchOData('QyItemLedgerEntry', {
      $filter: `Open eq true and RemainingQuantity gt 0`,
      $top: 4000,
    }).catch(() => null)) as ODataRecord[] | null
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        available: false,
        stockOnHand: 0,
        activeItems: 0,
        lowStock: [] as Array<{
          itemNo: string
          description: string
          quantity: number
          locationCode: string
        }>,
      }
    }
    type Agg = { itemNo: string; description: string; quantity: number; locationCode: string }
    const byItem = new Map<string, Agg>()
    for (const row of rows) {
      const itemNo = text(row, ['ItemNo', 'Item_No', 'No'])
      if (!itemNo) continue
      const qty = Math.max(0, number(row, ['RemainingQuantity', 'Remaining_Quantity', 'Quantity']))
      if (!(qty > 0)) continue
      const locationCode = text(row, ['LocationCode', 'Location_Code', 'Location'])
      const existing = byItem.get(itemNo)
      if (existing) {
        existing.quantity += qty
        if (!existing.description) existing.description = text(row, ['Description', 'ItemDescription'])
        if (!existing.locationCode && locationCode) existing.locationCode = locationCode
      } else {
        byItem.set(itemNo, {
          itemNo,
          description: text(row, ['Description', 'ItemDescription'], itemNo),
          quantity: qty,
          locationCode,
        })
      }
    }
    const items = [...byItem.values()]
    const stockOnHand = items.reduce((sum, item) => sum + item.quantity, 0)
    const lowStock = items
      .filter((item) => item.quantity > 0 && item.quantity <= DASHBOARD_LOW_STOCK_QTY)
      .toSorted((a, b) => a.quantity - b.quantity || a.itemNo.localeCompare(b.itemNo))
      .slice(0, 8)
      .map((item) => ({
        itemNo: item.itemNo,
        description: item.description,
        quantity: Math.round(item.quantity * 100) / 100,
        locationCode: item.locationCode,
      }))
    return {
      available: true,
      stockOnHand: Math.round(stockOnHand * 100) / 100,
      activeItems: items.length,
      lowStock,
    }
  } catch {
    return {
      available: false,
      stockOnHand: 0,
      activeItems: 0,
      lowStock: [] as Array<{
        itemNo: string
        description: string
        quantity: number
        locationCode: string
      }>,
    }
  }
}

function storeLineIsItem(line: Record<string, unknown>) {
  const type = String(line.type ?? '1').trim().toLowerCase()
  return type !== '2' && type !== 'asset'
}

/** Requester lines stay unmapped until Operations replaces them with a real BC item. */
/** BC Issue Stage: blank, Prepared by Store, Accepted by Manager, In Transit, Received. */
export function storeIssueStageCode(value: unknown) {
  const text = String(value ?? '').trim().toLowerCase()
  if (!text || text === '0' || text === '_') return ''
  if (text.includes('prepared') || text === '1') return 'PREPARED'
  if (text.includes('accepted') || text === '2') return 'ACCEPTED'
  if (text.includes('transit') || text === '3') return 'TRANSIT'
  if (text.includes('received') || text === '4') return 'RECEIVED'
  return ''
}

function storeDocumentInput(
  detail: {
    requestNo: string
    makerName?: string
    makerEmployeeNo?: string
    departmentName?: string
    createdAt?: string
    title?: string
    payload?: ODataRecord
  },
  documentKind: 'requisition' | 'borrowing',
) {
  const payload = (detail.payload ?? {}) as ODataRecord
  const lines = Array.isArray(payload.lines) ? (payload.lines as Array<Record<string, unknown>>) : []
  return {
    documentKind,
    requestNo: detail.requestNo,
    storeIssueNo: String(payload.StoreIssueNo ?? payload.SRNNo ?? ''),
    requisitionType: String(payload.RequisitionType ?? payload.StoreRequisitionType ?? ''),
    requestDate: String(payload.Requestdate ?? detail.createdAt ?? ''),
    requiredDate: String(payload.RequiredDate ?? ''),
    issueDate: String(payload.IssueDate ?? ''),
    requesterName: String(detail.makerName ?? payload.RequestedBy ?? ''),
    employeeNo: String(detail.makerEmployeeNo ?? payload.EmployeeNo ?? ''),
    division: String(payload.GlobalDimension1Code ?? ''),
    functionName: String(payload.FunctionName ?? ''),
    department: String(payload.DepartmentName ?? detail.departmentName ?? ''),
    issuingStore: String(payload.IssuingStore ?? ''),
    purpose: String(payload.Justification ?? detail.title ?? ''),
    lines: storeBorrowingLines(lines),
  }
}

function storeBorrowingLines(lines: Array<Record<string, unknown>>) {
  const mapped = lines.map((line) => ({
    itemNo: String(line.itemNo ?? ''),
    description: String(line.description ?? line.itemName ?? ''),
    unitOfMeasure: String(line.unitOfMeasure ?? ''),
    quantityRequested: String(line.quantityRequested ?? line.quantity ?? ''),
    quantityIssued: String(line.quantityIssued ?? line.quantityToIssue ?? ''),
    lineRole: String(line.lineRole ?? line.ABHLineRole ?? ''),
  }))
  const offers = mapped.filter((line) => /store offer|^1$/i.test(line.lineRole))
  return (offers.length ? offers : mapped).map(({ lineRole: _role, ...line }) => line)
}

async function approvedStoreDocument(requestId: string, authUser: AuthUser) {
  const { module } = parseRequestId(requestId)
  if (module !== 'storeRequisition') {
    throw portalError('This document is only available for a store requisition', 422)
  }
  const detail = await requestDetail(requestId, authUser)
  const status = String(detail.status ?? '').trim().toLowerCase()
  if (!['approved', 'released', 'posted'].includes(status)) {
    throw portalError('Download the requisition after it is approved.', 409, 'STORE_DOCUMENT_NOT_READY')
  }
  return detail
}

/** Store Keeper actions on the Store Offer (BC 1.0.3.545 portal methods). */
const STORE_KEEPER_OFFER_ACTIONS = ['ADD_STORE_OFFER', 'REMOVE_STORE_OFFER', 'OFFER_ANOTHER_ITEM', 'CLOSE_REQUEST']

function sendPdf(res: Response, pdf: Buffer, fileName: string) {
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
  res.send(pdf)
}

/**
 * The Business Central report itself (Item Borrowing Form or Store Issue / GIV), so the
 * portal shows the same form as BC. `pdf` is null when BC could not produce it.
 */
async function storeRequisitionBcPdf(requestNo: string, documentKind: 'BORROWING' | 'GIV') {
  try {
    const { returnValue } = await callSoapMethod('PortalStoreRequisitionPdf', { requestNo, documentKind })
    const pdf = Buffer.from(String(returnValue ?? '').trim(), 'base64')
    return { pdf: pdf.subarray(0, 4).toString() === '%PDF' ? pdf : null, error: '' }
  } catch (error) {
    return { pdf: null, error: error instanceof Error ? error.message : String(error) }
  }
}

async function callStoreIssueHandoff(
  method: string,
  requestNo: string,
  actorUserID: string,
  extra: Record<string, unknown> = {},
) {
  try {
    return await callSoapMethod(method, { requestNo, actorUserID, ...extra })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    // Only a BC app without the method ("Method 'X' is invalid"); every other BC message (e.g. BC
    // 1.0.3.591: the asset is with an employee / in another store) is shown as BC wrote it.
    if (new RegExp(`Method '${method}' is invalid|${method}.*(not found|not published)`, 'i').test(message)) {
      throw portalError(
        `Publish Business Central 1.0.3.545 (store steps in the portal) before this step. The portal is calling ${method}.`,
        502,
        'STORE_HANDOFF_NOT_PUBLISHED',
      )
    }
    throw error
  }
}

export function portalUserIsStoreManager(authUser: FacilityAuth) {
  const text = [authUser.jobTitle, authUser.department, authUser.departmentName, ...(authUser.roles ?? [])]
    .map((value) => String(value ?? '').trim().toLowerCase())
    .filter(Boolean)
    .join(' ')
  return /\bstore\s*manager\b|\bstores\s*manager\b|\bmain\s*store\b|\bstoremanager\b/.test(text)
}

export function storeLineNeedsBcMapping(itemNo: string) {
  const code = itemNo.trim()
  return !code || /^PORTAL-/i.test(code)
}

export function storePrepHints(
  issuingStore: string,
  lines: Array<{ needsBcMapping?: boolean }>,
) {
  const hints: string[] = []
  if (!lines.length) hints.push('Add at least one item line before the stock decision.')
  if (!issuingStore) hints.push('Set Issuing Store on the Store Requisition header.')
  if (lines.some((line) => line.needsBcMapping)) {
    hints.push('Replace each PORTAL-* line with a real Item No.')
  }
  if (hints.length) hints.push('Confirm on-hand quantity at that location.')
  return hints
}

export async function buildStoreRequisitionStockCheck(
  payload: ODataRecord,
  lines: Array<Record<string, unknown>>,
): Promise<StoreStockCheckResult> {
  const issuingStore = text(payload, ['IssuingStore', 'Issuing_Store', 'issuingStore'])
  // As in BC: once the storekeeper added a Store Offer, only the offered items are issued.
  const offerLines = lines.filter((line) => /offer/i.test(String(line.lineRole ?? line.ABHLineRole ?? '')))
  const issueLines = offerLines.length ? offerLines : lines
  const itemLines = issueLines.filter((line) => storeLineIsItem(line))
  // BC 1.0.3.591: asset cards offered by the store are issued as they are (no stock to check), so a
  // request with only Asset offer lines is ready for the issue.
  const assetOffersOnly = offerLines.length > 0 && itemLines.length === 0
  const checks: StoreStockLineCheck[] = await Promise.all(
    itemLines.map(async (line) => {
      const itemNo = text(line as ODataRecord, ['itemNo', 'ItemNo', 'No'])
      const requested = Math.max(
        0,
        Number(line.quantityRequested ?? line.quantity ?? 0),
      )
      const needsBcMapping = storeLineNeedsBcMapping(itemNo)
      const available =
        !needsBcMapping && issuingStore
          ? await fetchItemLocationBalance(itemNo, issuingStore)
          : 0
      return {
        itemNo,
        itemName: text(line as ODataRecord, ['itemName', 'Description', 'description']),
        requested,
        available,
        needsBcMapping,
        sufficient:
          !needsBcMapping && Boolean(issuingStore) && requested > 0 && available >= requested,
      }
    }),
  )
  const needsBcPrep =
    !issuingStore || (checks.length === 0 && !assetOffersOnly) || checks.some((entry) => entry.needsBcMapping)
  return {
    issuingStore,
    needsBcPrep,
    prepHints: storePrepHints(issuingStore, checks),
    allAvailable:
      !needsBcPrep && (assetOffersOnly || (checks.length > 0 && checks.every((entry) => entry.sufficient))),
    lines: checks,
  }
}

function formatStoreStockFailure(stockCheck: Awaited<ReturnType<typeof buildStoreRequisitionStockCheck>>) {
  const shortages = stockCheck.lines.filter((line) => !line.sufficient && !line.needsBcMapping)
  if (stockCheck.needsBcPrep) {
    const hints = stockCheck.prepHints.length
      ? ` ${stockCheck.prepHints.join(' ')}`
      : ''
    return `Finish Business Central prep before recording the stock decision.${hints}`
  }
  if (!stockCheck.issuingStore) {
    return 'Issuing Store has not been assigned. Operations/Store must assign the fulfillment location in Business Central before recording the stock decision.'
  }
  if (!shortages.length) {
    return 'Stock is not available at the issuing store for one or more items.'
  }
  const detail = shortages
    .map(
      (line) =>
        `${line.itemNo || line.itemName}: available ${line.available}, requested ${line.requested} at ${stockCheck.issuingStore}`,
    )
    .join('; ')
  return `Stock is not available at ${stockCheck.issuingStore} (${detail}). Use Stock not available — Purchase Request.`
}

type FacilityProcessRole = 'operations' | 'procurement' | 'finance' | 'auditor'
type FacilityAuth = Pick<AuthUser, 'roles' | 'jobTitle' | 'department' | 'departmentName'>

/** Derive only the four business roles that own an ABH purchase-process stage. */
export function facilityProcessRoles(authUser: FacilityAuth): FacilityProcessRole[] {
  const roleText = (authUser.roles ?? [])
    .map((role) => String(role).trim().toLowerCase())
    .filter(Boolean)
  const assignment = [authUser.jobTitle, authUser.department, authUser.departmentName]
    .map((value) => String(value ?? '').trim().toLowerCase())
    .filter(Boolean)
    .join(' ')
  const allText = [...roleText, assignment].join(' ')
  const resolved = new Set<FacilityProcessRole>()

  if (
    /(^|[^a-z])(operations?|ops|store|storekeeper|warehouse|inventory)([^a-z]|$)/.test(
      allText,
    )
  ) {
    resolved.add('operations')
  }
  if (/(^|[^a-z])(procurement|proc|purchase|purchasing|buyer)([^a-z]|$)/.test(allText)) {
    resolved.add('procurement')
  }
  if (/(^|[^a-z])(finance|administration|accounts?|accounting|accountant)([^a-z]|$)/.test(allText)) {
    resolved.add('finance')
  }
  if (/(^|[^a-z])(auditor|audit)([^a-z]|$)/.test(allText)) {
    resolved.add('auditor')
  }
  return [...resolved]
}

export function canManagePurchaseStock(authUser: FacilityAuth) {
  return facilityProcessRoles(authUser).includes('operations')
}

export function canViewPurchaseProcess(authUser: FacilityAuth & { userID?: string }) {
  return (
    facilityProcessRoles(authUser).length > 0 ||
    hasBcLocalPurchaseRole(cachedLocalPurchaseAccess(authUser))
  )
}

/**
 * Store-originated LPRs: Store/Procurement (as in 1.0.3.382) plus the users BC's ABH Local Proc
 * Setup names (FAD, Technical, Finance Checker, CEO) — only once Local Purchase is live in BC.
 */
function canViewLocalPurchase(authUser: FacilityAuth & { userID?: string }) {
  return canViewStoreProcess(authUser) || hasBcLocalPurchaseRole(cachedLocalPurchaseAccess(authUser))
}

// Store LPR or not, per purchase document. BC copies the employee's own description and purpose
// onto the LPR, so the text match alone misses real LPRs; BC's Local Purchase chain says it for sure
// (an LPR carries its store requisition number). The answer never changes, so it is kept.
const storeLprDocuments = new Map<string, { isLpr: boolean; at: number }>()
const STORE_LPR_RETRY_MS = 10 * 60_000

async function isStoreLprDocument(documentNo: string, now = Date.now()) {
  const key = documentNo.trim().toUpperCase()
  if (!key) return false
  const known = storeLprDocuments.get(key)
  if (known && (known.isLpr || known.at === 0 || now - known.at < STORE_LPR_RETRY_MS)) return known.isLpr
  try {
    const result = await callSoapMethod('PortalLocalPurchaseChain', { documentNo: key })
    const isLpr = Boolean(String(parseSoapJson(result.returnValue).storeRequisitionNo ?? '').trim())
    storeLprDocuments.set(key, { isLpr, at: 0 })
    return isLpr
  } catch {
    // Older BC app or an unknown document: treat as not an LPR and ask again later.
    storeLprDocuments.set(key, { isLpr: false, at: now })
    return false
  }
}

/** A store-originated LPR shown to Store / Local Purchase users (FAD, Operations Manager, officers…). */
async function storeLprVisible(row: ODataRecord, spec: ModuleSpec, authUser: AuthUser) {
  if (spec.module !== 'purchase-requisition' || !canViewLocalPurchase(authUser)) return false
  if (storeOriginatedPurchaseVisible(row, spec, true)) return true
  return isStoreLprDocument(text(row, ['No', 'No_', 'no']))
}

/** Runs `check` over the rows a few at a time (BC SOAP calls). */
async function rowsPassing<T>(rows: T[], check: (row: T) => Promise<boolean>, concurrency = 6) {
  const keep = new Array<boolean>(rows.length).fill(false)
  let next = 0
  const worker = async () => {
    while (next < rows.length) {
      const index = next++
      keep[index] = await check(rows[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, worker))
  return rows.filter((_, index) => keep[index])
}

/** Resolve (and cache) BC Local Purchase access before purchase-requisition visibility checks. */
async function warmLocalPurchaseAccess(module: string, authUser: AuthUser) {
  if (module === 'purchaseRequisition') {
    await Promise.all([
      resolveLocalPurchaseAccess(authUser, callSoapMethod),
      resolveStoreRoles(callSoapMethod, String(authUser.userID ?? '')).catch(() => null),
    ])
  }
  if (module === 'storeRequisition') await resolveStoreRoles(callSoapMethod, String(authUser.userID ?? ''))
}

function canViewStoreProcess(authUser: FacilityAuth & { userID?: string }) {
  const roles = facilityProcessRoles(authUser)
  if (roles.includes('operations') || roles.includes('procurement')) return true
  // Store Manager / Store Keeper assigned in BC (Warehouse Employees, store cards).
  const bcRoles = cachedStoreRoles(String(authUser.userID ?? ''))
  return Boolean(bcRoles?.storeManager || bcRoles?.storeKeeper)
}

/**
 * Store Manager and Store Keeper for the store steps: the portal job title / roles, or what
 * BC assigns (Warehouse Employees for the central store or a store card's Store Manager).
 */
async function storeUserRoles(authUser: AuthUser) {
  const bcRoles = await resolveStoreRoles(callSoapMethod, String(authUser.userID ?? ''))
  const manager = portalUserIsStoreManager(authUser) || Boolean(bcRoles?.storeManager)
  const keeper = canManagePurchaseStock(authUser) || manager || Boolean(bcRoles?.storeKeeper)
  return {
    manager,
    keeper,
    // The keeper's own step (add the item, Submit to Store Manager, Request for LPR) is never
    // done by the Store Manager, who only reviews what the keeper submitted.
    keeperStep: keeper && !manager,
  }
}

interface FacilityActionRule {
  roles: FacilityProcessRole[]
  commentRequired?: boolean
}

const PURCHASE_PROCESS_ACTION_RULES: Record<string, Record<string, FacilityActionRule>> = {
  PURCHASE_SOURCING: { START_PURCHASE: { roles: ['procurement'] } },
  LPR_PREPARATION: { LINK_LPR: { roles: ['procurement'] } },
  RFQ: { LINK_RFQ: { roles: ['procurement'] } },
  EVALUATION: { EVALUATION_COMPLETE: { roles: ['procurement'] } },
  PROCUREMENT_APPROVAL: {
    PROCUREMENT_APPROVED: { roles: ['finance'] },
    PROCUREMENT_RETURNED: { roles: ['finance'], commentRequired: true },
  },
  PURCHASE_APPROVAL: {
    PURCHASE_APPROVED: { roles: ['finance'] },
    PURCHASE_RETURNED: { roles: ['finance'], commentRequired: true },
  },
  LPR_CORRECTION: { LPR_RESUBMITTED: { roles: ['procurement'] } },
  PO: { LINK_PO: { roles: ['procurement'] } },
  PO_APPROVAL: {
    PO_APPROVED: { roles: ['finance'] },
    PO_RETURNED: { roles: ['finance'], commentRequired: true },
  },
  PO_CORRECTION: { PO_RESUBMITTED: { roles: ['procurement'] } },
  INVOICE: { LINK_INVOICE: { roles: ['procurement'] } },
  PAYMENT_APPROVAL: {
    PAYMENT_APPROVED: { roles: ['finance'] },
    PAYMENT_RETURNED: { roles: ['finance'], commentRequired: true },
  },
  INVOICE_CORRECTION: { INVOICE_RESUBMITTED: { roles: ['procurement'] } },
  PAYMENT: { LINK_PAYMENT: { roles: ['finance'] } },
  DELIVERY: { DELIVERY_CONFIRMED: { roles: ['procurement'] } },
  GRV: { LINK_GRV: { roles: ['operations'] } },
  GRN: { LINK_GRN: { roles: ['operations'] } },
  AUDIT_REVIEW: {
    AUDIT_APPROVED: { roles: ['auditor'] },
    AUDIT_RETURNED: { roles: ['auditor'], commentRequired: true },
  },
  AUDIT_RETURNED: {
    AUDIT_RESUBMITTED: { roles: ['procurement', 'operations'] },
  },
  // Kept for already-started records created by the previous AL flow.
  ADMIN_FINANCE_REVIEW: {
    FINANCE_REVIEWED: { roles: ['finance'] },
    FINANCE_RETURNED: { roles: ['finance'], commentRequired: true },
  },
}

const STORE_PROCESS_ACTION_RULES: Record<string, Record<string, FacilityActionRule>> = {
  STOCK_CHECK: {
    STOCK_AVAILABLE: { roles: ['operations'] },
    STOCK_UNAVAILABLE: { roles: ['operations'] },
    /** Local Purchase step 5: Store Keeper confirms the item is unavailable (Store Manager starts the LPR). */
    REQUEST_FOR_LPR: { roles: ['operations'] },
  },
  /** Local Purchase step 6: Store Manager starts the LPR — project first, then BC assigns the officer. */
  LPR_REQUESTED: {
    START_LPR: { roles: ['operations'] },
    /** UAT-2 (BC 1.0.3.587): the Store Manager returns the Request for LPR to the Store Keeper, with the reason. */
    SEND_BACK_LPR_REQUEST: { roles: ['operations'], commentRequired: true },
  },
  /** After LPR/GRN, Store Keeper issues GIV from received stock. */
  PROCUREMENT_REQUEST: {
    ISSUE_AFTER_LPR: { roles: ['operations'] },
  },
  STOCK_RECHECK: {
    ISSUE_AFTER_LPR: { roles: ['operations'] },
    STOCK_AVAILABLE: { roles: ['operations'] },
    STOCK_UNAVAILABLE: { roles: ['operations'] },
    REQUEST_FOR_LPR: { roles: ['operations'] },
  },
}

function assertFacilityActionAllowed(
  authUser: FacilityAuth,
  stageCode: string,
  actionCode: string,
  actionComment: string,
  rules: Record<string, Record<string, FacilityActionRule>>,
) {
  const stage = stageCode.trim().toUpperCase()
  const action = actionCode.trim().toUpperCase()
  if (!stage || !action) {
    throw portalError('Business Central stage and actionCode are required.', 422, 'PROCESS_ACTION_REQUIRED')
  }
  const rule = rules[stage]?.[action]
  if (!rule) {
    throw portalError(
      `${action} is not valid while the request is at ${stage}. Refresh the request and try again.`,
      409,
      'INVALID_PROCESS_TRANSITION',
    )
  }
  const roles = facilityProcessRoles(authUser)
  if (!rule.roles.some((role) => roles.includes(role))) {
    throw portalError(
      `Your Business Central role is not authorized to perform ${action} at ${stage}.`,
      403,
      'PROCESS_ACTION_FORBIDDEN',
    )
  }
  if (rule.commentRequired && !actionComment.trim()) {
    throw portalError(
      'A reason is required when returning a request for correction.',
      422,
      'PROCESS_ACTION_COMMENT_REQUIRED',
    )
  }
  return action
}

export function assertPurchaseProcessActionAllowed(
  authUser: FacilityAuth,
  stageCode: string,
  actionCode: string,
  actionComment = '',
) {
  return assertFacilityActionAllowed(
    authUser,
    stageCode,
    actionCode,
    actionComment,
    PURCHASE_PROCESS_ACTION_RULES,
  )
}

export function assertStoreProcessActionAllowed(
  authUser: FacilityAuth,
  stageCode: string,
  actionCode: string,
  actionComment = '',
) {
  return assertFacilityActionAllowed(
    authUser,
    stageCode,
    actionCode,
    actionComment,
    STORE_PROCESS_ACTION_RULES,
  )
}

function procurementStageCode(process: Record<string, unknown>) {
  return String(process.stageCode ?? process.StageCode ?? process.stage ?? '').trim().toUpperCase()
}

export type ProcurementLinkKind = 'lpr' | 'rfq' | 'po' | 'invoice' | 'payment' | 'grv' | 'grn' | 'gin'

export interface ProcurementLinkOption {
  no: string
  label: string
  preferred?: boolean
}

function procurementLinkKindForStage(stage: string): ProcurementLinkKind | null {
  switch (stage.trim().toUpperCase()) {
    case 'LPR_PREPARATION':
      return 'lpr'
    case 'RFQ':
      return 'rfq'
    case 'PO':
      return 'po'
    case 'INVOICE':
      return 'invoice'
    case 'PAYMENT':
      return 'payment'
    case 'GRN':
      return 'grn'
    case 'GRV':
      return 'grv'
    case 'GIN_ISSUE':
      return 'gin'
    default:
      return null
  }
}

function purchaseHeaderDocTypeForLink(kind: ProcurementLinkKind): string | null {
  if (kind === 'rfq' || kind === 'lpr') return 'Quote'
  if (kind === 'po') return 'Order'
  if (kind === 'invoice') return 'Invoice'
  return null
}

async function fetchPurchaseHeadersByDocumentType(documentType: string, top = 40) {
  const rows = (await fetchOData('QyPurchaseHeader', {
    $filter: `DocumentType eq '${odataString(documentType)}'`,
    $top: top,
  }).catch(() => [])) as ODataRecord[]
  return Array.isArray(rows) ? rows : []
}

function purchaseHeaderMatchesRequisition(row: ODataRecord, prNo: string) {
  const wanted = prNo.trim().toUpperCase()
  if (!wanted) return false
  const values = [
    text(row, [
      'PurchaseRequisitionNo',
      'Purchase_Requisition_No',
      'RequisitionNo',
      'Requisition_No',
      'PurchRequisitionNo',
      'RequestNo',
      'Request_No',
    ]),
    text(row, ['Justification', 'Purpose', 'PostingDescription', 'Posting_Description', 'RequestDescription']),
  ]
  return values.some((value) => value.toUpperCase().includes(wanted))
}

function mapPurchaseHeaderLinkOption(row: ODataRecord, preferred: boolean): ProcurementLinkOption | null {
  const no = text(row, ['No', 'No_', 'DocumentNo', 'Document_No'])
  if (!no) return null
  const vendor =
    text(row, [
      'BuyfromVendorName',
      'Buy_from_Vendor_Name',
      'BuyFromVendorName',
      'VendorName',
      'Vendor_Name',
      'PaytoName',
      'Pay_to_Name',
    ]) || text(row, ['BuyfromVendorNo', 'Buy_from_Vendor_No', 'BuyFromVendorNo'])
  const status = text(row, ['Status'])
  const parts = [no]
  if (vendor) parts.push(vendor)
  if (status) parts.push(status)
  return { no, label: parts.join(' · '), preferred }
}

/**
 * Portal link dropdown options for Phase 4 document numbers.
 * Prefers quotes/orders whose Purchase Requisition No. (or text) mentions this PR.
 */
export async function listProcurementLinkOptions(
  prNo: string,
  stageOrKind: string,
): Promise<{ kind: ProcurementLinkKind; options: ProcurementLinkOption[] } | null> {
  const kind =
    procurementLinkKindForStage(stageOrKind) ??
    (['lpr', 'rfq', 'po', 'invoice', 'payment', 'grv', 'grn', 'gin'].includes(stageOrKind.toLowerCase())
      ? (stageOrKind.toLowerCase() as ProcurementLinkKind)
      : null)
  if (!kind) return null

  const byNo = new Map<string, ProcurementLinkOption>()
  const add = (option: ProcurementLinkOption | null) => {
    if (!option?.no) return
    const key = option.no.trim().toUpperCase()
    const existing = byNo.get(key)
    if (!existing || (option.preferred && !existing.preferred)) byNo.set(key, option)
  }

  if (kind === 'lpr' && prNo) {
    add({ no: prNo, label: `${prNo} (this purchase request / LPR)`, preferred: true })
  }

  const documentType = purchaseHeaderDocTypeForLink(kind)
  if (documentType) {
    const rows = await fetchPurchaseHeadersByDocumentType(documentType)
    const matched = rows.filter((row) => purchaseHeaderMatchesRequisition(row, prNo))
    const preferredRows = matched.length > 0 ? matched : rows.slice(0, 15)
    for (const row of preferredRows) {
      const preferred = purchaseHeaderMatchesRequisition(row, prNo) || text(row, ['No', 'No_']) === prNo
      add(mapPurchaseHeaderLinkOption(row, preferred))
    }
  }

  const options = [...byNo.values()].sort((a, b) => {
    if (Boolean(a.preferred) !== Boolean(b.preferred)) return a.preferred ? -1 : 1
    return a.no.localeCompare(b.no)
  })
  return { kind, options }
}

export function storeRequisitionIsAsset(row: ODataRecord) {
  const raw = text(row, [
    'StoreRequisitionType',
    'Store_Requisition_Type',
    'RequestType',
    'Request_Type',
    'RequisitionType',
  ]).trim().toLowerCase()
  if (!raw) return false
  if (/^\d+$/.test(raw)) return Number(raw) === 1 || Number(raw) === 2
  return raw.includes('asset')
}

/**
 * A BC employee can have more than one User Setup record. Approval Entry
 * `Approver ID` references User Setup `User ID`, so only User IDs belonging to
 * the logged-in employee are valid approval identities. Never include the row's
 * `Approver ID`: that field names the user's manager/next approver, not an alias
 * of the current user.
 */
const approverIdCandidateCache = new Map<string, { ids: string[]; at: number }>()

export function approvalIdentityIdsFromUserSetupRows(rows: ODataRecord[]): string[] {
  const ids = new Set<string>()
  for (const row of rows) {
    const userId = text(row, ['UserID', 'User_ID']).trim()
    if (userId) ids.add(userId)
  }
  return [...ids]
}

async function approverIdCandidates(authUser: AuthUser): Promise<string[]> {
  const ids = new Set<string>()
  const add = (value: unknown) => {
    const trimmed = String(value ?? '').trim()
    if (trimmed) ids.add(trimmed)
  }
  add(authUser.userID)

  // When an employee has an explicit BC identity mapping, do not expand the
  // authorization set from duplicate User Setup rows. This is the production
  // guard that prevents Hermon from ever actioning a Tesfaye Approval Entry.
  const configuredId = config.BC_BC_USER_ID_BY_EMPNO.get(
    authUser.employeeNo.trim().toUpperCase(),
  )
  if (configuredId) {
    add(configuredId)
    return [...ids]
  }

  const cacheKey = `${authUser.userID}|${authUser.employeeNo}`
  const cached = approverIdCandidateCache.get(cacheKey)
  if (cached && Date.now() - cached.at < 5 * 60_000) {
    for (const id of cached.ids) add(id)
    return [...ids]
  }

  if (authUser.employeeNo) {
    const rows = (await fetchOData('QyUserSetup', {
      $filter: `EmployeeNo eq '${odataString(authUser.employeeNo)}'`,
      $top: 50,
    }).catch(() => [])) as ODataRecord[] | null
    for (const id of approvalIdentityIdsFromUserSetupRows(Array.isArray(rows) ? rows : [])) add(id)
  }

  const resolved = [...ids]
  approverIdCandidateCache.set(cacheKey, { ids: resolved, at: Date.now() })
  return resolved
}

/** OData `(ApproverID eq 'a' or ApproverID eq 'b' ...)` clause for every identity. */
function approverIdFilterClause(ids: string[]): string {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  if (!unique.length) return `ApproverID eq ''`
  if (unique.length === 1) return `ApproverID eq '${odataString(unique[0]!)}'`
  return `(${unique.map((id) => `ApproverID eq '${odataString(id)}'`).join(' or ')})`
}

async function fetchApproverEntriesForDocument(no: string, authUser: AuthUser) {
  const clause = approverIdFilterClause(await approverIdCandidates(authUser))
  const rows = (await fetchOData('QyApprovalEntry', {
    $filter: `DocumentNo eq '${odataString(no)}' and ${clause}`,
  })) as ODataRecord[] | null
  return Array.isArray(rows) ? rows : []
}

/** Full workflow trail for a document (all approvers), not only the signed-in user. */
async function fetchAllApprovalEntriesForDocument(no: string, anchor?: ODataRecord) {
  const rows = (await fetchOData('QyApprovalEntry', {
    $filter: `DocumentNo eq '${odataString(no)}'`,
    $top: 200,
  }).catch(() => [])) as ODataRecord[] | null
  const workflowEntries = selectApprovalWorkflowEntries(
    Array.isArray(rows) ? rows : [],
    anchor,
  )
  return enrichLeaveApprovalEntries(workflowEntries)
}

function approvalEntryStatus(row: ODataRecord) {
  return text(row, ['Status'], 'Open')
}

/** Document outcome from all approval entries — Rejected wins over personal Approved. */
function documentOutcomeFromApprovalEntries(entries: ODataRecord[]) {
  if (sentBackApprovalEntry(entries)) return 'Returned'
  if (entries.some((row) => approvalEntryStatus(row) === 'Rejected')) return 'Rejected'
  if (
    entries.length > 0 &&
    entries.every((row) => {
      const status = approvalEntryStatus(row)
      return status === 'Approved' || status === 'Canceled' || status === 'Cancelled'
    })
  ) {
    return 'Approved'
  }
  if (entries.some((row) => approvalEntryStatus(row) === 'Open')) return 'Pending Approval'
  return ''
}

/** Every Approval Entry of these documents with its Approval Comments, by document No. */
async function approvalEntriesByDocument(documentNos: string[]) {
  const unique = [...new Set(documentNos.map((no) => no.trim()).filter(Boolean))]
  const chunks: string[][] = []
  for (let offset = 0; offset < unique.length; offset += 15) chunks.push(unique.slice(offset, offset + 15))
  const byDocument = new Map<string, ODataRecord[]>()
  const loadChunk = async (chunk: string[]) => {
    const docFilter = chunk.map((no) => `DocumentNo eq '${odataString(no)}'`).join(' or ')
    const rows = ((await fetchOData('QyApprovalEntry', {
      $filter: `(${docFilter})`,
      $top: 1000,
    }).catch(() => null)) as ODataRecord[] | null) ?? []
    // Comments tell a send back from a rejection; only documents with a rejected entry need them.
    const rejectedNos = [
      ...new Set(
        rows
          .filter((row) => approvalEntryStatus(row) === 'Rejected')
          .map((row) => text(row, ['DocumentNo', 'Document_No'])),
      ),
    ].filter(Boolean)
    const comments = rejectedNos.length
      ? (((await fetchOData('QyApprovalCommentLine', {
          $filter: `(${rejectedNos.map((no) => `DocumentNo eq '${odataString(no)}'`).join(' or ')})`,
          $top: 1000,
        }).catch(() => null)) as ODataRecord[] | null) ?? [])
      : []
    const group = (list: ODataRecord[]) => {
      const grouped = new Map<string, ODataRecord[]>()
      for (const row of list) {
        const key = normalizedApprovalDocKey(text(row, ['DocumentNo', 'Document_No']))
        if (key) grouped.set(key, [...(grouped.get(key) ?? []), row])
      }
      return grouped
    }
    const commentsByDocument = group(comments)
    for (const [key, entries] of group(rows)) {
      byDocument.set(key, mergeApprovalComments(entries, commentsByDocument.get(key) ?? []))
    }
  }
  for (let index = 0; index < chunks.length; index += 4) {
    await Promise.all(chunks.slice(index, index + 4).map(loadChunk))
  }
  return byDocument
}

/**
 * Approved and Rejected Documents of one approver, one row per document, from each document's
 * newest round: a request sent back and then approved is approved, and an approver BC closed
 * without reaching (the request was rejected before their step) does not see it.
 */
async function decidedApprovalQueues(authUser: AuthUser) {
  const ids = await approverIdCandidates(authUser)
  const clause = approverIdFilterClause(ids)
  const [approvedRows, rejectedRows] = await Promise.all(
    ['Approved', 'Rejected'].map(
      async (status) =>
        ((await fetchOData('QyApprovalEntry', {
          $filter: `Status eq '${status}' and ${clause}`,
          $top: 1000,
        }).catch(() => null)) as ODataRecord[] | null) ?? [],
    ),
  )
  const liveRows = await filterApprovalEntriesWithExistingSource(
    [...approvedRows!, ...rejectedRows!].filter((row) => !isEmployeeExitApprovalEntry(row)),
  )
  const mine = new Map<string, ODataRecord[]>()
  for (const row of liveRows) {
    const key = normalizedApprovalDocKey(text(row, ['DocumentNo', 'Document_No']))
    if (key) mine.set(key, [...(mine.get(key) ?? []), row])
  }
  const byDocument = await approvalEntriesByDocument(
    [...mine.values()].map((rows) => text(rows[0]!, ['DocumentNo', 'Document_No'])),
  )
  const approverIds = new Set(ids.map((id) => id.trim().toUpperCase()).filter(Boolean))
  const isApprover = (id: string) => approverIds.has(id.trim().toUpperCase())
  // The OData queue items, and the Overtime Requests (BC 1.0.3.606) the approver decided.
  type DecidedItem = Omit<ReturnType<typeof approvalQueueItem>, 'module' | 'label'> & { module: string; label?: string }
  const approved: DecidedItem[] = []
  const rejected: DecidedItem[] = []
  for (const [key, rows] of mine) {
    const outcome = approverDocumentOutcome(byDocument.get(key) ?? rows, isApprover)
    if (!outcome) continue
    const item = { ...approvalQueueItem(newestApprovalEntry(rows)!), status: outcome }
    if (!item.requestNo) continue
    if (outcome === 'Approved') approved.push(item)
    else rejected.push(item)
  }
  const overtimeDecided = await listOvertimeApprovals(ids.join('|'), 'decided').catch(() => [])
  for (const request of overtimeDecided) {
    const outcome = overtimeApproverOutcome(request, ids)
    if (!outcome) continue
    const item = { ...overtimeApprovalQueueItem(request), status: outcome }
    if (outcome === 'Approved') approved.push(item)
    else rejected.push(item)
  }
  // Stage 2 Overtime Payment Requests this approver decided (Workflow User Group since BC 1.0.3.649).
  const otPaymentDecided = await listOtPaymentApprovals(ids.join('|'), 'decided').catch(() => [])
  for (const request of otPaymentDecided) {
    const outcome = otPaymentApproverOutcome(request, ids)
    if (!outcome) continue
    const item = { ...otPaymentApprovalQueueItem(request), status: outcome }
    if (outcome === 'Approved') approved.push(item)
    else rejected.push(item)
  }
  // Profile changes HR verified (BC 1.0.3.609).
  const profileDecided = await listProfileChangeApprovals(ids.join('|'), 'decided').catch(() => [])
  for (const request of profileDecided) {
    const outcome = profileChangeApproverOutcome(request, ids)
    if (!outcome) continue
    const item = { ...profileChangeApprovalQueueItem(request), status: outcome }
    if (outcome === 'Approved') approved.push(item)
    else rejected.push(item)
  }
  return { approved: await labelMedicalClaims(approved), rejected: await labelMedicalClaims(rejected) }
}

/** ESS uses plain document numbers (e.g. LV00077); the portal also accepts module-prefixed ids. */
async function resolveApprovalReference(
  id: string,
  authUser: AuthUser,
): Promise<{
  requestId: string
  module: SupportedFrontendModule
  no: string
  entryRows: ODataRecord[]
}> {
  const trimmed = id.trim()
  try {
    const parsed = parseRequestId(trimmed)
    const fetchedEntries = await fetchApproverEntriesForDocument(parsed.no, authUser)
    const entryRows = selectApprovalWorkflowEntries(
      fetchedEntries,
      newestApprovalEntry(fetchedEntries),
    )
    const module =
      entryRows.length > 0
        ? ((await resolveApprovalModuleFromEntry(
            entryRows[0]!,
            parsed.no,
            approvalModuleFromEntry,
          )) as SupportedFrontendModule)
        : parsed.module
    if (!isSupportedModule(module)) {
      throw portalError('Unsupported approval module', 400, 'UNSUPPORTED_MODULE')
    }
    return { requestId: `${module}-${parsed.no}`, module, no: parsed.no, entryRows }
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error) throw error
    const fetchedEntries = await fetchApproverEntriesForDocument(trimmed, authUser)
    const entryRows = selectApprovalWorkflowEntries(
      fetchedEntries,
      newestApprovalEntry(fetchedEntries),
    )
    if (!entryRows.length) throw portalError('Approval entry not found', 404)
    const module = (await resolveApprovalModuleFromEntry(
      entryRows[0]!,
      trimmed,
      approvalModuleFromEntry,
    )) as SupportedFrontendModule
    if (!isSupportedModule(module)) {
      throw portalError('Unsupported approval module', 400, 'UNSUPPORTED_MODULE')
    }
    return { requestId: `${module}-${trimmed}`, module, no: trimmed, entryRows }
  }
}

const approvalModule = approvalModuleFromEntry
export { approvalModule }

const SOAP_APPROVAL_MODULES = [
  EMPLOYEE_EXIT_MODULE,
  HR_SERVICE_LETTER_MODULE,
  OVERTIME_WORK_MODULE,
  OVERTIME_MODULE,
  OT_PAYMENT_MODULE,
  PROFILE_CHANGE_MODULE,
] as const

function parseSoapApprovalId(id: string) {
  const trimmed = id.trim()
  const lower = trimmed.toLowerCase()
  const module = [...SOAP_APPROVAL_MODULES]
    .sort((left, right) => right.length - left.length)
    .find((candidate) => lower.startsWith(`${candidate.toLowerCase()}-`))
  if (!module) return null
  const no = trimmed.slice(module.length + 1).trim()
  if (!no) return null
  return { module, no }
}

/**
 * Approval Entries of the workflows the portal lists through SOAP (Employee Exit; Overtime
 * Request, BC 1.0.3.606): kept out of the OData queues so each appears once, with its own detail.
 */
function isEmployeeExitApprovalEntry(row: ODataRecord) {
  const tableId = Number(row.TableID ?? row.TableId ?? 0)
  const code = text(row, ['ApprovalCode', 'Approval_Code'])
  return (
    tableId === 52100 ||
    tableId === 53643 ||
    tableId === OT_PAYMENT_TABLE_ID ||
    tableId === PROFILE_CHANGE_TABLE_ID ||
    /PORTAL-EMP-(TRANSFER|RESIGN|EXIT)|PORTAL-OVERTIME|PORTAL-PROFILE/i.test(code)
  )
}

/** The employee who asked, or the HR approver, may read a profile change request and its documents. */
async function profileChangeForUser(authUser: AuthUser, requestNo: string) {
  const request = await getProfileChangeByNo(requestNo)
  const actingIds = await approverIdCandidates(authUser)
  if (!request || !profileChangeActingUserMayView(request, actingIds, authUser.employeeNo)) {
    throw portalError('Profile change request was not found', 404)
  }
  return request
}

async function sendProfileChangeAttachment(
  res: import('express').Response,
  authUser: AuthUser,
  requestNo: string,
  attachmentId: string,
) {
  const request = await profileChangeForUser(authUser, requestNo)
  const attachment = request.attachments.find((entry) => entry.id === attachmentId)
  if (!attachment) throw portalError('Document was not found', 404)
  const result = await callSoapMethod('GetDocumentAttachment', {
    docNo: request.requestNo,
    attachmentID: attachment.id,
    tableID: PROFILE_CHANGE_TABLE_ID,
  })
  if (!result.returnValue) throw portalError('Document was not found', 404)
  res.setHeader('Content-Type', attachment.fileType)
  res.setHeader('Content-Disposition', `attachment; filename="${attachment.fileName.replace(/[^\x20-\x7E]|"/g, '_')}"`)
  res.send(Buffer.from(result.returnValue, 'base64'))
}

async function soapApproverIds(authUser: AuthUser) {
  return (await approverIdCandidates(authUser)).join('|')
}

async function soapApprovalQueues(authUser: AuthUser) {
  const joined = await soapApproverIds(authUser)
  const actingIds = joined.split('|').filter(Boolean)
  const [exitResult, letterResult, overtimeResult, overtimeWorkResult, otPaymentResult, profileResult] =
    await Promise.allSettled([
      listEmployeeExitApprovals(joined),
      listHrServiceLetterApprovals(joined),
      listOvertimeApprovals(joined, 'pending'),
      listOvertimeWorkApprovals(actingIds, 'pending'),
      listOtPaymentApprovals(joined, 'pending'),
      listProfileChangeApprovals(joined, 'pending'),
    ])
  const exitRows = exitResult.status === 'fulfilled' ? exitResult.value : []
  const letterRows = letterResult.status === 'fulfilled' ? letterResult.value : []
  const overtimeRows = overtimeResult.status === 'fulfilled' ? overtimeResult.value : []
  const overtimeWorkRows = overtimeWorkResult.status === 'fulfilled' ? overtimeWorkResult.value : []
  const otPaymentRows = otPaymentResult.status === 'fulfilled' ? otPaymentResult.value : []
  const profileRows = profileResult.status === 'fulfilled' ? profileResult.value : []
  return {
    joined,
    exitRows,
    letterRows,
    overtimeRows,
    overtimeWorkRows,
    otPaymentRows,
    profileRows,
    queueItems: [
      ...exitRows.map(employeeExitApprovalQueueItem),
      ...letterRows.map(hrLetterApprovalQueueItem),
      ...overtimeRows.map(overtimeApprovalQueueItem),
      ...otPaymentRows.map(otPaymentApprovalQueueItem),
      ...overtimeWorkRows.map((row) => {
        const portal = overtimeWorkToPortalRequest(row)
        return {
          id: portal.id,
          requestNo: portal.requestNo,
          module: OVERTIME_WORK_MODULE,
          title: portal.title,
          makerEmployeeNo: portal.makerEmployeeNo,
          makerName: portal.makerName,
          amount: 0,
          status: portal.status,
          submittedAt: portal.submittedAt || portal.createdAt,
          approverEmployeeNo: portal.approverEmployeeNo,
          sourceDocumentNo: portal.requestNo,
        }
      }),
      ...profileRows.map(profileChangeApprovalQueueItem),
    ],
  }
}

/** BC 1.0.3.648: a Staff Claim header that is a Medical Claim (Is Medical Claim, or a medical purpose / type). */
export function isMedicalClaimHeader(row: ODataRecord) {
  const flag = row.IsMedicalClaim ?? row.Is_Medical_Claim
  if (flag === true || String(flag ?? '').toLowerCase() === 'true') return true
  if (/medical/i.test(text(row, ['Purpose', 'ClaimDescription', 'Claim_Description']))) return true
  return /^medical$/i.test(text(row, ['ClaimType', 'Claim_Type']))
}

/**
 * Medical Claims among queued Staff Claims are labelled Medical Claim (BC 1.0.3.648: separate from
 * Staff Claim, approved HR → Finance). One header lookup per 10 claims; a failed lookup labels nothing.
 */
async function labelMedicalClaims<T extends { module: string; requestNo: string; label?: string; title: string }>(items: T[]) {
  const claimNos = [...new Set(items.filter((item) => item.module === 'staffClaim').map((item) => item.requestNo.trim()).filter(Boolean))]
  if (!claimNos.length) return items
  const medical = new Set<string>()
  for (let offset = 0; offset < claimNos.length; offset += 10) {
    const chunk = claimNos.slice(offset, offset + 10)
    const rows = (await fetchOData('QyStaffClaimHeader', {
      $filter: `(${chunk.map((no) => `No eq '${odataString(no)}'`).join(' or ')})`,
      $top: 50,
    }).catch(() => [])) as ODataRecord[] | null
    for (const row of Array.isArray(rows) ? rows : []) {
      if (isMedicalClaimHeader(row)) medical.add(normalizedApprovalDocKey(text(row, ['No'])))
    }
  }
  return items.map((item) =>
    item.module === 'staffClaim' && medical.has(normalizedApprovalDocKey(item.requestNo))
      ? { ...item, label: 'Medical Claim', title: 'Medical Claim' }
      : item,
  )
}

function approvalQueueItem(row: ODataRecord) {
  const module = approvalModule(row)
  const documentNo = text(row, ['DocumentNo', 'Document_No'])
  const status = text(row, ['Status'], 'Open')
  // BC 1.0.3.648: a Medical Claim's Payment Voucher (FAD → Finance Manager) reaches the approver's
  // queue too. It is no Purchase Requisition; DocumentApproval decides it by its entry like any other.
  const paymentVoucher = Number(row.TableID ?? row.TableId ?? 0) === APPROVAL_TABLE_IDS.paymentVoucher
  // Description carries the approver's role (HR, Finance, FAD, ...) since 646, never the document.
  const description = text(row, ['Description'])
  const title =
    (paymentVoucher ? 'Payment Voucher' : '') ||
    text(row, ['DocumentType', 'Document_Type']) ||
    (BC_APPROVAL_ROLE_LABEL.test(description) ? '' : description) ||
    `${module} approval`
  return {
    id: `${module}-${documentNo}`,
    requestNo: documentNo,
    module,
    /** The document kind to show instead of the module's (Payment Voucher, Medical Claim). */
    label: paymentVoucher ? 'Payment Voucher' : undefined as string | undefined,
    title,
    makerEmployeeNo: text(row, ['SenderID', 'UserID', 'EmployeeNo']),
    makerName: text(row, ['SenderName', 'EmployeeName', 'UserID'], text(row, ['SenderID', 'EmployeeNo'])),
    amount: number(row, ['Amount', 'TotalAmount']),
    status:
      status === 'Open'
        ? 'Pending Approval'
        : status === 'Approved'
          ? 'Approved'
          : status === 'Rejected'
            ? 'Rejected'
            : status,
    submittedAt: text(row, ['DateTimeSentforApproval', 'DueDate', 'Date'], new Date().toISOString()),
    approverEmployeeNo: text(row, ['ApproverID']),
    sourceDocumentNo: documentNo,
  }
}

function normalizedApprovalDocKey(value: string) {
  return String(value ?? '').trim().toUpperCase()
}

/** Collect every document number BC still has for a batch of leave applications. */
async function fetchExistingLeaveApplicationNos(documentNos: string[]) {
  const existing = new Set<string>()
  const unique = [
    ...new Set(
      documentNos.flatMap((no) => leaveDocumentNoCandidates(no)).map((no) => no.trim()).filter(Boolean),
    ),
  ]
  if (!unique.length) return existing

  for (let offset = 0; offset < unique.length; offset += 10) {
    const chunk = unique.slice(offset, offset + 10)
    const docFilter = chunk.map((no) => `ApplicationCode eq '${odataString(no)}'`).join(' or ')
    const rows = (await fetchOData('QyHRLeaveApplications', {
      $filter: `(${docFilter})`,
      $top: 500,
    }).catch(() => [])) as ODataRecord[] | null
    for (const row of Array.isArray(rows) ? rows : []) {
      const code = text(row, ['ApplicationCode', 'Application_Code', 'No'])
      if (code) existing.add(normalizedApprovalDocKey(code))
    }
  }
  return existing
}

/** Collect document numbers that still exist for a non-leave module header table. */
async function fetchExistingModuleDocumentNos(
  module: SupportedFrontendModuleAlias,
  documentNos: string[],
) {
  const existing = new Set<string>()
  const spec = findFrontendModuleSpec(module)
  if (!spec) return null

  const unique = [...new Set(documentNos.map((no) => no.trim()).filter(Boolean))]
  if (!unique.length) return existing

  const headerKeys =
    spec.module === 'gate-pass'
      ? ['GatePassNo', 'Gate_Pass_No']
      : spec.module === 'transport'
        ? ['Transport_Requisition_No', 'No']
        : spec.module === 'fuel' || spec.module === 'maintenance'
          ? ['RequisitionNo', 'Requisition_No', 'No']
          : [spec.headerKey ?? 'No', 'No', 'ApplicationNo', 'Application_No']

  for (let offset = 0; offset < unique.length; offset += 10) {
    const chunk = unique.slice(offset, offset + 10)
    for (const key of headerKeys) {
      const docFilter = chunk.map((no) => `${key} eq '${odataString(no)}'`).join(' or ')
      const rows = (await fetchOData(spec.headerService, {
        $filter: `(${docFilter})`,
        $top: 500,
      }).catch(() => [])) as ODataRecord[] | null
      for (const row of Array.isArray(rows) ? rows : []) {
        for (const field of headerKeys) {
          const code = text(row, [field])
          if (code) existing.add(normalizedApprovalDocKey(code))
        }
      }
    }
  }
  return existing
}

function approvalSourceDocumentExists(
  module: string,
  documentNo: string,
  existingByModule: Map<string, Set<string>>,
) {
  const existing = existingByModule.get(module)
  // Fail open: no set, or an all-empty set (a lookup miss for the whole module,
  // not proof every source was deleted) must not hide a live pending entry.
  if (!existing || existing.size === 0) return true

  const candidates =
    module === 'leave' ? leaveDocumentNoCandidates(documentNo) : [documentNo.trim()].filter(Boolean)
  const found = candidates.some((candidate) => existing.has(normalizedApprovalDocKey(candidate)))
  if (found) return true

  // Only LEAVE has a reliable 1:1 header lookup, so only leave may hide a "source
  // deleted" entry. For every other module the header service / table-38
  // purchase-vs-store classification is not reliable enough to *hide* a live
  // pending approval — dropping them silently removes real work from the queue
  // (this is what hid Purchase/Store requisitions from approvers). Keep them.
  return module !== 'leave'
}

/**
 * Approval entries in BC often outlive deleted source documents. Hide rows whose
 * underlying ERP document no longer exists so lists reflect live data only.
 */
async function filterApprovalEntriesWithExistingSource(rows: ODataRecord[]) {
  if (!rows.length) return rows

  const grouped = new Map<string, string[]>()
  for (const row of rows) {
    const item = approvalQueueItem(row)
    if (!item.requestNo) continue
    const bucket = grouped.get(item.module) ?? []
    bucket.push(item.requestNo)
    grouped.set(item.module, bucket)
  }

  const existingByModule = new Map<string, Set<string>>()
  await Promise.all(
    [...grouped.entries()].map(async ([module, documentNos]) => {
      if (module === 'leave') {
        existingByModule.set(module, await fetchExistingLeaveApplicationNos(documentNos))
        return
      }
      if (!isSupportedModule(module)) return
      const existing = await fetchExistingModuleDocumentNos(module, documentNos)
      if (existing) existingByModule.set(module, existing)
    }),
  )

  return rows.filter((row) => {
    const item = approvalQueueItem(row)
    if (!item.requestNo) return false
    return approvalSourceDocumentExists(item.module, item.requestNo, existingByModule)
  })
}

function optionCode(value: string, labels: Record<string, string>) {
  const normalized = value.trim().toLowerCase()
  return /^\d+$/.test(normalized) ? normalized : labels[normalized] ?? value
}

function mapStoreLine(row: ODataRecord, index: number) {
  const lineNo = text(row, ['lineNo', 'LineNo', 'Line_No'], String((index + 1) * 10000))
  const quantityRequested = number(row, ['quantityRequested', 'QuantityRequested', 'Quantity_Requested', 'Quantity', 'Qty'])
  const rawType = text(row, ['type', 'Type'])
  const itemName = text(row, ['itemName', 'ItemName', 'Description'])
  const storedItemNo = text(row, ['itemNo', 'ItemNo', 'Item_No', 'No'])
  const itemNo = /^PORTAL-\d+$/i.test(storedItemNo) ? '' : storedItemNo
  const extraDescription = text(row, ['remarks', 'Remarks', 'lineDescription'])
  return {
    id: lineNo,
    lineNo,
    type: optionCode(rawType, { item: '1', asset: '2', ' ': '1' }) || '1',
    issuingStore: text(row, ['issuingStore', 'IssuingStore', 'Issuing_Store', 'LocationCode', 'Location']),
    itemNo,
    itemName,
    description: extraDescription || itemName,
    preferredBrandModel: text(row, [
      'preferredBrandModel',
      'PreferredBrandModel',
      'Description2',
      'Description_2',
    ]),
    quantity: quantityRequested,
    quantityRequested,
    quantityIssued: number(row, ['quantityIssued', 'QuantityIssued', 'Quantity_Issued']),
    quantityToReceive: number(row, ['quantityToReceive', 'QuantityToReceive', 'Quantity_to_Receive', 'Qtytoreceive']),
    quantityReceived: number(row, ['quantityReceived', 'QuantityReceived', 'Quantity_Received']),
    reason: text(row, ['reason', 'Reason', 'ReasonforlessQtyReceived']),
    unitOfMeasure: text(row, ['unitOfMeasure', 'UnitofMeasure', 'UnitOfMeasure', 'Unit_of_Measure', 'uom']),
    lineAmount: number(row, ['LineAmount', 'Line_Amount', 'Amount']),
    budgetBalance: number(row, ['BudgetBalance', 'Budget_Balance']),
    budgetName: text(row, ['BudgetName', 'Budget_Name']),
    lastIssueDate: text(row, ['LastIssueDate', 'Last_Issue_Date', 'IssueDate']),
    reasonForLessIssued: text(row, ['ReasonforlessQtyIssued', 'ReasonForLessIssued']),
    remarks: text(row, ['Remarks', 'Remark']),
    fulfillmentStatus: text(row, ['FulfillmentStatus', 'LineStatus', 'Status']),
    lineRole: text(row, ['ABHLineRole', 'ABH_Line_Role', 'LineRole', 'lineRole']),
  }
}

/**
 * A store offer line shows the item card it issues: Details/Specification as the description
 * and Brand / Model (BC 1.0.3.546 fills both on new offers; this covers older offer lines).
 */
export function applyItemCardToStoreOffer<T extends Record<string, unknown>>(line: T, item: ODataRecord | null): T {
  if (!item || !/offer/i.test(String(line.lineRole ?? ''))) return line
  const specification = text(item, ['DetailsSpecification', 'Details_Specification'])
  const brandModel = [text(item, ['Brand']), text(item, ['Model'])].filter(Boolean).join(' / ')
  const description = String(line.description ?? '').trim()
  const itemName = String(line.itemName ?? '').trim()
  return {
    ...line,
    description: specification && (!description || description === itemName) ? specification : description,
    preferredBrandModel: String(line.preferredBrandModel ?? '').trim() || brandModel,
  }
}

async function applyItemCardsToStoreOffers<T extends Record<string, unknown>>(lines: T[]): Promise<T[]> {
  const itemNos = [
    ...new Set(
      lines
        .filter((line) => /offer/i.test(String(line.lineRole ?? '')))
        .map((line) => String(line.itemNo ?? '').trim())
        .filter((itemNo) => itemNo && !storeLineNeedsBcMapping(itemNo)),
    ),
  ]
  if (!itemNos.length) return lines
  const items = new Map<string, ODataRecord>()
  await Promise.all(
    itemNos.map(async (itemNo) => {
      const rows = (await fetchOData('QyItem', {
        $filter: `No eq '${odataString(itemNo)}'`,
        $top: 1,
      }).catch(() => null)) as ODataRecord[] | null
      if (Array.isArray(rows) && rows[0]) items.set(itemNo.toUpperCase(), rows[0])
    }),
  )
  return lines.map((line) =>
    applyItemCardToStoreOffer(line, items.get(String(line.itemNo ?? '').trim().toUpperCase()) ?? null),
  )
}

function mapTransferLine(row: ODataRecord, index: number) {
  const lineNo = text(row, ['lineNo', 'LineNo', 'Line_No'], String((index + 1) * 10000))
  return {
    id: lineNo,
    lineNo,
    itemNo: text(row, ['itemNo', 'ItemNo', 'Item_No', 'No']),
    description: text(row, ['description', 'Description']),
    quantity: number(row, ['quantity', 'Quantity']),
    unitOfMeasure: text(row, ['unitOfMeasure', 'UnitofMeasure', 'Unit_of_Measure', 'UnitOfMeasure']),
    quantityShipped: number(row, ['quantityShipped', 'QuantityShipped', 'Quantity_Shipped']),
    quantityReceived: number(row, ['quantityReceived', 'QuantityReceived', 'Quantity_Received']),
    shipmentDate: text(row, ['shipmentDate', 'ShipmentDate', 'Shipment_Date']),
    receiptDate: text(row, ['receiptDate', 'ReceiptDate', 'Receipt_Date']),
  }
}

function lineIdentity(row: ODataRecord, index: number) {
  return text(
    row,
    ['lineNo', 'LineNo', 'Line_No', 'Line_No_', 'EntryNo', 'Entry_No', 'RecId', 'SystemId', 'SystemID'],
    String((index + 1) * 10000),
  )
}

function mapImprestLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  return {
    id: lineNo,
    lineNo,
    advanceType: text(row, ['advanceType', 'AdvanceType', 'Advance_Type']),
    destination: text(row, ['destination', 'Destination', 'DestinationCode', 'Destination_Code']),
    dutyArea: text(row, ['dutyArea', 'DutyArea', 'Duty_Area']),
    accountNo: text(row, ['accountNo', 'AccountNo', 'Account_No']),
    accountName: text(row, ['accountName', 'AccountName', 'Account_Name']),
    amount: number(row, ['amount', 'Amount']),
    noOfDays: number(row, ['noOfDays', 'NoOfDays', 'No_of_Days']),
    dailyRate: number(row, ['dailyRate', 'DailyRate', 'Daily_Rate']),
  }
}

function mapSurrenderLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  return {
    id: lineNo,
    lineNo,
    accountNo: text(row, ['accountNo', 'AccountNo', 'Account_No']),
    surrenderDocNo: text(row, ['surrenderDocNo', 'SurrenderDocNo', 'Surrender_Doc_No']),
    accountName: text(row, ['accountName', 'AccountName', 'Account_Name']),
    amount: number(row, ['amount', 'Amount']),
    amountToRefund: number(row, ['amountToRefund', 'AmountToRefund', 'Amount_To_Refund']),
    coveragePercent: number(row, ['coveragePercent', 'CoveragePercent', 'Coverage_Percent']),
    actualSpent: number(row, ['actualSpent', 'ActualSpent', 'Actual_Spent']),
    cashReceiptNo: text(row, ['cashReceiptNo', 'CashReceiptNo', 'Cash_Receipt_No']),
    cashReceiptAmount: number(row, ['cashReceiptAmount', 'CashReceiptAmount', 'Cash_Receipt_Amount']),
  }
}

function mapClaimLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  const medicalAmount = number(row, ['medicalAmount', 'MedicalAmount', 'Medical_Amount'])
  const amount = number(row, ['amount', 'Amount'])
  const amountToRefund = number(row, [
    'amountToRefund',
    'AmountToRefund',
    'Amount_To_Refund',
    'AmounttoRefund',
  ])
  const coveragePercent = medicalClaimCoveragePercent(
    medicalAmount,
    amountToRefund > 0 ? amountToRefund : amount,
    number(row, ['coveragePercent', 'CoveragePercent', 'Coverage_Percent']),
  )
  return {
    id: lineNo,
    lineNo,
    claimType: text(row, ['claimType', 'ClaimType', 'AdvanceType', 'Advance_Type']),
    accountNo: text(row, ['accountNo', 'AccountNo', 'Account_No']),
    accountName: text(row, ['accountName', 'AccountName', 'Account_Name']),
    hospitalCategory: optionCode(
      text(row, ['hospitalCategory', 'HospitalCategory', 'Hospital_Category']),
      { government: '0', private: '1', outline: '2', online: '2' },
    ),
    medicalAmount,
    amount,
    amountToRefund: amountToRefund > 0 ? amountToRefund : amount,
    coveragePercent,
    claimReceiptNo: text(row, ['claimReceiptNo', 'ClaimReceiptNo', 'Claim_ReceiptNo']),
    expenditureDate: text(row, ['expenditureDate', 'ExpenditureDate', 'Expenditure_Date']),
    expenditureDescription: text(row, ['expenditureDescription', 'ExpenditureDescription', 'Purpose']),
  }
}

function mapPettyCashLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  const amount =
    number(row, ['amount', 'Amount', 'NetAmount', 'Net_Amount', 'AmountWithVAT', 'Amount_With_VAT']) || 0
  const accountNo = text(row, [
    'accountNo',
    'AccountNo',
    'Account_No',
    'GLAccount',
    'GL_Account',
    'G_L_Account',
    'GLAccountNo',
    'GL_Account_No',
  ])
  const accountName = text(row, [
    'accountName',
    'AccountName',
    'Account_Name',
    'GLAccountName',
    'GL_Account_Name',
    'G_L_Account_Name',
  ])
  const typeName = text(row, ['name', 'Name', 'TransactionName', 'Transaction_Name', 'Description'])
  return {
    id: lineNo,
    lineNo,
    recId: lineNo,
    type: text(row, ['type', 'Type', 'Code']),
    name: typeName || accountName,
    accountNo,
    accountName: accountNo && accountName ? `${accountNo} — ${accountName}` : accountName || accountNo,
    amount,
  }
}

function purchaseLineTypeLabel(value: string) {
  const normalized = value.trim().toLowerCase()
  if (!normalized || normalized === 'comment' || normalized === '_' || normalized === '_x0020_') {
    return ''
  }
  if (/^\d+$/.test(normalized)) {
    const labels: Record<string, string> = { '0': 'Item', '1': 'Service', '2': 'Item', '4': 'Asset' }
    return labels[normalized] ?? value
  }
  const labels: Record<string, string> = {
    service: 'Service',
    item: 'Item',
    asset: 'Asset',
    goods: 'Item',
    'g/l account': 'Service',
    'fixed asset': 'Asset',
  }
  return labels[normalized] ?? value
}

function purchaseLineTypeCode(value: string) {
  const normalized = value.trim().toLowerCase()
  if (!normalized || normalized === 'comment' || normalized === '_' || normalized === '_x0020_') return ''
  if (/^\d+$/.test(normalized)) return normalized === '0' ? '2' : normalized
  return optionCode(normalized, {
    service: '1',
    item: '2',
    asset: '4',
    goods: '2',
    'g/l account': '1',
    'fixed asset': '4',
  })
}

function purchaseHeaderLineTypeFallback(header?: ODataRecord) {
  const raw = text(header ?? {}, [
    'PurchaseRequestType',
    'Purchase_Request_Type',
    'purchaseRequestType',
  ])
  const normalized = raw.trim().toLowerCase()
  if (normalized === '1' || normalized === 'service') return '1'
  if (normalized === '2' || normalized === '4' || normalized === 'asset') return '4'
  return '2'
}

function mapPurchaseLine(row: ODataRecord, index: number, header?: ODataRecord) {
  const lineNo = lineIdentity(row, index)
  const portalTypeRaw = text(row, ['PortalLineType', 'Portal_Line_Type', 'portalLineType'])
  const rawType = text(row, ['Type', 'type'])
  const typeCode =
    purchaseLineTypeCode(portalTypeRaw) ||
    purchaseLineTypeCode(rawType) ||
    purchaseHeaderLineTypeFallback(header)
  const itemName = text(row, ['Description', 'description', 'itemName'])
  const description = text(row, [
    'PortalLineDescription',
    'Portal_Line_Description',
    'portalLineDescription',
  ]) || text(row, ['Description2', 'Description_2'])
  const specification = text(row, [
    'RequestSummary',
    'Reason_for_Request',
    'ReasonForRequest',
    'reasonForRequest',
    'specification',
  ])
  const itemNo =
    text(row, ['No', 'No_', 'itemNo', 'ItemNo', 'Item_No', 'Item_No_']) ||
    text(row, ['PortalItemCode', 'Portal_Item_Code', 'portalItemCode'])
  const quantity = number(row, ['Quantity', 'quantity'])
  const estimatedUnitPrice = number(row, [
    'PortalEstimatedUnitPrice',
    'Portal_Estimated_Unit_Price',
    'portalEstimatedUnitPrice',
    'DirectUnitCost',
    'Direct_Unit_Cost',
    'UnitCost',
  ])
  const savedAmount = number(row, [
    'AmountIncludingVAT',
    'Amount_Including_VAT',
    'LineAmount',
    'Amount',
    'amount',
  ])
  const amount =
    savedAmount !== 0
      ? savedAmount
      : quantity * estimatedUnitPrice !== 0
        ? quantity * estimatedUnitPrice
        : number(row, ['PortalEstimatedUnitPrice', 'Portal_Estimated_Unit_Price']) * quantity
  const unitOfMeasure = text(row, [
    'PortalUnitOfMeasure',
    'Portal_Unit_of_Measure',
    'portalUnitOfMeasure',
    'UnitOfMeasureCode',
    'Unit_of_Measure_Code',
    'UnitOfMeasure',
    'Unit_of_Measure',
    'UnitofMeasure',
    'unitOfMeasure',
    'uom',
  ])
  const requiredDateRaw = text(row, [
    'ExpectedReceiptDate',
    'Expected_Receipt_Date',
    'requiredDate',
  ])
  const requiredDate =
    !requiredDateRaw || requiredDateRaw.startsWith('0001-01-01')
      ? ''
      : requiredDateRaw.slice(0, 10)
  return {
    id: lineNo,
    lineNo,
    type: purchaseLineTypeLabel(typeCode) || 'Item',
    typeCode,
    itemNo,
    itemName,
    description: description || itemName,
    specification: specification || description || itemName,
    category: text(row, [
      'PortalCategory',
      'Portal_Category',
      'portalCategory',
      'RequestCategory',
      'Request_Category',
      'category',
      'ItemCategoryCode',
    ]),
    location: text(row, ['Location_Code', 'LocationCode', 'Location', 'location']),
    quantity,
    reasonForRequest: description || specification,
    procurementPlan: text(row, ['Procurement_Plan', 'ProcurementPlan', 'procurementPlan']),
    unitOfMeasure,
    uom: unitOfMeasure,
    amount,
    estimatedUnitPrice,
    estimatedTotalPrice: amount,
    directUnitCost: estimatedUnitPrice,
    preferredBrandModel: text(row, [
      'PreferredBrandModel',
      'Preferred_Brand_Model',
      'RFQRemarks',
      'RFQ_Remarks',
    ]),
    suggestedSupplier: text(row, ['SuggestedSupplier', 'Suggested_Supplier']),
    // Raw Purchase Requisition Subform values, for the BC-style LPR lines.
    bcType: text(row, ['Type', 'type']),
    bcNo: text(row, ['No', 'No_']),
    bcDescription: itemName,
    portalItemCode: text(row, ['PortalItemCode', 'Portal_Item_Code']),
    requestCategory: text(row, ['RequestCategory', 'Request_Category']),
    extendedDescription: text(row, ['ExtendedDescription', 'Extended_Description']),
    unitOfMeasureCode: text(row, ['UnitOfMeasureCode', 'Unit_of_Measure_Code']),
    vatProdPostingGroup: text(row, ['VATProdPostingGroup', 'VAT_Prod_Posting_Group']),
    lineAmount: number(row, ['LineAmount', 'Line_Amount']),
    // BC 1.0.3.583 (QyPortalPurchaseLines): Request Type and Description / Purpose of the LPR line.
    // Left out on older BC, so the portal does not ask for fields BC cannot send.
    ...('ABHRequestType' in row || 'requestType' in row
      ? {
          requestType: purchaseRequestTypeLabel(text(row, ['ABHRequestType', 'requestType'])),
          purpose: text(row, ['ABHPurpose', 'purpose']),
        }
      : {}),
    remarks: text(row, [
      'PortalRemarks',
      'Portal_Remarks',
      'portalRemarks',
      'ExtendedDescription',
      'Extended_Description',
      'remarks',
    ]),
    requiredDate,
  }
}

/** LPR line Request Type as BC shows it (Item, Service, Fixed Asset, Consumable); blank when not set. */
export function purchaseRequestTypeLabel(value: string) {
  const label = value.replace(/_x0020_/gi, ' ').replace(/_/g, ' ').trim()
  return /^\d+$/.test(label) ? ['', 'Item', 'Service', 'Fixed Asset', 'Consumable'][Number(label)] ?? '' : label
}

function mapTransportPassenger(row: ODataRecord, index: number) {
  const recId = text(row, ['RecId', 'recId', 'SystemId', 'SystemID'], lineIdentity(row, index))
  const passengerType = text(row, ['PassengerType', 'passengerType', 'Type'])
  return {
    id: recId,
    lineNo: recId,
    recId,
    passengerType,
    employeeNo: text(row, ['EmployeeNo', 'employeeNo', 'No']),
    externalPassName: passengerType.toLowerCase() === 'external'
      ? text(row, ['PassengerName', 'Passenger_Names', 'Name'])
      : '',
    externalPassOrganization: text(row, ['PassengerOrganization', 'Passenger_Organization', 'Position']),
  }
}

export function mapModuleLines(
  module: SupportedFrontendModule,
  header: ODataRecord,
  rows: ODataRecord[],
) {
  if (module === 'storeRequisition') {
    return rows.map(mapStoreLine)
  }
  if (module === 'imprest') return rows.map(mapImprestLine)
  if (module === 'imprestSurrender') return rows.map(mapSurrenderLine)
  if (module === 'staffClaim') return rows.map(mapClaimLine)
  if (module === 'pettyCash') return rows.map(mapPettyCashLine)
  if (module === 'purchaseRequisition') return rows.map((row, index) => mapPurchaseLine(row, index, header))
  if (module === 'transport') return rows.map(mapTransportPassenger)
  if (module === 'transferOrder') {
    return rows.map(mapTransferLine)
  }
  if (module === 'gatePass') {
    const source = gatePassSourceFromRow(header)
    return source === 'storeIssue'
      ? rows.map(mapStoreLine)
      : rows.map(mapTransferLine)
  }
  if (module === 'salaryAdvance') {
    return rows.map((row) => mapSalaryAdvanceLine(row, header))
  }
  return rows
}

/**
 * Approval entries with their Approval Comments merged in, which tell a send back ([RETURNED]) from a
 * rejection. Comments are only read when the document has a rejected entry.
 */
async function approvalEntriesWithComments(spec: ModuleSpec, no: string, row?: ODataRecord) {
  const entries = await fetchPortalApprovalEntries(spec, no, row)
  if (!entries.some((entry) => /reject/i.test(text(entry, ['Status'])))) return entries
  const comments = (await fetchOData('QyApprovalCommentLine', {
    $filter: `DocumentNo eq '${odataString(no)}'`,
    $top: 200,
  }).catch(() => [])) as ODataRecord[] | null
  return mergeApprovalComments(entries, Array.isArray(comments) ? comments : [])
}

/**
 * List status as on the request detail: a header BC left on Pending Approval is checked against its
 * approval entries, so a rejected (or fully approved) request is not listed as Pending Approval. An
 * open header is listed as Returned while it is with the requester after a send back, and as
 * Rejected after a rejection.
 */
async function listRowStatus(spec: ModuleSpec, row: ODataRecord, module: PortalModuleKey) {
  const status = resolveModuleRequestStatus(row, module)
  if (!['Pending Approval', 'Open', 'Draft'].includes(status) || !moduleUsesApprovalEntryPromotion(module)) {
    return status
  }
  const no = text(row, ['No', 'No_', 'DocumentNo', 'Document_No', 'ApplicationCode', 'RequisitionNo'])
  if (!no) return status
  const entries = await approvalEntriesWithComments(spec, no, row).catch(() => [] as ODataRecord[])
  if (!entries.length) return status
  const resolved = resolveModuleRequestStatus(row, module, entries)
  if (status === 'Pending Approval' || resolved === 'Returned') return resolved
  // BC reopens a rejected header (Open): listed as Rejected, as on the request itself, unless the
  // requester sent it again and cancelled that request (the newest entries are Canceled).
  if (resolved === 'Rejected' && !/cancel/i.test(text(newestApprovalEntry(entries) ?? {}, ['Status']))) {
    return resolved
  }
  return status
}

function applyLprReturnOverlayToChain(chain: LocalPurchaseChain): LocalPurchaseChain {
  const lprNo = String(chain.lpr?.no ?? chain.documentNo ?? '').trim()
  if (!lprNo) return chain
  const overlay = getLprReturnOverlay(lprNo)
  if (!overlay) return chain
  const bcStage = String(chain.lpr?.flowStage ?? '').trim().toUpperCase()
  const bcStatus = String(chain.lpr?.lprStatus ?? '').trim().toUpperCase()
  const bcNativeReturned = bcStage === 'RETURNED TO STORE' || bcStatus === 'RETURNED TO STORE'
  const existingHistory = Array.isArray(chain.approvalHistory) ? chain.approvalHistory : []
  const mergedHistory = [...existingHistory]
  for (const h of overlay.history) {
    const already = mergedHistory.some(
      (e) =>
        String(e.comment ?? '').trim() === h.comment &&
        String(e.step ?? e.action ?? '').toLowerCase().includes(h.action === 'Sent Back' ? 'store' : 'resubmit'),
    )
    if (!already) mergedHistory.push({ ...h })
  }
  const latest = overlay.history[overlay.history.length - 1]
  return {
    ...chain,
    lpr: chain.lpr
      ? {
          ...chain.lpr,
          ...(overlay.active && !bcNativeReturned
            ? {
                lprStatus: 'Returned to Store',
                flowStage: 'Returned to Store',
                processStep: `Returned to Store Manager by ${overlay.returnedByName}: "${overlay.comment}"`,
                returnedToStoreReason: overlay.comment,
                returnedToStoreBy: overlay.returnedByName,
                returnedToStoreAt: overlay.returnedAt,
              }
            : latest?.action === 'Sent Back' || overlay.comment
              ? {
                  lastReturnToStoreComment: overlay.comment,
                  lastReturnToStoreBy: overlay.returnedByName,
                  lastReturnToStoreAt: overlay.returnedAt,
                }
              : {}),
        }
      : chain.lpr,
    approvalHistory: mergedHistory,
  }
}

async function loadLocalPurchaseChain(documentNo: string) {
  const result = await callSoapMethod('PortalLocalPurchaseChain', { documentNo })
  return applyLprReturnOverlayToChain(parseSoapJson(result.returnValue) as LocalPurchaseChain)
}

// LPRs that are finished (closed, rejected, cancelled) never need anyone again.
const finishedLprs = new Set<string>()

function lprFinished(chain: LocalPurchaseChain) {
  const lprStatus = String(chain.lpr?.lprStatus ?? '').trim().toUpperCase()
  const poStage = String(chain.po?.flowStage ?? '').trim().toUpperCase()
  return (
    String(chain.po?.lprClosed ?? chain.lpr?.lprClosed ?? '').toLowerCase() === 'true' ||
    ['REJECTED', 'CANCELLED'].includes(lprStatus) ||
    poStage === 'LPR CLOSED'
  )
}

type LocalPurchaseWaitingItem = {
  id: string
  requestNo: string
  title: string
  requester: string
  storeRequisitionNo: string
  stage: string
  processStep: string
  actions: string[]
  /** The part of the LPR page with the step: the RFQ or the PO section. */
  focus: string
}

const lprWaitingCache = new Map<string, { at: number; items: LocalPurchaseWaitingItem[] }>()
const LPR_WAITING_CACHE_MS = 45_000

/**
 * Store LPRs where the signed-in user has a step to do now (My Approvals → Local Purchase, and the
 * bell). LPR steps are approved on the LPR card, not through BC approval entries, so they never
 * reach Requests to Approve. A Procurement Officer's step is theirs only when BC assigned the LPR
 * to them (or to nobody yet), as BC checks. Kept 45 seconds; the user's own action clears it.
 */
/**
 * LPR access with the Store Manager (portal job title or BC store assignment, as for Start LPR):
 * BC 1.0.3.613 lets only the Store Manager assign the receiving store and set up new items, and
 * BC checks it on the session user, so the portal must decide who that is.
 */
async function localPurchaseAccessFor(authUser: AuthUser) {
  const access = await resolveLocalPurchaseAccess(authUser, callSoapMethod)
  if (!access.enabled) return access
  const store = await storeUserRoles(authUser).catch(() => null)
  if (!store) return access
  const nextRoles = [...access.roles]
  if (store.manager && !nextRoles.includes('storeManager')) nextRoles.push('storeManager')
  if ((store.keeper || store.manager) && !nextRoles.includes('operations')) nextRoles.push('operations')
  return nextRoles.length === access.roles.length ? access : { ...access, roles: nextRoles }
}

async function localPurchaseWaitingItems(authUser: AuthUser): Promise<LocalPurchaseWaitingItem[]> {
  const access = await localPurchaseAccessFor(authUser)
  if (!access.enabled || access.roles.length === 0) return []
  const key = notificationUserKey(authUser)
  const cached = lprWaitingCache.get(key)
  if (cached && Date.now() - cached.at < LPR_WAITING_CACHE_MS) return cached.items
  const spec = findFrontendModuleSpec('purchaseRequisition')
  if (!spec) return []
  const rows = (await listPortalModuleRows(spec, authUser, {
    // The Store Manager / Store Keeper queue covers Returned-to-Store LPRs and PO store assignment.
    includeAll:
      canViewPurchaseProcess(authUser) ||
      access.roles.includes('storeManager') ||
      access.roles.includes('operations'),
  })) as ODataRecord[]
  const myIds = new Set((await approverIdCandidates(authUser)).map((id) => id.trim().toUpperCase()))
  const candidates = rows
    .map((row) => ({ row, no: text(row, ['No', 'No_', 'no']).trim() }))
    .filter(({ no }) => no && !finishedLprs.has(no.toUpperCase()))
  const items: LocalPurchaseWaitingItem[] = []
  await rowsPassing(candidates, async ({ row, no }) => {
    if (!(await isStoreLprDocument(no))) return false
    const chain = await loadLocalPurchaseChain(no).catch(() => null)
    if (!chain) return false
    if (lprFinished(chain)) {
      finishedLprs.add(no.toUpperCase())
      return false
    }
    const assigned = String(chain.lpr?.assignedProcUserId ?? '').trim().toUpperCase()
    const actions = localPurchaseNextActions(chain, access.roles).filter((action) => {
      if (!action.allowed) return false
      const officerStep = action.ownerRoles.every((role) => role === 'procurement' || role === 'projectProcurement')
      return !officerStep || !assigned || myIds.has(assigned)
    })
    // Only Send back / Reject (e.g. FAD at Ready for PO): the document waits for someone else.
    if (!localPurchaseStepWaiting(actions)) return false
    const mapped = mapRequest(row, 'purchaseRequisition')
    const current = chain.po ?? chain.rfq ?? chain.lpr
    items.push({
      id: mapped.id,
      requestNo: no,
      title: String(mapped.title ?? ''),
      requester: (await resolvePurchaseRequesterDisplayName(row, authUser).catch(() => '')) || '',
      storeRequisitionNo: String(chain.storeRequisitionNo ?? ''),
      stage: String(current?.flowStage ?? current?.lprStatus ?? ''),
      processStep: String(current?.processStep ?? chain.lpr?.processStep ?? ''),
      actions: [...new Set(actions.map((action) => action.label))],
      focus: actions.some((action) => action.target === 'po')
        ? 'lpr-doc-po'
        : actions.some((action) => action.target === 'rfq')
          ? 'lpr-doc-rfq'
          : '',
    })
    return true
  })
  items.sort((left, right) => left.requestNo.localeCompare(right.requestNo))
  lprWaitingCache.set(key, { at: Date.now(), items })
  return items
}

export interface PortalNotification {
  id: string
  kind:
    | 'approvals'
    | 'returned'
    | 'storeIssue'
    | 'storeAccept'
    | 'storeLpr'
    | 'storeReceive'
    | 'localPurchase'
    | 'foreignProcurement'
    | 'lprReturnedToStore'
    | 'advanceReceipt'
    /** BC 1.0.3.667: an advance not settled within 7 days of its activity end date. */
    | 'advanceOverdue'
  count: number
  title: string
  description: string
  /** The page of the documents; with requestId, the one document. */
  module?: string
  requestId?: string
  /** The part of the request page to scroll to (e.g. lpr-doc-rfq). */
  focus?: string
}

type PortalNotifications = { total: number; items: PortalNotification[] }

// A few seconds only: the bell asks again on every page, and must agree with the dashboard.
const notificationCache = new Map<string, { at: number; value: PortalNotifications }>()
const notificationsInFlight = new Map<string, Promise<PortalNotifications>>()
const NOTIFICATION_CACHE_MS = 10_000

function notificationUserKey(authUser: AuthUser) {
  return String(authUser.userID || authUser.employeeNo || '').trim().toUpperCase()
}

/** After the user acts, the bell (and their Local Purchase steps) are worked out again on the next request. */
function forgetNotifications(authUser: AuthUser) {
  notificationCache.delete(notificationUserKey(authUser))
  lprWaitingCache.delete(notificationUserKey(authUser))
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`
}

async function approvalNotification(authUser: AuthUser): Promise<PortalNotification> {
  const clause = approverIdFilterClause(await approverIdCandidates(authUser))
  const [rows, soapQueue] = await Promise.all([
    fetchOData('QyApprovalEntry', { $filter: `Status eq 'Open' and ${clause}`, $top: 1000 }) as Promise<
      ODataRecord[] | null
    >,
    soapApprovalQueues(authUser),
  ])
  const live = await filterApprovalEntriesWithExistingSource(
    (rows ?? []).filter((row) => !isEmployeeExitApprovalEntry(row)),
  )
  const ids = [
    ...live.map((row) => approvalQueueItem(row)).filter((item) => item.requestNo).map((item) => item.id),
    ...soapQueue.queueItems.filter((item) => item.requestNo).map((item) => item.id),
  ]
  return {
    id: 'approvals',
    kind: 'approvals',
    count: ids.length,
    title: `${plural(ids.length, 'document')} awaiting your approval`,
    description: 'Review and approve, send back or reject.',
    ...(ids.length === 1 ? { requestId: ids[0] } : {}),
  }
}

const SENT_BACK_NOTIFICATION_MODULES: PortalModuleKey[] = [
  'storeRequisition',
  'purchaseRequisition',
  'imprest',
  'imprestSurrender',
  'staffClaim',
  'pettyCash',
]

/** The user's own requests an approver sent back, still waiting for the correction. */
async function sentBackNotifications(authUser: AuthUser): Promise<PortalNotification[]> {
  const perModule = await Promise.all(
    SENT_BACK_NOTIFICATION_MODULES.filter((module) => sendBackSupported(module)).map(async (module) => {
      const spec = findFrontendModuleSpec(module as SupportedFrontendModule)
      if (!spec || !moduleUsesApprovalEntryPromotion(module)) return []
      const rows = ((await listPortalModuleRows(spec, authUser).catch(() => [])) as ODataRecord[]).filter((row) =>
        ['Pending Approval', 'Open'].includes(resolveModuleRequestStatus(row, module)),
      )
      const found: PortalNotification[] = []
      await rowsPassing(rows, async (row) => {
        const no = text(row, ['No', 'No_', 'DocumentNo', 'Document_No', 'ApplicationCode', 'RequisitionNo'])
        if (!no) return false
        const entries = await approvalEntriesWithComments(spec, no, row).catch(() => [] as ODataRecord[])
        if (!entries.length || resolveModuleRequestStatus(row, module, entries) !== 'Returned') return false
        const sentBack = sentBackDetails(entries, 'Open')
        const requestId = mapRequest(row, module).id
        found.push({
          id: `returned:${requestId}`,
          kind: 'returned',
          count: 1,
          title: `${no} was sent back to you for correction`,
          description: sentBack ? [sentBack.by, sentBack.comment].filter(Boolean).join(': ') : '',
          module,
          requestId,
        })
        return true
      })
      return found
    }),
  )
  return perModule.flat().slice(0, 10)
}

/**
 * BC 1.0.3.654: the user's Overtime Requests (Stage 1) and Overtime Payment Requests (Stage 2) an approver
 * sent back, still drafts waiting for the correction. Overtime keeps the send back on its own BC tables,
 * not in the approval entries the other modules use, so it is read from the overtime lists.
 */
export function overtimeSentBackNotificationItems(
  stage1: Array<{ requestNo: string; status: string; sentBack?: boolean; sentBackBy?: string; sentBackRemarks?: string }>,
  stage2: Array<{ paymentNo: string; status: string; sentBack?: boolean; sentBackBy?: string; sentBackRemarks?: string }>,
): PortalNotification[] {
  const item = (no: string, module: string, what: string, by = '', remarks = ''): PortalNotification => ({
    id: `returned:${module}-${no}`,
    kind: 'returned',
    count: 1,
    title: `${what} ${no} was sent back to you for correction`,
    description: [by, remarks].filter(Boolean).join(': '),
    module,
    requestId: `${module}-${no}`,
  })
  return [
    ...stage1
      .filter((row) => row.sentBack && row.status === 'Draft')
      .map((row) => item(row.requestNo, OVERTIME_MODULE, 'Overtime Request', row.sentBackBy, row.sentBackRemarks)),
    ...stage2
      .filter((row) => row.sentBack && row.status === 'Draft')
      .map((row) => item(row.paymentNo, OT_PAYMENT_MODULE, 'Overtime Payment Request', row.sentBackBy, row.sentBackRemarks)),
  ]
}

/**
 * BC 1.0.3.653+ (ERP 660): the user's advances Finance has paid whose receipt they have not confirmed yet
 * (`awaitingReceipt`); settlement is possible only after "Confirm Payment Received". BC 1.0.3.662 lists them from
 * approval on (`paid` false until Finance's payment is in BC).
 */
export function advanceReceiptNotificationItems(
  awaiting: Array<{ advanceNo: string; amount: number; purpose: string; paid?: boolean }>,
): PortalNotification[] {
  return awaiting.map((row) => ({
    id: `advanceReceipt:imprest-${row.advanceNo}`,
    kind: 'advanceReceipt',
    count: 1,
    title:
      row.paid === false
        ? `${row.advanceNo} is approved — confirm here once you receive the money`
        : `${row.advanceNo} is paid — confirm you received the money`,
    description: [
      row.amount > 0 ? `ETB ${row.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '',
      row.purpose,
      'Advance Settlement opens after you confirm.',
    ]
      .filter(Boolean)
      .join(' · '),
    module: 'imprest',
    requestId: `imprest-${row.advanceNo}`,
  }))
}

function longDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/**
 * Client rule (17 Nov 2026, BC 1.0.3.667): an advance is settled within 7 days of its activity end date. Once that has
 * passed — and the employee holds the money without having submitted a settlement — the bell warns them (BC also
 * e-mails them every few days).
 */
export function advanceOverdueNotificationItems(rows: OutstandingAdvance[], dueDays = 7): PortalNotification[] {
  return rows
    .filter((row) => row.overdue)
    .map((row) => {
      const late = row.daysOverdue > 0 ? `${row.daysOverdue} day${row.daysOverdue === 1 ? '' : 's'} overdue` : 'overdue'
      const step =
        row.stage === 'confirmReceipt'
          ? 'Confirm you received the money, then settle it under Advance Settlement.'
          : row.stage === 'settlementDraft' && row.settlementNo
            ? `Complete and submit settlement ${row.settlementNo}.`
            : 'Settle it under Advance Settlement now.'
      return {
        id: `advanceOverdue:imprest-${row.advanceNo}`,
        kind: 'advanceOverdue' as const,
        count: 1,
        title: `${row.advanceNo}: settlement ${late}`,
        description: [
          row.settlementDueDate
            ? `Due ${longDate(row.settlementDueDate)}${row.activityEndDate ? `, ${dueDays} days after the activity ended ${longDate(row.activityEndDate)}` : ''}`
            : '',
          row.amount > 0 ? `ETB ${row.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '',
          step,
        ]
          .filter(Boolean)
          .join(' · '),
        ...(row.stage === 'settlementDraft' && row.settlementNo
          ? { module: 'imprestSurrender', requestId: `imprestSurrender-${row.settlementNo}` }
          : { module: 'imprest', requestId: `imprest-${row.advanceNo}` }),
      }
    })
}

/** One BC context answers both: advances waiting for "Confirm Payment Received", and settlements overdue (667). */
async function advanceReceiptNotifications(authUser: AuthUser): Promise<PortalNotification[]> {
  const employeeNo = String(authUser.employeeNo ?? '').trim()
  if (!employeeNo) return []
  const context = await getAdvanceSettlementContext(employeeNo, '')
  const overdue = context.outstanding
    ? advanceOverdueNotificationItems(context.outstanding.advances, context.outstanding.settlementDueDays || 7)
    : []
  const overdueNos = new Set(overdue.map((item) => item.requestId))
  const receipts = context.supportsReceiptConfirmation
    ? // An overdue advance waiting for the receipt is one item: the overdue warning names the step.
      advanceReceiptNotificationItems(context.awaitingReceipt).filter((item) => !overdueNos.has(item.requestId))
    : []
  return [...overdue, ...receipts]
}

async function overtimeSentBackNotifications(authUser: AuthUser): Promise<PortalNotification[]> {
  const employeeNo = String(authUser.employeeNo ?? '').trim()
  if (!employeeNo) return []
  const [stage1, stage2] = await Promise.all([listOvertimeRequests(employeeNo), listOtPaymentRequests(employeeNo)])
  return overtimeSentBackNotificationItems(stage1, stage2)
}

/**
 * Local Purchase steps waiting for the user: the Operations Manager and FAD approvals, the
 * Procurement Officer's steps (LPR, RFQ, quotes, PO, invoice), Technical, the Finance checker and
 * the Store Keeper's receipt, one line per LPR.
 */
async function localPurchaseNotification(authUser: AuthUser): Promise<PortalNotification | null> {
  const items = await localPurchaseWaitingItems(authUser)
  if (!items.length) return null
  return {
    id: 'localPurchase',
    kind: 'localPurchase',
    count: items.length,
    title: `${plural(items.length, 'Local Purchase document')} waiting for you`,
    description: items
      .slice(0, 3)
      .map((item) => `${item.requestNo}: ${item.actions.join(' · ')}`)
      .join('; '),
    module: 'purchaseRequisition',
    ...(items.length === 1
      ? { requestId: items[0]!.id, ...(items[0]!.focus ? { focus: items[0]!.focus } : {}) }
      : {}),
  }
}

/** BC Issue Stage of a store requisition, the Local Purchase stages included. */
function storeHandOffStage(row: ODataRecord) {
  const value = text(row, ['IssueStage', 'Issue_Stage'])
    .replace(/_x0020_/gi, ' ')
    .replace(/_/g, ' ')
    .trim()
    .toLowerCase()
  if (value.includes('lpr requested') || value === '5') return 'LPR_REQUESTED'
  if (value.includes('lpr started') || value === '6') return 'LPR_STARTED'
  return storeIssueStageCode(value)
}

/**
 * The store hand-off steps waiting for the user: the Store Keeper adds the item to issue (or asks
 * for an LPR) on approved requests of their stores, the Store Manager accepts what the keeper
 * prepared and starts the LPRs asked for, and the requester accepts the item and confirms receipt.
 */
async function storeNotifications(authUser: AuthUser): Promise<PortalNotification[]> {
  const spec = findModuleSpec('store-requisition')
  if (!spec) return []
  const roles = await storeUserRoles(authUser)
  const storeUser = roles.keeper || roles.manager
  const rows = ((await listPortalModuleRows(spec, authUser, { includeAll: storeUser }).catch(() => [])) as ODataRecord[])
  const bcRoles = cachedStoreRoles(String(authUser.userID ?? ''))
  // Every keeper who can do the keeper's step is told (UAT-2: keepers had no notification). A keeper
  // BC restricts to stores (Warehouse Employees) is told about those stores only, as BC lets them act.
  const locations = new Set((bcRoles?.locations ?? []).map((code) => code.trim().toUpperCase()))
  const groups: Record<'storeIssue' | 'storeAccept' | 'storeLpr' | 'storeReceive', ODataRecord[]> = {
    storeIssue: [],
    storeAccept: [],
    storeLpr: [],
    storeReceive: [],
  }
  for (const row of rows) {
    const status = statusFromBc(documentStatusFromBc(row, 'storeRequisition'))
    if (status !== 'Approved') continue
    const stage = storeHandOffStage(row)
    if (portalModuleDocumentOwnedByUser(row, spec, authUser) && (stage === 'ACCEPTED' || stage === 'TRANSIT')) {
      groups.storeReceive.push(row)
    }
    if (roles.keeperStep && stage === '' && !text(row, ['StoreIssueNo', 'Store_Issue_No'])) {
      const stores = [text(row, ['IssuingStore', 'Issuing_Store']), text(row, ['StoreCode', 'Store_Code'])]
        .map((code) => code.trim().toUpperCase())
        .filter(Boolean)
      if (!locations.size || !stores.length || stores.some((code) => locations.has(code))) groups.storeIssue.push(row)
    }
    if (roles.manager && stage === 'PREPARED') groups.storeAccept.push(row)
    if (roles.manager && stage === 'LPR_REQUESTED') groups.storeLpr.push(row)
  }
  const copy = {
    storeIssue: (count: number) => ({
      title: `${plural(count, 'store requisition')} to issue`,
      description: 'Approved: add the item to issue, or Request for LPR when it is not in the store.',
    }),
    storeAccept: (count: number) => ({
      title: `${plural(count, 'store requisition')} to accept`,
      description: 'The store keeper prepared the item: accept it, or change the item.',
    }),
    storeLpr: (count: number) => ({
      title: `${plural(count, 'Request')} for LPR to start`,
      description: 'Not in stock: start the Local Purchase Requisition, or send it back to the Store Keeper.',
    }),
    storeReceive: (count: number) => ({
      title: `${plural(count, 'store item')} waiting for you`,
      description: 'Accept the item from the store, or confirm that you received it.',
    }),
  }
  return (Object.keys(groups) as Array<keyof typeof groups>)
    .filter((kind) => groups[kind].length > 0)
    .map((kind) => {
      const list = groups[kind]
      return {
        id: kind,
        kind,
        count: list.length,
        ...copy[kind](list.length),
        module: 'storeRequisition',
        ...(list.length === 1 ? { requestId: mapRequest(list[0]!, 'storeRequisition').id } : {}),
      }
    })
}

async function lprReturnedToStoreNotifications(authUser: AuthUser): Promise<PortalNotification[]> {
  const active = listPendingLprReturnNotifications()
  if (!active.length) return []
  const storeRoles = await storeUserRoles(authUser).catch(() => ({ manager: false, keeper: false, keeperStep: false }))
  const isStoreStaff = Boolean(storeRoles.manager || storeRoles.keeper)
  const storeSpec = findModuleSpec('store-requisition')
  const matched = [] as typeof active
  for (const record of active) {
    if (!record.active) {
      // BC natively tracks Returned to Store; clear the notification automatically
      // if the Store Manager already resubmitted or closed it directly in BC.
      const chain = await loadLocalPurchaseChain(record.lprNo).catch(() => null)
      if (chain) {
        const bcStage = String(chain.lpr?.flowStage ?? '').trim().toUpperCase()
        const bcStatus = String(chain.lpr?.lprStatus ?? '').trim().toUpperCase()
        if (bcStage !== 'RETURNED TO STORE' && bcStatus !== 'RETURNED TO STORE') {
          clearLprReturnNotification(record.lprNo)
          continue
        }
      }
    }
    if (isStoreStaff) {
      matched.push(record)
      continue
    }
    if (storeSpec && record.storeRequisitionNo) {
      const storeRow = await getPortalModuleDocument(storeSpec, authUser, record.storeRequisitionNo, false).catch(() => null)
      if (storeRow && portalModuleDocumentOwnedByUser(storeRow, storeSpec, authUser)) {
        matched.push(record)
      }
    }
  }
  if (!matched.length) return []
  const first = matched[0]!
  return [
    {
      id: 'lprReturnedToStore',
      kind: 'lprReturnedToStore',
      count: matched.length,
      title:
        matched.length === 1
          ? `LPR ${first.lprNo} returned to Store${first.storeRequisitionNo ? ` (${first.storeRequisitionNo})` : ''}`
          : `${plural(matched.length, 'LPR')} returned to Store Manager`,
      description:
        matched.length === 1
          ? `Returned by ${first.returnedByName || 'Procurement'}: "${first.comment}"`
          : 'Open to review return comments, update store requisition / LPR details, and resubmit to Procurement.',
      module: 'purchaseRequisition',
      ...(matched.length === 1 ? { requestId: `purchaseRequisition-${first.lprNo}` } : {}),
    },
  ]
}

async function foreignProcurementNotification(authUser: AuthUser): Promise<PortalNotification | null> {
  const access = await localPurchaseAccessFor(authUser).catch(() => ({ enabled: false, roles: [] as LocalPurchaseRole[] }))
  const roles = access.roles
  let workspace: { requests?: Array<Record<string, unknown>>; alerts?: Array<Record<string, unknown>> } | null = null
  try {
    const res = await callSoapMethod('PortalForeignProcWorkspace', { actorUserID: authUser.userID })
    workspace = parseSoapJson(res.returnValue) as { requests?: Array<Record<string, unknown>>; alerts?: Array<Record<string, unknown>> }
  } catch (error) {
    if (!soapMethodMissing(error, 'PortalForeignProcWorkspace')) return null
    workspace = getForeignWorkspaceStore() as unknown as {
      requests?: Array<Record<string, unknown>>
      alerts?: Array<Record<string, unknown>>
    }
  }
  const requests = Array.isArray(workspace?.requests) ? workspace!.requests : []
  const alerts = Array.isArray(workspace?.alerts) ? workspace!.alerts : []
  const actionable = requests.filter(
    (r) => !r.closed && foreignProcNextActionsForStatus(String(r.status ?? ''), roles).length > 0,
  )
  const totalCount = actionable.length + alerts.length
  if (totalCount === 0) return null
  const firstNo = String(actionable[0]?.no ?? alerts[0]?.fprNo ?? '')
  return {
    id: 'foreignProcurement',
    kind: 'foreignProcurement',
    count: totalCount,
    title: `${plural(totalCount, 'Foreign Procurement item')} needing attention`,
    description:
      alerts.length > 0
        ? String(alerts[0]?.message ?? `${actionable.length} pending actions, ${alerts.length} alerts`)
        : `${actionable.length} FPR(s) awaiting your review or action`,
    module: 'foreignPurchase',
    ...(firstNo ? { requestId: firstNo } : {}),
  }
}

async function workOutNotifications(authUser: AuthUser, key: string): Promise<PortalNotifications> {
  // A part BC could not answer is left out of this answer, which is then not kept: the next
  // request asks BC again instead of showing "nothing" for the cache time.
  let complete = true
  const failed =
    <T>(fallback: T) =>
    (error: unknown) => {
      complete = false
      console.warn('Notifications: part not loaded', error instanceof Error ? error.message : error)
      return fallback
    }
  const [approvals, returned, overtimeReturned, advanceReceipts, store, localPurchase, lprReturned, foreignProc] = await Promise.all([
    approvalNotification(authUser).catch(failed(null)),
    sentBackNotifications(authUser).catch(failed([] as PortalNotification[])),
    overtimeSentBackNotifications(authUser).catch(failed([] as PortalNotification[])),
    advanceReceiptNotifications(authUser).catch(failed([] as PortalNotification[])),
    storeNotifications(authUser).catch(failed([] as PortalNotification[])),
    localPurchaseNotification(authUser).catch(failed(null)),
    lprReturnedToStoreNotifications(authUser).catch(failed([] as PortalNotification[])),
    foreignProcurementNotification(authUser).catch(failed(null)),
  ])
  const items = [
    approvals,
    ...returned,
    ...overtimeReturned,
    ...advanceReceipts,
    ...store,
    ...lprReturned,
    localPurchase,
    foreignProc,
  ].filter(
    (item): item is PortalNotification => Boolean(item && item.count > 0),
  )
  const value = { total: items.reduce((sum, item) => sum + item.count, 0), items }
  if (complete) notificationCache.set(key, { at: Date.now(), value })
  return value
}

async function portalNotifications(authUser: AuthUser) {
  const key = notificationUserKey(authUser)
  const cached = notificationCache.get(key)
  if (cached && Date.now() - cached.at < NOTIFICATION_CACHE_MS) return cached.value
  // Two tabs (or the bell and the dashboard) asking at once share one answer.
  const running = notificationsInFlight.get(key)
  if (running) return running
  const next = workOutNotifications(authUser, key).finally(() => notificationsInFlight.delete(key))
  notificationsInFlight.set(key, next)
  return next
}

/**
 * Before a request that was sent back is sent for approval again: the send back and the approvals
 * already given in that cycle.
 */
async function sendBackResubmission(spec: ModuleSpec, no: string) {
  const entries = await approvalEntriesWithComments(spec, no)
  const sentBack = sentBackApprovalEntry(entries)
  return sentBack ? { sentBack, kept: approvalsKeptAfterSendBack(entries, sentBack) } : null
}

/**
 * BC starts a resubmitted request at step 1 again. The steps the same approvers had already approved
 * before the send back are approved again for them (the portal records every approval for the
 * approver in the same way), so the request goes straight back to the approver who sent it back.
 * Stops at a step whose approver differs (e.g. after an amount change) and never approves the last
 * open step.
 */
async function keepApprovalsAfterCorrection(
  spec: ModuleSpec,
  module: string,
  no: string,
  plan: NonNullable<Awaited<ReturnType<typeof sendBackResubmission>>>,
) {
  const entryNo = (entry: ODataRecord) => Number(text(entry, ['EntryNo', 'Entry_No'])) || 0
  const sequenceNo = (entry: ODataRecord) => number(entry, ['SequenceNo', 'Sequence_No'])
  const sentBackNo = entryNo(plan.sentBack)
  const sentBackStep = sequenceNo(plan.sentBack)
  let kept = 0
  for (let step = 0; step < 10; step += 1) {
    const active = (await fetchPortalApprovalEntries(spec, no))
      .filter((entry) => entryNo(entry) > sentBackNo)
      .filter((entry) => ['open', 'created'].includes(text(entry, ['Status']).toLowerCase()))
    const next = active
      .filter((entry) => text(entry, ['Status']).toLowerCase() === 'open')
      .sort((left, right) => sequenceNo(left) - sequenceNo(right))[0]
    if (!next || sequenceNo(next) >= sentBackStep) break
    const approverId = text(next, ['ApproverID'])
    const previous = plan.kept.find(
      (approval) =>
        approval.sequenceNo === sequenceNo(next) && approval.approverId.toUpperCase() === approverId.toUpperCase(),
    )
    if (!previous || !active.some((entry) => sequenceNo(entry) > sequenceNo(next))) break
    const approvedOn = previous.approvedAt ? previous.approvedAt.slice(0, 10) : ''
    const request = approvalDecisionSoapRequest(module, {
      entryNo: text(next, ['EntryNo', 'Entry_No']),
      docNo: no,
      userID: approverId,
      isApprove: true,
      comments: `Approval kept after correction${approvedOn ? ` (approved ${approvedOn})` : ''}.`,
    })
    const result = await callSoapMethod(request.method, request.params).catch(() => null)
    if (!result?.returnValue || String(result.returnValue).toLowerCase() === 'false') break
    kept += 1
  }
  return kept
}

async function mappedModuleRows(
  module: SupportedFrontendModule,
  authUser: AuthUser,
  options: { gatePassSource?: ReturnType<typeof gatePassSourceFromQuery> } = {},
) {
  const spec = findFrontendModuleSpec(module)
  if (!spec) throw portalError(`${module} is not implemented in the Business Central codeunit`, 501)
  await warmLocalPurchaseAccess(module, authUser)
  const includeOperationalQueue =
    module === 'purchaseRequisition'
      ? canViewPurchaseProcess(authUser)
      : module === 'storeRequisition'
        ? canViewStoreProcess(authUser)
        : false
  const fetchedRows = await listPortalModuleRows(spec, authUser, {
    gatePassSource: options.gatePassSource,
    includeAll: includeOperationalQueue,
  })
  const rows = includeOperationalQueue
    ? await rowsPassing(fetchedRows, async (row) => {
        if (portalModuleDocumentOwnedByUser(row, spec, authUser)) return true
        const status = statusFromBc(documentStatusFromBc(row, module as PortalModuleKey))
        if (['Approved', 'Released', 'Posted'].includes(status)) return true
        return storeLprVisible(row, spec, authUser)
      })
    : fetchedRows
  if (module === 'salaryAdvance') {
    const salaryBase =
      authUser.monthlySalaryBase && authUser.monthlySalaryBase > 0
        ? authUser.monthlySalaryBase
        : await fetchEmployeeSalaryBaseFast(authUser.employeeNo)
    const enrichedRows =
      salaryBase > 0
        ? rows.map((row) => injectSalaryAdvanceSalaryHint(row, salaryBase))
        : rows
    return enrichedRows
      .map((row) => mapRequest(row, module as PortalModuleKey))
      .filter((row) => true)
  }
  if (module === 'purchaseRequisition' || module === 'storeRequisition') {
    return Promise.all(
      rows.map(async (row) => {
        const mapped = mapRequest(row, module)
        const requesterName = await resolvePurchaseRequesterDisplayName(row, authUser)
        const docNo = text(row, ['No', 'No_', 'DocumentNo'])
        const storeLinked =
          module === 'purchaseRequisition'
            ? storeOriginatedPurchaseVisible(row, spec, true) || (docNo ? await isStoreLprDocument(docNo) : false)
            : false
        const status = await listRowStatus(spec, row, module)
        let amount = mapped.amount
        if (module === 'purchaseRequisition' && amount <= 0) {
          if (docNo) {
            const rawLines = await listPortalModuleLines(spec, row, docNo).catch(() => [])
            const mappedLines = mapModuleLines(module, row, rawLines as ODataRecord[]) as Array<{
              amount?: unknown
            }>
            amount = mappedLines.reduce((sum, line) => {
              const value = Number(line.amount ?? 0)
              return sum + (Number.isFinite(value) ? value : 0)
            }, 0)
          }
        }
        const canDelete =
          module === 'purchaseRequisition' && storeLinked
            ? false
            : portalDraftDeleteAllowed(module, status) && portalModuleDocumentOwnedByUser(row, spec, authUser)
        return {
          ...mapped,
          // Never render Employee No./User ID in the Requested By field.
          makerName: requesterName || 'Employee',
          canDelete,
          ...(amount > 0 ? { amount } : {}),
          ...(module === 'purchaseRequisition'
            ? {
                payload: {
                  ...mapped.payload,
                  LocalPurchaseFromStore: storeLinked,
                  canDelete,
                },
              }
            : {}),
          status,
        }
      }),
    )
  }
  if (isFinanceDetailModule(module)) {
    const hints = financeSessionHints(authUser)
    const enrichedRows = await Promise.all(
      rows.map(async (row) => {
        const no = text(row, ['No', 'DocumentNo', 'Document_No', 'ApplicationCode', 'RequisitionNo'])
        let lines: ODataRecord[] = []
        const headerProbe = enrichFinanceHeaderRow(module as PortalModuleKey, row, hints)
        const hasAmount = Number(headerProbe.TotalNetAmount ?? headerProbe.Amount ?? 0) > 0
        if (!hasAmount && no) {
          try {
            const rawLines = await listPortalModuleLines(spec, row, no)
            lines = mapModuleLines(module, row, Array.isArray(rawLines) ? rawLines : []) as ODataRecord[]
          } catch {
            lines = []
          }
        }
        const mapped = mapRequest(
          enrichFinanceHeaderRow(module as PortalModuleKey, row, hints, lines),
          module as PortalModuleKey,
        )
        return {
          ...mapped,
          status: await listRowStatus(spec, row, module as PortalModuleKey),
        }
      }),
    )
    return enrichedRows.filter((row) => true)
  }
  const mappedRows = await Promise.all(
    rows.map(async (row) => ({
      ...mapRequest(row, module as PortalModuleKey),
      status: await listRowStatus(spec, row, module as PortalModuleKey),
    })),
  )
  return mappedRows.filter((row) => (module === 'gatePass' ? Boolean(row.requestNo) : true))
}

interface LeaveLookupHints {
  employeeNo?: string
  userId?: string
}


async function fetchLeaveApplication(
  no: string,
  hints: LeaveLookupHints = {},
  approvalEntry?: ODataRecord,
) {
  const candidates = leaveDocumentNoCandidates(no)

  const query = async (filter: string) => {
    const rows = (await fetchOData('QyHRLeaveApplications', {
      $filter: filter,
      $top: 1,
    }).catch(() => null)) as ODataRecord[] | null
    return Array.isArray(rows) && rows.length > 0 ? rows[0]! : null
  }

  for (const candidate of candidates) {
    const row = await query(`ApplicationCode eq '${odataString(candidate)}'`)
    if (row) return row
  }

  const recordId = approvalEntry
    ? text(approvalEntry, ['RecordIDtoApprove', 'Record_ID_to_Approve', 'RecordId', 'RecordID'])
    : ''
  if (recordId) {
    const numericId = Number(recordId)
    const recordFilters = Number.isFinite(numericId)
      ? [`RecordID eq ${numericId}`, `RecId eq ${numericId}`]
      : [`SystemId eq guid'${odataString(recordId)}'`]
    for (const filter of recordFilters) {
      const row = await query(filter).catch(() => null)
      if (row) return row
    }
  }

  const scopedFilters = [
    hints.employeeNo ? `EmployeeNo eq '${odataString(hints.employeeNo)}'` : '',
    hints.userId ? `UserID eq '${odataString(hints.userId)}'` : '',
  ].filter(Boolean)

  for (const candidate of candidates) {
    for (const scope of scopedFilters) {
      const row = await query(`ApplicationCode eq '${odataString(candidate)}' and ${scope}`)
      if (row) return row
    }
  }

  return null
}

async function fetchLeaveApprovalEntries(no: string) {
  for (const candidate of leaveDocumentNoCandidates(no)) {
    const withTable = (await fetchOData('QyApprovalEntry', {
      $filter: `DocumentNo eq '${odataString(candidate)}' and ${approvalTableFilter('leave')}`,
    }).catch(() => [])) as ODataRecord[] | null
    if (Array.isArray(withTable) && withTable.length > 0) {
      return selectApprovalWorkflowEntries(withTable)
    }

    const anyTable = (await fetchOData('QyApprovalEntry', {
      $filter: `DocumentNo eq '${odataString(candidate)}'`,
      $top: 20,
    }).catch(() => [])) as ODataRecord[] | null
    const leaveRows = filterLikelyLeaveApprovalEntries(Array.isArray(anyTable) ? anyTable : [])
    if (leaveRows.length > 0) return selectApprovalWorkflowEntries(leaveRows)
  }
  return []
}

function filterLikelyLeaveApprovalEntries(rows: ODataRecord[]) {
  const leaveTableIds = new Set(approvalTableIdsFor('leave'))
  return rows.filter((row) => {
    const tableId = Number(row.TableID ?? row.TableId ?? 0)
    if (leaveTableIds.has(tableId)) return true
    const documentType = text(row, ['DocumentType', 'Document_Type']).toLowerCase()
    return documentType.includes('leave')
  })
}

function resolveLeaveDocumentStatus(
  row: ODataRecord,
  approvalSteps: ReturnType<typeof mapApprovalSteps>,
  entry?: ODataRecord,
  approvalEntries: ODataRecord[] = entry ? [entry] : [],
) {
  const resolved = resolveLeaveStatus(row, approvalEntries)
  if (resolved !== 'Open' && resolved !== 'Draft') return resolved
  if (
    approvalSteps.some((step) =>
      ['Pending Approval', 'Submitted', 'Approved', 'Rejected'].includes(step.status),
    )
  ) {
    return 'Pending Approval'
  }
  return resolved
}

function leaveHintsFromApprovalEntry(entry?: ODataRecord): LeaveLookupHints {
  if (!entry) return {}
  return {
    employeeNo: text(entry, ['EmployeeNo', 'StaffNo']),
    userId: text(entry, ['SenderID', 'UserID']),
  }
}

function leavePayloadFromRow(row: ODataRecord, no: string, entry?: ODataRecord) {
  const appCode = text(row, ['ApplicationCode', 'Application_Code'], no)
  const flexRecord = getLeaveFlexibleSchedule(appCode) || getLeaveFlexibleSchedule(no)
  const baseReason = text(row, ['Reasonforleave', 'Reason_for_leave', 'Reason', 'reason', 'Purpose', 'Description'])
  const fullReason = flexRecord?.fullReason || baseReason
  return {
    ...row,
    sourceDocumentAvailable: true,
    ApplicationCode: appCode,
    EmployeeNo: text(row, ['EmployeeNo', 'Employee_No']),
    LeaveType: text(row, ['LeaveType', 'Leave_Type']),
    DaysApplied: text(row, ['DaysApplied', 'Days_Applied']),
    StartDate: text(row, ['StartDate', 'Start_Date']),
    EndDate: text(row, ['EndDate', 'End_Date']),
    ReturnDate: text(row, ['ReturnDate', 'Return_Date']),
    ApplicationDate: text(row, ['ApplicationDate', 'Application_Date']),
    Reliever: text(row, ['Reliever', 'RelieverNo', 'Reliever_No']),
    RelieverName: text(row, ['RelieverName', 'Reliever_Name']),
    reason: fullReason,
    fullReason: fullReason,
    flexibleSchedule: flexRecord?.flexibleSchedule ?? null,
    DateTimeSentforApproval: entry
      ? text(entry, ['DateTimeSentforApproval', 'Date_Time_Sent_for_Approval'])
      : text(row, ['DateTimeSentforApproval']),
    DueDate: entry ? text(entry, ['DueDate', 'Due_Date']) : text(row, ['DueDate']),
    LastDateTimeModified: entry
      ? text(entry, ['LastDateTimeModified', 'Last_Date_Time_Modified'])
      : text(row, ['LastDateTimeModified']),
    LastModifiedByUserID: entry
      ? text(entry, ['LastModifiedByUserID', 'Last_Modified_By_User_ID'])
      : text(row, ['LastModifiedByUserID']),
  }
}

function buildLeaveRequestDetail(
  row: ODataRecord,
  no: string,
  approvalSteps: unknown,
  attachments: unknown,
  entry?: ODataRecord,
) {
  const mapped = mapRequest(row, 'leave')
  const steps = mapApprovalSteps(approvalSteps)
  const approvalEntryRows = Array.isArray(approvalSteps)
    ? (approvalSteps as ODataRecord[])
    : entry
      ? [entry]
      : []
  const resolvedStatus = resolveLeaveDocumentStatus(row, steps, entry, approvalEntryRows)
  const sentBack =
    resolvedStatus === 'Returned'
      ? resolveSentBackDetails(approvalEntryRows, mapped.status)
      : null
  return {
    ...mapped,
    status: resolvedStatus,
    payload: {
      ...leavePayloadFromRow(row, no, entry),
      ...(sentBack ? { sentBack } : {}),
    },
    approvalSteps: steps,
    attachments: mapAttachments(attachments),
  }
}

function buildLeaveApprovalFallback(
  requestId: string,
  no: string,
  entryRows: ODataRecord[],
  queueItem: ReturnType<typeof approvalQueueItem>,
) {
  const approvalSteps = mapApprovalSteps(entryRows)
  const entry = entryRows[0]!
  return {
    id: requestId,
    requestNo: no,
    requestType: 'leave' as const,
    title: queueItem.title || `Leave application ${no}`,
    status: queueItem.status,
    makerEmployeeNo: queueItem.makerEmployeeNo,
    makerName: queueItem.makerName,
    departmentCode: '',
    departmentName: '',
    responsibleCenter: '',
    amount: queueItem.amount,
    sourceDocument: { documentNo: no, erpEntity: 'Leave Requisition' },
    createdAt: queueItem.submittedAt,
    submittedAt: queueItem.submittedAt,
    approverEmployeeNo: queueItem.approverEmployeeNo,
    approverName: queueItem.approverEmployeeNo,
    auditTrail: [],
    approvalSteps,
    attachments: [],
    payload: {
      sourceDocumentAvailable: false,
      ApplicationCode: no,
      EmployeeNo: text(entry, ['EmployeeNo', 'StaffNo', 'SenderID']),
      reason: text(entry, ['Comment', 'Comments', 'Description']),
      documentType: text(entry, ['DocumentType', 'Document_Type']),
      senderId: text(entry, ['SenderID', 'UserID']),
      approverId: text(entry, ['ApproverID']),
      approvalEntryNo: text(entry, ['EntryNo', 'Entry_No']),
      sequenceNo: text(entry, ['SequenceNo', 'Sequence_No']),
      dueDate: text(entry, ['DueDate', 'Due_Date']),
      DateTimeSentforApproval: text(entry, ['DateTimeSentforApproval', 'Date_Time_Sent_for_Approval']),
      LastDateTimeModified: text(entry, ['LastDateTimeModified', 'Last_Date_Time_Modified']),
      LastModifiedByUserID: text(entry, ['LastModifiedByUserID', 'Last_Modified_By_User_ID']),
      lines: [],
    },
  }
}

function identityMatchesUser(value: unknown, authUser: AuthUser) {
  const normalized = String(value ?? '').trim().toUpperCase()
  if (!normalized) return false
  return [authUser.employeeNo, authUser.userID]
    .map((candidate) => String(candidate ?? '').trim().toUpperCase())
    .filter(Boolean)
    .includes(normalized)
}

function leaveRecordOwnedByUser(row: ODataRecord, authUser: AuthUser) {
  return [
    'EmployeeNo',
    'Employee_No',
    'StaffNo',
    'Staff_No',
    'UserID',
    'User_ID',
    'SenderID',
    'RequestedBy',
    'Requested_By',
  ].some((key) => identityMatchesUser(row[key], authUser))
}

async function approvalEntriesViewableByUser(entries: ODataRecord[], authUser: AuthUser) {
  if (!entries.length) return false
  const ids = new Set(
    (await approverIdCandidates(authUser))
      .map((candidate) => candidate.trim().toUpperCase())
      .filter(Boolean),
  )
  return entries.some((entry) => {
    const approver = text(entry, ['ApproverID', 'Approver_ID']).trim().toUpperCase()
    return Boolean(approver && ids.has(approver))
  })
}

function processStageOwnedByUser(
  authUser: FacilityAuth,
  stageCode: string,
  rules: Record<string, Record<string, FacilityActionRule>>,
) {
  const roles = facilityProcessRoles(authUser)
  return Object.values(rules[stageCode.trim().toUpperCase()] ?? {}).some((rule) =>
    rule.roles.some((role) => roles.includes(role)),
  )
}

async function paymentControlAccessFor(authUser: AuthUser) {
  const lpAccess = await localPurchaseAccessFor(authUser).catch(() => ({ enabled: false, roles: [] as LocalPurchaseRole[] }))
  const lpRoles = new Set<string>(lpAccess.roles.map(String))
  let resolvedTitle = String(authUser.jobTitle ?? '').trim()
  if ((!resolvedTitle || resolvedTitle.toLowerCase() === 'staff') && authUser.employeeNo) {
    resolvedTitle = String((await resolveEmployeeJobTitleByNo(authUser.employeeNo).catch(() => '')) ?? '').trim()
  }
  const textSignals = [resolvedTitle, authUser.jobTitle, authUser.role, ...(authUser.roles ?? []), authUser.displayName, authUser.name]
    .filter(Boolean)
    .join(' ')
    .toUpperCase()
  const isCoo = lpRoles.has('coo') || isCooJobTitle(textSignals)
  const isCeo = lpRoles.has('ceo') || Boolean(authUser.CEO) || /\bCEO\b|CHIEF EXECUTIVE OFFICER/i.test(textSignals)
  const isFad = lpRoles.has('fad')
  const isPayables =
    lpRoles.has('cashier') ||
    lpRoles.has('financeChecker') ||
    isFad ||
    /\bPAYABLES\b|\bLIYA\b|\bLEAH\b|\bFINANCE\b|\bCASHIER\b|\bACCOUNTANT\b/i.test(textSignals)
  const portalRolesLower = (authUser.roles ?? []).map((r) => String(r).toLowerCase())
  const isAdmin = portalRolesLower.includes('portaladmin') || portalRolesLower.includes('admin')
  return {
    isCoo: Boolean(isCoo),
    isCeo: Boolean(isCeo),
    isFad: Boolean(isFad),
    isExec: Boolean(isCoo || isCeo),
    isPayables: Boolean(isPayables),
    isFinanceReviewer: Boolean(isPayables || isCoo || isCeo || isFad),
    canActAsCoo: Boolean(isCoo),
    canActAsCeo: Boolean(isCeo),
    canActAsExec: Boolean(isCoo || isCeo),
    canPreparePv: Boolean(isPayables),
    execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
    isAdmin,
  }
}

async function operationalViewAllowed(
  module: SupportedFrontendModule,
  authUser: AuthUser,
  row: ODataRecord,
  approvalEntries: ODataRecord[] = [],
) {
  if (module === 'imprest' || module === 'salaryAdvance' || module === 'staffClaim' || module === 'imprestSurrender') {
    const access = await paymentControlAccessFor(authUser).catch(() => null)
    if (access && (access.isFinanceReviewer || access.canActAsExec || access.canPreparePv)) {
      return true
    }
  }
  const authorized =
    module === 'purchaseRequisition'
      ? canViewPurchaseProcess(authUser)
      : module === 'storeRequisition'
        ? canViewStoreProcess(authUser)
        : false
  if (!authorized) return false
  const status = resolveModuleRequestStatus(row, module as PortalModuleKey, approvalEntries)
  if (['Approved', 'Released', 'Posted'].includes(status)) return true

  const no = text(row, ['No', 'No_', 'DocumentNo', 'RequisitionNo'])
  if (!no) return false
  const method =
    module === 'purchaseRequisition'
      ? 'GetPurchaseProcurementProcess'
      : 'GetStoreRequisitionProcess'
  const process = await callSoapMethod(method, { requestNo: no })
    .then((result) => parseProcurementProcess(result.returnValue))
    .catch(() => ({} as Record<string, unknown>))
  const stage = procurementStageCode(process)
  return module === 'purchaseRequisition'
    ? processStageOwnedByUser(authUser, stage, PURCHASE_PROCESS_ACTION_RULES)
    : processStageOwnedByUser(authUser, stage, STORE_PROCESS_ACTION_RULES)
}

async function resolveLeaveRequestDetail(
  requestId: string,
  authUser: AuthUser,
  options: {
    allowMissingSource?: boolean
    approvalEntries?: ODataRecord[]
    forApproval?: boolean
  } = {},
) {
  const { no } = parseRequestId(requestId)
  const approvalEntries =
    options.approvalEntries ?? (await fetchLeaveApprovalEntries(no))
  const entry = approvalEntries[0]
  const hints = leaveHintsFromApprovalEntry(entry)
  const row = await fetchLeaveApplication(no, hints, entry)
  const [approvers, attachments] = await Promise.all([
    approvalEntries.length
      ? enrichLeaveApprovalEntries(approvalEntries)
      : enrichLeaveApprovalEntries(await fetchLeaveApprovalEntries(no)),
    fetchDocumentAttachments(no, 50532).catch(() => [] as ODataRecord[]),
  ])

  if (row) {
    if (
      !options.forApproval &&
      !leaveRecordOwnedByUser(row, authUser) &&
      !(await approvalEntriesViewableByUser(approvalEntries, authUser))
    ) {
      throw portalError('Leave request not found', 404, 'REQUEST_NOT_FOUND')
    }
    const approvalEntryRows = approvers.length
      ? (approvers as ODataRecord[])
      : entry
        ? [entry]
        : []
    const detail = buildLeaveRequestDetail(row, no, approvers, attachments, entry)
    const approvalStepsResolved = await resolveLeaveApprovalStepsAsync(row, approvalEntryRows, no, {
      employeeNo: text(row, ['EmployeeNo', 'Employee_No'], authUser.employeeNo),
      userID: authUser.userID,
      department: authUser.department,
    })
    return {
      ...detail,
      approvalSteps: approvalStepsResolved,
    }
  }

  if (options.allowMissingSource && approvalEntries.length) {
    if (
      !options.forApproval &&
      !leaveRecordOwnedByUser(approvalEntries[0]!, authUser) &&
      !(await approvalEntriesViewableByUser(approvalEntries, authUser))
    ) {
      throw portalError('Leave request not found', 404, 'REQUEST_NOT_FOUND')
    }
    return buildLeaveApprovalFallback(
      requestId,
      no,
      approvalEntries,
      approvalQueueItem(approvalEntries[0]!),
    )
  }

  return null
}

async function requestDetail(
  id: string,
  authUser: AuthUser,
  options: { allowMissingLeaveSource?: boolean; forApproval?: boolean; fast?: boolean } = {},
) {
  const { module, no } = parseRequestId(id)
  if (module === 'leave') {
    const detail = await resolveLeaveRequestDetail(id, authUser, {
      allowMissingSource: options.allowMissingLeaveSource ?? options.forApproval,
      forApproval: options.forApproval,
    })
    if (!detail) {
      throw portalError('Leave request not found', 404, 'REQUEST_NOT_FOUND')
    }
    return detail
  }
  const spec = findFrontendModuleSpec(module)
  if (!spec) throw portalError(`${module} is not supported`, 501)

  // ESS showHeader / approval viewDocument load by document number only (no owner filter).
  const row = await getPortalModuleDocument(spec, authUser, no, false)
  if (!row) throw portalError('Request not found', 404, 'REQUEST_NOT_FOUND')
  await warmLocalPurchaseAccess(module, authUser)
  const approvers = await enrichLeaveApprovalEntries(
    await fetchPortalApprovalEntries(spec, no, row),
  )
  const mayView =
    options.forApproval ||
    portalModuleDocumentOwnedByUser(row, spec, authUser) ||
    (await storeLprVisible(row, spec, authUser)) ||
    (await operationalViewAllowed(module, authUser, row, approvers)) ||
    (await approvalEntriesViewableByUser(approvers, authUser))
  if (!mayView) throw portalError('Request not found', 404, 'REQUEST_NOT_FOUND')
  const attachmentDocNo = resolveAttachmentDocNo(spec, row, no)
  const gatePassBinding = module === 'gatePass' ? gatePassLineBinding(row, no) : null
  const [lines, attachments] = await Promise.all([
    listPortalModuleLines(spec, row, no),
    spec.headerTableId > 0
      ? fetchDocumentAttachments(attachmentDocNo, spec.headerTableId).catch(() => [] as ODataRecord[])
      : Promise.resolve([] as ODataRecord[]),
  ])
  let headerForMapping: ODataRecord = row
  let mappedLines = mapModuleLines(module, row, Array.isArray(lines) ? lines : [])
  if (module === 'storeRequisition') {
    mappedLines = await applyItemCardsToStoreOffers(mappedLines as Array<Record<string, unknown>>)
  }
  let enrichedSalaryBase = 0
  let payloadRow: ODataRecord = row
  if (isFinanceDetailModule(module)) {
    headerForMapping = await enrichFinanceHeaderFromEmployee(
      module as PortalModuleKey,
      row,
      authUser,
      mappedLines,
    )
    payloadRow = headerForMapping
  }
  if (module === 'salaryAdvance') {
    const staffNo =
      text(row, ['StaffNo', 'Staff_No', 'EmployeeNo', 'Employee_No']) || authUser.employeeNo
    const customerNo =
      text(row, ['CustomerNo', 'Customer_No']) ||
      authUser.imprestNo ||
      authUser.accountNumber ||
      ''
    const rawLines = Array.isArray(lines) ? lines : []
    const enriched = await enrichSalaryAdvanceLines(row, rawLines, {
      employeeNo: staffNo,
      customerNo,
      docNo: no,
      monthlySalaryBase: authUser.monthlySalaryBase,
      fast: true,
      skipSoap: true,
    })
    headerForMapping = enriched.header
    mappedLines = enriched.lines
    enrichedSalaryBase = enriched.salaryBase
    if (enriched.salaryBase > 0) {
      payloadRow = { ...payloadRow, monthlySalaryBase: enriched.salaryBase }
    }
    const empRecord = staffNo ? await fetchEmployeeRecordWithCardFields(staffNo).catch(() => null) : null
    const empMapped = empRecord ? mapEmployee(empRecord) : null
    if (empMapped || authUser) {
      const fullName = empMapped?.displayName || authUser.displayName || ''
      const deptCode = empMapped?.departmentCode || authUser.department || ''
      const deptName = empMapped?.departmentName || authUser.departmentName || ''
      headerForMapping = {
        ...headerForMapping,
        ...(fullName && !text(headerForMapping, ['EmployeeName', 'StaffName']) ? { EmployeeName: fullName } : {}),
        ...(deptCode && !text(headerForMapping, ['ShortcutDimension2Code', 'DepartmentCode', 'Department'])
          ? { ShortcutDimension2Code: deptCode }
          : {}),
        ...(deptName && !text(headerForMapping, ['BudgetCenterName', 'DepartmentName'])
          ? { BudgetCenterName: deptName }
          : {}),
      }
      payloadRow = headerForMapping
    }
  }
  const mapped = mapRequest(headerForMapping, module as PortalModuleKey)
  const facilityRequesterName =
    module === 'purchaseRequisition' || module === 'storeRequisition'
      ? await resolvePurchaseRequesterDisplayName(headerForMapping, authUser)
      : ''
  const resolvedStatus = resolveModuleRequestStatus(headerForMapping, module as PortalModuleKey, approvers)
  const sentBack = resolvedStatus === 'Returned' ? sentBackDetails(approvers, mapped.status) : null
  const storeLinkedLpr =
    module === 'purchaseRequisition'
      ? storeOriginatedPurchaseVisible(headerForMapping, spec, true) || (await isStoreLprDocument(no))
      : false
  const canDelete =
    module === 'purchaseRequisition' && storeLinkedLpr
      ? false
      : portalDraftDeleteAllowed(module, resolvedStatus) &&
        portalModuleDocumentOwnedByUser(headerForMapping, spec, authUser)
  const approvalTrail = buildApprovalTrail(approvers, {
    requesterName: facilityRequesterName || mapped.makerName,
    corrections: approvalCorrections(module, no),
  })
  const salaryAdvanceAmount =
    module === 'salaryAdvance' ? salaryAdvanceLinesTotal(mappedLines as ODataRecord[], headerForMapping) : 0
  const purchaseLinesAmount =
    module === 'purchaseRequisition'
      ? (mappedLines as Array<{ amount?: unknown }>).reduce((sum, line) => {
          const value = Number(line.amount ?? 0)
          return sum + (Number.isFinite(value) ? value : 0)
        }, 0)
      : 0
  const displayAmount =
    module === 'salaryAdvance'
      ? salaryAdvanceAmount > 0
        ? salaryAdvanceAmount
        : mapped.amount
      : module === 'purchaseRequisition' && mapped.amount <= 0
        ? purchaseLinesAmount
        : mapped.amount
  const enrichedAttachments = await enrichAttachmentsWithUploaders(mapAttachments(attachments), {
    tableId: spec.headerTableId,
    docNo: attachmentDocNo,
    fallbackUploaderName: facilityRequesterName || mapped.makerName || 'Employee',
  })
  const attachmentHistory = spec.headerTableId > 0 ? listAttachmentAudit(spec.headerTableId, attachmentDocNo) : []
  return {
    ...mapped,
    ...(module === 'purchaseRequisition' || module === 'storeRequisition'
      ? { makerName: facilityRequesterName || 'Employee' }
      : {}),
    status: resolvedStatus,
    canDelete,
    ...(displayAmount > 0 ? { amount: displayAmount } : {}),
    payload: {
      ...payloadRow,
      ...(module === 'purchaseRequisition'
        ? {
            LocalPurchaseFromStore: storeLinkedLpr,
            canDelete,
          }
        : {}),
      ...(module === 'purchaseRequisition' || module === 'storeRequisition'
        ? {
            RequestedBy: facilityRequesterName || 'Employee',
            RequestedByName: facilityRequesterName || 'Employee',
            RequestorName: facilityRequesterName || 'Employee',
            RequesterName: facilityRequesterName || 'Employee',
          }
        : {}),
      ...(module === 'purchaseRequisition'
        ? parsePurchaseOtherRequirements(
            text(payloadRow, [
              'OtherRequirements',
              'Other_Requirements',
              'otherRequirements',
            ]),
          )
        : {}),
      ...(module === 'salaryAdvance' && enrichedSalaryBase > 0
        ? { monthlySalaryBase: enrichedSalaryBase }
        : {}),
      ...(module === 'gatePass' && gatePassBinding
        ? {
            gatePassSource: gatePassBinding.source,
            gatePassSourceLabel: GATE_PASS_SOURCE_SPECS[gatePassBinding.source].label,
            gatePassLinkTo: GATE_PASS_SOURCE_SPECS[gatePassBinding.source].linkTo,
          }
        : {}),
      ...(sentBack ? { sentBack } : {}),
      lines: mappedLines,
    },
    approvalSteps: resolveRequestApprovalSteps(approvers, row, resolvedStatus),
    ...(approvalTrail.length ? { approvalTrail } : {}),
    attachments: enrichedAttachments,
    attachmentHistory,
  }
}

/** The mapped lines of a document, as the approver sees them (to show a requester's corrections). */
async function documentLinesForCorrection(module: SupportedFrontendModule, no: string, authUser: AuthUser) {
  const spec = findFrontendModuleSpec(module)
  if (!spec) return null
  const row = await getPortalModuleDocument(spec, authUser, no, false)
  if (!row) return null
  const lines = await listPortalModuleLines(spec, row, no)
  return mapModuleLines(module, row, Array.isArray(lines) ? lines : []) as Record<string, unknown>[]
}

/**
 * A request an approver sent back for correction: who, why and when, and whether BC still holds the
 * header as pending (the requester first reopens it with Cancel Approval, then edits and resubmits).
 */
function sentBackDetails(approvers: ODataRecord[], headerStatus: string) {
  return resolveSentBackDetails(approvers, headerStatus)
}

function resolveRequestApprovalSteps(
  approvers: ODataRecord[],
  row: ODataRecord,
  mappedStatus: string,
) {
  if (
    mappedStatus !== 'Pending Approval' &&
    mappedStatus !== 'Approved' &&
    mappedStatus !== 'Rejected' &&
    mappedStatus !== 'Returned'
  ) {
    return []
  }
  // Sequential clamp: a later step (e.g. ADMIN auto-approving its own future
  // step) must not show "Approved" while an earlier step is still pending.
  const steps = mapApprovalStepsWithSequence(approvers)
  return steps.length ? steps : fallbackApprovalStepsFromHeader(row, mappedStatus)
}

export { mapApprovalSteps } from './leaveApprovalSteps.js'

function inferAttachmentMimeType(fileName: string, rawType?: string) {
  const explicit = String(rawType ?? '').trim()
  if (explicit && explicit !== 'application/octet-stream') return explicit
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  if (ext === 'pdf') return 'application/pdf'
  if (ext === 'png') return 'image/png'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'gif') return 'image/gif'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'txt') return 'text/plain; charset=utf-8'
  if (ext === 'doc') return 'application/msword'
  if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return explicit || 'application/octet-stream'
}

function mapAttachments(value: unknown) {
  const rows = Array.isArray(value) ? (value as ODataRecord[]) : []
  return rows.map((row, index) => {
    const baseName = text(row, ['FileName', 'Name'], `attachment-${index + 1}`)
    const extension = text(row, ['FileExtension', 'Extension'])
    const fileName =
      extension && !baseName.toLowerCase().endsWith(`.${extension.toLowerCase()}`)
        ? `${baseName}.${extension}`
        : baseName
    const rawAttachedBy = text(row, ['AttachedBy', 'Attached_By', 'User'])
    return {
      id: text(row, ['ID', 'Id', 'AttachmentID', 'Attachment_ID', 'EntryNo', 'Entry_No'], String(index + 1)),
      fileName,
      fileType: inferAttachmentMimeType(fileName, text(row, ['MimeType', 'ContentType'])),
      size: number(row, ['FileSize', 'Size']),
      description: text(row, ['Description', 'DocumentDescription', 'Document_Description'], baseName),
      progress: 100,
      uploadedAt: text(row, ['CreatedAt', 'AttachedDate', 'Date']),
      attachedBy: isUuidLike(rawAttachedBy) ? '' : rawAttachedBy,
    }
  })
}

async function fetchDocumentAttachments(docNo: string, tableId: number) {
  const noFilter = `No eq '${odataString(docNo)}'`
  const tableIds = tableId === 52121800 ? [tableId, 38] : [tableId]
  const withTable = `${noFilter} and (${tableIds.map((id) => `TableID eq ${id}`).join(' or ')})`
  let rows = (await fetchOData('QyDocumentAttachments', { $filter: withTable }).catch(
    () => null,
  )) as ODataRecord[] | null
  if (!Array.isArray(rows) || rows.length === 0) {
    rows = (await fetchOData('QyDocumentAttachments', {
      $filter: `${noFilter} and (${tableIds.map((id) => `Table_ID eq ${id}`).join(' or ')})`,
    }).catch(() => null)) as ODataRecord[] | null
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    const loose = (await fetchOData('QyDocumentAttachments', { $filter: noFilter }).catch(
      () => null,
    )) as ODataRecord[] | null
    rows = Array.isArray(loose)
      ? loose.filter((row) => {
          const id = Number(row.TableID ?? row.Table_ID ?? 0)
          return tableIds.includes(id)
        })
      : []
  }
  return Array.isArray(rows) ? rows : []
}

async function requestDetailWithAttachments(
  requestId: string,
  authUser: AuthUser,
  options: { allowMissingLeaveSource?: boolean; forApproval?: boolean } = {},
) {
  let detail = await requestDetail(requestId, authUser, options)
  if (detail.attachments.length === 0) {
    await new Promise((resolve) => setTimeout(resolve, 400))
    detail = await requestDetail(requestId, authUser, options)
  }
  return detail
}

function attendanceClockValue(row: ODataRecord, keys: string[]) {
  const raw = text(row, keys)
  if (!raw) return ''
  const normalized = raw.replace(/\.\d+$/, '')
  const parts = normalized.split(':').map((part) => Number(part))
  if (parts.length >= 2 && parts.every((part) => Number.isFinite(part) && part === 0)) return ''
  return raw
}

function employeeDisplayName(row: ODataRecord) {
  return text(
    row,
    ['FullName', 'DisplayName', 'EmployeeName', 'Name'],
    [
      text(row, ['FirstName', 'First_Name']),
      text(row, ['MiddleName', 'Middle_Name']),
      text(row, ['LastName', 'Last_Name']),
    ]
      .filter(Boolean)
      .join(' '),
  ).trim()
}

function normalizedIdentity(value: unknown) {
  return String(value ?? '').trim().toUpperCase()
}

function looksLikeEmployeeIdentifier(value: unknown) {
  const candidate = String(value ?? '').trim()
  if (!candidate || /\s/.test(candidate)) return false
  return /\d/.test(candidate) && /^[A-Z0-9_./-]+$/i.test(candidate)
}

/** Select a human name while explicitly excluding employee/user identifiers. */
export function purchaseRequesterDisplayName(
  requestRow: ODataRecord,
  employeeRow: ODataRecord | null | undefined,
  session?: Pick<AuthUser, 'employeeNo' | 'userID' | 'displayName'>,
) {
  const identifiers = new Set(
    [
      text(requestRow, ['EmployeeNo', 'Employee_No', 'StaffNo', 'Staff_No']),
      text(requestRow, ['RequesterID', 'Requester_ID']),
      text(requestRow, ['AssignedUserID', 'Assigned_User_ID']),
      text(requestRow, ['UserID', 'User_ID']),
    ]
      .map(normalizedIdentity)
      .filter(Boolean),
  )
  const requestedBy = text(requestRow, ['RequestedBy', 'Requested_By'])
  if (looksLikeEmployeeIdentifier(requestedBy)) identifiers.add(normalizedIdentity(requestedBy))

  const isHumanName = (value: string) => {
    const normalized = normalizedIdentity(value)
    return Boolean(value.trim() && !identifiers.has(normalized) && !looksLikeEmployeeIdentifier(value))
  }
  const direct = text(requestRow, [
    'RequestedByName',
    'Requested_By_Name',
    'RequestorName',
    'RequesterName',
    'EmployeeName',
    'StaffName',
  ])
  if (isHumanName(direct)) return direct.trim()
  if (isHumanName(requestedBy)) return requestedBy.trim()

  const fromEmployee = employeeRow ? employeeDisplayName(employeeRow) : ''
  if (isHumanName(fromEmployee)) return fromEmployee

  if (session) {
    const sessionIds = [session.employeeNo, session.userID].map(normalizedIdentity)
    const belongsToSession = sessionIds.some((id) => id && identifiers.has(id))
    if (belongsToSession && isHumanName(session.displayName)) return session.displayName.trim()
  }
  return ''
}

const purchaseRequesterNameCache = new Map<string, { name: string; at: number }>()

async function resolvePurchaseRequesterDisplayName(
  row: ODataRecord,
  authUser: AuthUser,
) {
  const direct = purchaseRequesterDisplayName(row, null, authUser)
  if (direct) return direct

  let employeeNo = text(row, ['EmployeeNo', 'Employee_No', 'StaffNo', 'Staff_No'])
  const assignedUserID = text(row, [
    'AssignedUserID',
    'Assigned_User_ID',
    'RequesterID',
    'Requester_ID',
    'UserID',
    'User_ID',
  ])
  const cacheKey = normalizedIdentity(employeeNo || assignedUserID)
  const cached = cacheKey ? purchaseRequesterNameCache.get(cacheKey) : undefined
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.name

  const currentIds = [authUser.employeeNo, authUser.userID].map(normalizedIdentity)
  if (
    [employeeNo, assignedUserID].some((value) =>
      currentIds.includes(normalizedIdentity(value)),
    )
  ) {
    const sessionName = purchaseRequesterDisplayName(row, null, authUser)
    if (sessionName) {
      if (cacheKey) purchaseRequesterNameCache.set(cacheKey, { name: sessionName, at: Date.now() })
      return sessionName
    }
  }

  if (!employeeNo && assignedUserID && looksLikeEmployeeIdentifier(assignedUserID)) {
    employeeNo = assignedUserID
  }

  if (!employeeNo && assignedUserID) {
    const userRows = (await fetchOData('QyUserSetup', {
      $filter: `UserID eq '${odataString(assignedUserID)}'`,
      $top: 1,
    }).catch(() => [])) as ODataRecord[] | null
    if (Array.isArray(userRows) && userRows.length > 0) {
      employeeNo = text(userRows[0]!, ['EmployeeNo', 'Employee_No'])
    }
  }

  const employeeRow = employeeNo
    ? await fetchEmployeeRecordWithCardFields(employeeNo).catch(() => null)
    : null
  const resolved = purchaseRequesterDisplayName(row, employeeRow, authUser)
  if (cacheKey && resolved) {
    purchaseRequesterNameCache.set(cacheKey, { name: resolved, at: Date.now() })
  }
  return resolved
}

async function resolveUserOrEmployeeDisplayName(identifier: string, fallbackAuthUser?: AuthUser): Promise<string> {
  const raw = identifier.trim()
  if (!raw || isUuidLike(raw)) return ''
  if (fallbackAuthUser) {
    const myIds = [fallbackAuthUser.employeeNo, fallbackAuthUser.userID].map(normalizedIdentity).filter(Boolean)
    if (
      myIds.includes(normalizedIdentity(raw)) &&
      fallbackAuthUser.displayName &&
      !looksLikeEmployeeIdentifier(fallbackAuthUser.displayName)
    ) {
      return fallbackAuthUser.displayName.trim()
    }
  }
  const cacheKey = normalizedIdentity(raw)
  const cached = cacheKey ? purchaseRequesterNameCache.get(cacheKey) : undefined
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.name

  let employeeNo = looksLikeEmployeeIdentifier(raw) ? raw : ''
  if (!employeeNo) {
    const userRows = (await fetchOData('QyUserSetup', {
      $filter: `UserID eq '${odataString(raw)}'`,
      $top: 1,
    }).catch(() => [])) as ODataRecord[] | null
    if (Array.isArray(userRows) && userRows.length > 0) {
      employeeNo = text(userRows[0]!, ['EmployeeNo', 'Employee_No'])
      const setupName = text(userRows[0]!, ['FullName', 'UserName', 'Name'])
      if (setupName && !isUuidLike(setupName) && !looksLikeEmployeeIdentifier(setupName)) {
        if (cacheKey) purchaseRequesterNameCache.set(cacheKey, { name: setupName.trim(), at: Date.now() })
        return setupName.trim()
      }
    }
  }
  const empRow = employeeNo ? await fetchEmployeeRecordWithCardFields(employeeNo).catch(() => null) : null
  const resolved = empRow ? employeeDisplayName(empRow) : ''
  if (resolved && !isUuidLike(resolved) && !looksLikeEmployeeIdentifier(resolved)) {
    if (cacheKey) purchaseRequesterNameCache.set(cacheKey, { name: resolved, at: Date.now() })
    return resolved
  }
  if (!looksLikeEmployeeIdentifier(raw) && raw.includes(' ')) return raw
  return ''
}

async function resolvePortalActorFullName(authUser: AuthUser): Promise<string> {
  const direct = String(authUser.displayName ?? '').trim()
  if (direct && !isUuidLike(direct) && !looksLikeEmployeeIdentifier(direct)) return direct
  const fromEmp = await resolveUserOrEmployeeDisplayName(authUser.employeeNo || authUser.userID, authUser).catch(() => '')
  return fromEmp || authUser.employeeNo || authUser.userID || 'Portal User'
}

async function enrichAttachmentsWithUploaders<T extends { id: string; fileName: string; attachedBy?: string }>(
  attachments: T[],
  options: { tableId: number; docNo: string; lineNo?: number; fallbackUploaderName?: string },
): Promise<T[]> {
  const lineNo = options.lineNo ?? 0
  return Promise.all(
    attachments.map(async (item) => {
      const recorded = options.docNo
        ? lookupRecordedAttachmentUploader(options.tableId, options.docNo, lineNo, item.id, item.fileName)
        : null
      if (recorded?.actorName) {
        return { ...item, attachedBy: recorded.actorName }
      }
      const rawBy = String(item.attachedBy ?? '').trim()
      if (rawBy && !isUuidLike(rawBy)) {
        const lookedUp = await resolveUserOrEmployeeDisplayName(rawBy).catch(() => '')
        return {
          ...item,
          attachedBy:
            lookedUp ||
            (!looksLikeEmployeeIdentifier(rawBy) ? rawBy : options.fallbackUploaderName || ''),
        }
      }
      return {
        ...item,
        attachedBy:
          options.fallbackUploaderName && !isUuidLike(options.fallbackUploaderName)
            ? options.fallbackUploaderName
            : '',
      }
    }),
  )
}

function hodOrgScopeCodes(authUser: AuthUser) {
  const codes = new Set<string>()
  for (const value of [authUser.department, ...(authUser.permissionDepartments ?? [])]) {
    const code = String(value ?? '').trim()
    if (code) codes.add(code)
  }
  return [...codes]
}

async function fetchEmployeesByOrgScope(scopeCodes: string[], excludeEmployeeNo: string) {
  if (scopeCodes.length === 0) return [] as ODataRecord[]
  const base = `No ne '${odataString(excludeEmployeeNo)}' and Status eq 'Active'`
  const queries = scopeCodes.flatMap((code) => {
    const escaped = odataString(code)
    return [
      `${base} and GlobalDimension2Code eq '${escaped}'`,
      `${base} and DepartmentCode eq '${escaped}'`,
      `${base} and Department eq '${escaped}'`,
    ]
  })
  const results = await Promise.all(
    queries.map((filter) =>
      fetchOData('QyHREmployee', { $filter: filter }).catch(() => [] as ODataRecord[]),
    ),
  )
  const employees = new Map<string, ODataRecord>()
  for (const rows of results) {
    for (const row of Array.isArray(rows) ? rows : []) {
      const employeeNo = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (employeeNo) employees.set(employeeNo.trim().toUpperCase(), row)
    }
  }
  return [...employees.values()]
}

async function fetchHodDepartmentStaff(authUser: AuthUser) {
  return fetchEmployeesByOrgScope(hodOrgScopeCodes(authUser), authUser.employeeNo)
}

/** QyHREmployee often omits Annual Leave balance (or is 0 for External staff) — fill from StaffPortal SOAP. */
async function hodStaffLeaveBalance(employeeNo: string, row: ODataRecord) {
  const fromOData = employeeAnnualLeaveBalance(row)
  if (fromOData !== null && fromOData > 0) return fromOData
  if (!employeeNo) return fromOData
  try {
    const soap = await callSoapMethod('FnGetEmployeeLeaveBalances', { employeeNo })
    const parsed = parseEmployeeLeaveBalancesReturn(soap.returnValue)
    if (parsed.annualLeaveBalance !== null) return parsed.annualLeaveBalance
    if (parsed.employeeEarnedLeaveDays !== null) return parsed.employeeEarnedLeaveDays
  } catch {
    // leave blank when BC SOAP is unavailable
  }
  return fromOData
}

async function mapHodDepartmentStaffRows(authUser: AuthUser, rows: ODataRecord[]) {
  return Promise.all(
    rows.map(async (row) => {
      const employeeNo = text(row, ['No', 'EmployeeNo'])
      return {
        id: employeeNo,
        employeeNo,
        employee: employeeDisplayName(row) || employeeNo,
        jobTitle: text(row, ['JobTitle', 'Job_Title']),
        department: text(row, ['DepartmentName', 'Department_Name'], authUser.departmentName),
        employmentDate: text(row, ['EmploymentDate', 'DateOfJoin']),
        status: text(row, ['Status'], 'Active'),
        leaveBalance: await hodStaffLeaveBalance(employeeNo, row),
      }
    }),
  )
}

async function hodEmployeeInScope(authUser: AuthUser, employeeNo: string) {
  const wanted = employeeNo.trim().toUpperCase()
  if (!wanted) return null
  const rows = await fetchHodDepartmentStaff(authUser)
  return rows.find((row) => text(row, ['No', 'EmployeeNo', 'Employee_No']).trim().toUpperCase() === wanted) ?? null
}

async function activeLeaveForEmployee(employeeNo: string) {
  const today = new Date().toISOString().slice(0, 10)
  const rows = (await fetchOData('QyHRLeaveApplications', {
    $filter:
      `EmployeeNo eq '${odataString(employeeNo)}'` +
      ` and Status eq 'Posted'`,
  }).catch(() => [])) as ODataRecord[]
  for (const row of Array.isArray(rows) ? rows : []) {
    const startDate = text(row, ['Start_Date', 'StartDate']).slice(0, 10)
    const endDate = text(row, ['End_Date', 'EndDate']).slice(0, 10)
    if ((!startDate || startDate <= today) && endDate && endDate >= today) return row
  }
  return null
}

const attendanceMacCache = new Map<string, string>()

function attendanceMacCacheKey(employeeNo: string, date: string) {
  return `${employeeNo}:${date.slice(0, 10)}`
}

function rememberAttendanceMac(employeeNo: string, date: string, macAddress: string) {
  const mac = normalizeMacAddress(macAddress)
  if (!mac || !employeeNo || !date) return
  attendanceMacCache.set(attendanceMacCacheKey(employeeNo, date), mac)
}

function cachedAttendanceMac(employeeNo: string, date: string) {
  return attendanceMacCache.get(attendanceMacCacheKey(employeeNo, date)) ?? ''
}

function attendanceMacValue(row: ODataRecord) {
  const directMac = normalizeMacAddress(
    text(row, [
      'MacAddress',
      'MAC_Address',
      'MACAddress',
      'ComputerMAC',
      'PCMACAddress',
      'PC_MAC_Address',
      'Computer_MAC',
    ]),
  )
  if (directMac) return directMac

  for (const key of [
    'LocationCoordinates',
    'Location',
    'CheckinLocation',
    'CheckInLocation',
    'Check_In_Location',
    'SigninLocation',
    'SignInLocation',
    'Sign_In_Location',
    'CheckoutLocation',
    'CheckOutLocation',
    'SignoutLocation',
    'Coordinates',
  ]) {
    const mac = macFromAttendanceLocation(text(row, [key]))
    if (mac) return mac
  }
  return ''
}

async function employeeRegisteredMac(employeeNo: string) {
  const rows = (await fetchOData('QyHREmployee', {
    $filter: `No eq '${odataString(employeeNo)}'`,
    $top: 1,
  }).catch(() => [])) as ODataRecord[]
  const row = Array.isArray(rows) ? rows[0] : null
  if (!row) return ''
  return attendanceMacValue(row)
}

async function resolveAttendanceMacForAction(
  req: Request,
  authUser: AuthUser,
  body: Record<string, unknown> = {},
) {
  const clientIps = Array.isArray(body.clientIps)
    ? body.clientIps.map((value) => String(value))
    : []
  const deviceId = String(body.deviceId ?? '')
  const resolved = await resolveAttendanceMacAddress(req, {
    bodyMac: String(body.macAddress ?? ''),
    clientIps,
    employeeNo: authUser.employeeNo,
  })
  if (resolved) return resolved
  const fromDevice = persistedDeviceMac(deviceId)
  if (fromDevice) return fromDevice
  const fromEmployee = await employeeRegisteredMac(authUser.employeeNo)
  if (fromEmployee) return fromEmployee
  return resolveAttendanceIdentifier({ deviceId })
}

function attendanceRow(row: ODataRecord, authUser: AuthUser) {
  const date = text(row, ['Date', 'AttendanceDate', 'PostingDate'])
  const today = new Date().toISOString().slice(0, 10)
  const employeeNo = text(row, ['StaffNo', 'EmployeeNo'], authUser.employeeNo)
  const macAddress =
    attendanceMacValue(row) ||
    cachedAttendanceMac(employeeNo, date) ||
    persistedEmployeeMac(employeeNo)
  return {
    id: text(row, ['EntryNo', 'Entry_No', 'SystemId'], `${authUser.employeeNo}-${date}`),
    date,
    staffName: text(row, ['StaffName', 'EmployeeName'], authUser.displayName),
    employeeNo: text(row, ['StaffNo', 'EmployeeNo'], authUser.employeeNo),
    timeIn: attendanceClockValue(row, ['TimeIn', 'CheckInTime', 'SignInTime']),
    timeOut: attendanceClockValue(row, ['Timeout', 'TimeOut', 'CheckOutTime', 'SignOutTime']),
    hoursWorked: text(row, ['HoursWorked', 'Hours']),
    macAddress,
    location: macAddress,
    comments: [
      text(row, ['SigninComments', 'SignInComments']),
      text(row, ['SignoutComments', 'SignOutComments']),
      text(row, ['Comments', 'Comment']),
    ].filter(Boolean).join(' · '),
    highlight: date.slice(0, 10) === today,
  }
}

function attendanceMinutes(value: unknown) {
  const match = String(value ?? '').match(/(?:T|^)(\d{1,2}):(\d{2})/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null
}

function localIsoDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

export function weeklyLateAttendanceSummary(rows: ODataRecord[], threshold: number, now = new Date()) {
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const day = weekStart.getDay()
  weekStart.setDate(weekStart.getDate() - (day === 0 ? 6 : day - 1))
  const start = localIsoDate(weekStart)
  const end = localIsoDate(now)
  const lateCount = rows.filter((row) => {
    const date = text(row, ['Date', 'AttendanceDate', 'PostingDate']).slice(0, 10)
    const timeIn = attendanceMinutes(text(row, ['TimeIn', 'CheckInTime', 'SignInTime']))
    return date >= start && date <= end && timeIn !== null && timeIn > 8 * 60 + 50
  }).length
  return {
    weekStart: start,
    throughDate: end,
    lateCount,
    threshold,
    notify: lateCount >= threshold,
    message:
      lateCount >= threshold
        ? `You have arrived after the 8:50 AM grace time ${lateCount} time(s) this week.`
        : '',
  }
}

function normalizedEmployeeNo(row: ODataRecord) {
  return text(row, ['StaffNo', 'Staff_No', 'EmployeeNo', 'Employee_No', 'No']).trim().toUpperCase()
}

export function filterAttendanceRowsForEmployees(rows: ODataRecord[], employeeNos: string[]) {
  const allowed = new Set(employeeNos.map((value) => value.trim().toUpperCase()).filter(Boolean))
  return rows.filter((row) => allowed.has(normalizedEmployeeNo(row)))
}

export function employeeBelongsToDepartment(row: ODataRecord, department: string) {
  const expected = department.trim().toUpperCase()
  if (!expected) return false
  return [
    text(row, ['DepartmentCode', 'Department_Code']),
    text(row, ['GlobalDimension2Code', 'Global_Dimension_2_Code']),
  ].some((value) => value.trim().toUpperCase() === expected)
}

/** Build a complete HOD roster, including active staff with no ledger row today. */
export function buildDepartmentAttendanceRows(
  employees: ODataRecord[],
  ledgerRows: ODataRecord[],
  authUser: AuthUser,
  date: string,
) {
  const ledgerByEmployee = new Map(
    ledgerRows.map((row) => [normalizedEmployeeNo(row), row] as const),
  )
  return employees
    .filter((employee) => employeeBelongsToDepartment(employee, authUser.department))
    .filter((employee) => {
      const status = text(employee, ['Status', 'EmploymentStatus']).trim().toLowerCase()
      return !status || !['inactive', 'terminated', 'left'].includes(status)
    })
    .map((employee) => {
      const employeeNo = normalizedEmployeeNo(employee)
      const ledger = ledgerByEmployee.get(employeeNo)
      const base = ledger
        ? attendanceRow(ledger, authUser)
        : {
            id: `${employeeNo}-${date}`,
            date,
            staffName: '',
            employeeNo,
            timeIn: '',
            timeOut: '',
            hoursWorked: '',
            macAddress: persistedEmployeeMac(employeeNo),
            location: persistedEmployeeMac(employeeNo),
            comments: '',
            highlight: true,
          }
      const timeIn = String(base.timeIn ?? '')
      const timeOut = String(base.timeOut ?? '')
      const fullName = text(employee, ['FullName', 'Full_Name', 'Name']) ||
        [text(employee, ['FirstName', 'First_Name']), text(employee, ['LastName', 'Last_Name'])]
          .filter(Boolean)
          .join(' ')
      return {
        ...base,
        staffName: fullName || base.staffName || employeeNo,
        employeeNo,
        jobTitle: text(employee, ['JobTitle', 'Job_Title', 'JobTitleDescription']),
        department: text(employee, ['DepartmentName', 'Department_Name'], authUser.departmentName),
        status: attendanceClockValue({ value: timeOut }, ['value'])
          ? 'Signed Out'
          : attendanceClockValue({ value: timeIn }, ['value'])
            ? 'Signed In'
            : 'Not Signed In',
      }
    })
    .sort((left, right) => left.staffName.localeCompare(right.staffName))
}

function hrPolicyPublished(row: ODataRecord) {
  const value = text(row, ['Publish', 'publish']).trim().toLowerCase()
  return ['true', '1', 'yes'].includes(value)
}

function hrPolicyFileName(attachment: ODataRecord | undefined, documentNo: string) {
  if (!attachment) return `${documentNo || 'hr-document'}.pdf`
  const baseName = text(attachment, ['FileName', 'File_Name'], documentNo || 'hr-document')
  const extension = text(attachment, ['FileExtension', 'File_Extension']).replace(/^\./, '')
  if (!extension || baseName.toLowerCase().endsWith(`.${extension.toLowerCase()}`)) return baseName
  return `${baseName}.${extension}`
}

function hrPolicyMimeType(fileName: string) {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? ''
  return HR_POLICY_MIME_TYPES[extension] ?? 'application/octet-stream'
}

async function fetchHrPolicyAttachments() {
  let rows = (await fetchOData('QyDocumentAttachments', {
    $filter: `TableID eq ${HR_POLICY_TABLE_ID}`,
  }).catch(() => null)) as ODataRecord[] | null
  if (!Array.isArray(rows)) {
    rows = (await fetchOData('QyDocumentAttachments', {
      $filter: `Table_ID eq ${HR_POLICY_TABLE_ID}`,
    }).catch(() => [])) as ODataRecord[] | null
  }
  return Array.isArray(rows) ? rows : []
}

async function listHrPolicyDocuments(includeUnpublished: boolean) {
  const [documentRows, attachmentRows] = await Promise.all([
    fetchOData('PgHrDownloads') as Promise<ODataRecord[] | null>,
    fetchHrPolicyAttachments(),
  ])
  const attachmentByDocument = new Map<string, ODataRecord>()
  for (const attachment of attachmentRows) {
    const documentNo = text(attachment, ['No', 'No_']).trim().toUpperCase()
    if (documentNo && !attachmentByDocument.has(documentNo)) {
      attachmentByDocument.set(documentNo, attachment)
    }
  }

  return (Array.isArray(documentRows) ? documentRows : [])
    .map((row) => {
      const id = text(row, [
        'DocumentNo',
        'Document_No',
        'Document_No_',
        'No',
        'Code',
        'SystemId',
      ])
      const attachment = attachmentByDocument.get(id.trim().toUpperCase())
      const fileName = hrPolicyFileName(attachment, id)
      const published = hrPolicyPublished(row)
      return {
        id,
        title: text(
          row,
          ['DocumentDescription', 'Document_Description', 'Description', 'Title', 'Name'],
          id,
        ),
        category: text(
          row,
          ['DocumentCategory', 'Document_Category', 'Category', 'DocumentType'],
          'HR',
        ),
        updated: text(
          row,
          ['LastModifiedDateTime', 'SystemModifiedAt', 'Date', 'UpdatedAt'],
          text(attachment ?? {}, ['AttachedDate', 'Attached_Date']),
        ),
        fileName,
        mimeType: hrPolicyMimeType(fileName),
        attachmentId: text(attachment ?? {}, ['ID', 'Id', 'AttachmentID', 'Attachment_ID']),
        published,
      }
    })
    .filter((row) => Boolean(row.id) && (includeUnpublished || row.published))
    .sort((left, right) => left.title.localeCompare(right.title))
}

function contentDispositionFileName(fileName: string) {
  const cleaned = fileName.replace(/[\r\n"\\/]/g, '_').trim() || 'hr-document'
  const ascii = cleaned.replace(/[^\x20-\x7E]/g, '_')
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(cleaned)}`
}

function contentDispositionInline(fileName: string) {
  const cleaned = fileName.replace(/[\r\n"\\/]/g, '_').trim() || 'hr-document'
  const ascii = cleaned.replace(/[^\x20-\x7E]/g, '_')
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(cleaned)}`
}

export function buildPortalApiRouter() {
  const router = Router()

  // Version stamp for deploy tracking — before auth so it can be checked
  // from a browser/curl without logging in.
  router.get('/portal-build', (_req, res) => {
    res.json({ portalApiBuild: PORTAL_API_BUILD, time: new Date().toISOString() })
  })

  // Read-only BC connectivity report. Deliberately before requireAuth: when the
  // portal is broken, login is usually the thing that is broken, and this has to
  // be reachable with a plain browser hit on the host. Never echoes credentials.
  router.get(
    '/bc-diagnostics',
    safe(async (_req, res) => {
      const bases = configuredODataBases()

      const probe = async (base: string, service: string, query: Record<string, unknown>) => {
        const started = Date.now()
        try {
          const rows = await fetchODataFromBase(base, service, query)
          const list = Array.isArray(rows) ? rows : []
          return {
            base,
            service,
            query,
            ok: true,
            rowCount: list.length,
            ms: Date.now() - started,
            fields: list[0] ? Object.keys(list[0] as ODataRecord) : [],
            sample: list.slice(0, 3),
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const status = /Business Central OData (\d{3})/.exec(message)?.[1]
          return {
            base,
            service,
            query,
            ok: false,
            ms: Date.now() - started,
            status: status ? Number(status) : undefined,
            error: message.slice(0, 400),
          }
        }
      }

      // Connectivity/auth first, then the two masters the department dropdown needs.
      const probes: Array<Awaited<ReturnType<typeof probe>>> = []
      for (const base of bases) {
        probes.push(await probe(base, 'QyHREmployee', { $top: 1 }))
        probes.push(await probe(base, 'PgDepartmentsList', { $top: 3 }))
        probes.push(await probe(base, 'QyDimensionValues', { $top: 3 }))
      }

      const departmentFilters = [
        'Global_Dimension_No_ eq 2',
        "Dimension_Code eq 'DEPARTMENT'",
        "DimensionCode eq 'DEPARTMENT'",
        "Auxiliary_Index_1 eq 'DEPART/DIST'",
      ]
      const filterProbes = bases[0]
        ? await Promise.all(
            departmentFilters.map((filter) =>
              probe(bases[0]!, 'QyDimensionValues', { $filter: filter, $top: 3 }),
            ),
          )
        : []

      let departments: { count: number; sample: unknown[]; error?: string }
      try {
        const rows = await fetchRequestingDepartmentOptions()
        departments = { count: rows.length, sample: rows.slice(0, 10) }
      } catch (error) {
        departments = {
          count: 0,
          sample: [],
          error: error instanceof Error ? error.message.slice(0, 400) : String(error),
        }
      }

      let soap: { url: string; ok: boolean; status?: number; error?: string }
      try {
        const response = await fetch(config.BC_SOAP_CODEUNIT_URL, {
          signal: AbortSignal.timeout(config.BC_REQUEST_TIMEOUT_MS),
        })
        soap = { url: config.BC_SOAP_CODEUNIT_URL, ok: response.ok, status: response.status }
      } catch (error) {
        soap = {
          url: config.BC_SOAP_CODEUNIT_URL,
          ok: false,
          error: error instanceof Error ? error.message.slice(0, 200) : String(error),
        }
      }

      res.json({
        portalApiBuild: PORTAL_API_BUILD,
        time: new Date().toISOString(),
        config: {
          odataBases: bases,
          soapCodeunitUrl: config.BC_SOAP_CODEUNIT_URL,
          authMode: config.BC_AUTH_MODE,
          navUser: config.BC_NAV_USER ? `${config.BC_NAV_USER.slice(0, 2)}***` : '(empty)',
          requestTimeoutMs: config.BC_REQUEST_TIMEOUT_MS,
        },
        soap,
        probes: [...probes, ...filterProbes],
        departments,
      })
    }),
  )

  router.use(requireAuth)

  router.get(
    '/ict/helpdesk/meta',
    safe(async (req, res) => {
      const authUser = user(req)
      const [requestTypes, officersRaw] = await Promise.all([
        listIctHelpdeskRequestTypes().catch(() => []),
        listIctHelpdeskOfficers().catch(() => []),
      ])
      const officers = [...officersRaw]
      // Ensure override ICT admins appear in the assign dropdown even if BC
      // "ICT Officer" flags are not set yet.
      for (const empNo of config.ICT_OVERRIDE_EMPNOS) {
        const no = String(empNo ?? '').trim()
        if (!no) continue
        if (officers.some((row) => String(row.employeeNo).toUpperCase() === no.toUpperCase())) continue
        officers.push({
          employeeNo: no,
          name: no.toUpperCase() === 'ABH-114' ? 'Hermon Getachew' : no,
        })
      }
      res.json({
        canManageDesk: authUserIsIctAdmin(authUser),
        requestTypes,
        officers,
        priorities: [
          { value: 'Critical', label: 'Critical' },
          { value: 'High', label: 'High' },
          { value: 'Medium', label: 'Medium' },
          { value: 'Low', label: 'Low' },
        ],
        statuses: [
          { value: 'NEW', label: 'New' },
          { value: 'ASSIGNED', label: 'Assigned' },
          { value: 'IN_PROGRESS', label: 'In Progress' },
          { value: 'PENDING_USER', label: 'Pending User' },
          { value: 'PENDING_VENDOR', label: 'Pending Vendor' },
          { value: 'RESOLVED', label: 'Resolved' },
          { value: 'CLOSED', label: 'Closed' },
          { value: 'CANCELLED', label: 'Cancelled' },
        ],
      })
    }),
  )

  router.get(
    '/ict/helpdesk/tickets',
    safe(async (req, res) => {
      const authUser = user(req)
      const scopeParam = String(req.query.scope ?? '').toLowerCase()
      const canManageDesk = authUserIsIctAdmin(authUser)
      // Explicit desk/mine. Default for ICT officers is desk so Hermon sees staff tickets.
      const ictView =
        canManageDesk && scopeParam !== 'mine' && (scopeParam === 'desk' || scopeParam === '')
      const rows = await listIctHelpdeskTickets(authUser.employeeNo, ictView)
      res.json({ rows, scope: ictView ? 'desk' : 'mine', canManageDesk })
    }),
  )

  router.get(
    '/ict/helpdesk/tickets/:no',
    safe(async (req, res) => {
      const authUser = user(req)
      const ticket = await getIctHelpdeskTicket(String(req.params.no))
      if (
        !authUserIsIctAdmin(authUser) &&
        ticket.requestedBy.toUpperCase() !== authUser.employeeNo.toUpperCase()
      ) {
        throw portalError('You can only view your own ICT Helpdesk tickets', 403)
      }
      res.json({ ticket, canManageDesk: authUserIsIctAdmin(authUser) })
    }),
  )

  router.post(
    '/ict/helpdesk/tickets',
    safe(async (req, res) => {
      const authUser = user(req)
      const body = (req.body ?? {}) as Record<string, unknown>
      const subject = String(body.subject ?? '').trim()
      const description = String(body.description ?? '').trim()
      const requestType = String(body.requestType ?? '').trim()
      const priority = String(body.priority ?? 'Medium').trim() || 'Medium'
      if (!subject) throw portalError('Subject / Title is required', 422)
      if (!description) throw portalError('Description of the issue is required', 422)
      if (!requestType) throw portalError('Request Type is required', 422)

      const ticket = await createIctHelpdeskTicket({
        employeeNo: authUser.employeeNo,
        dim1: String(body.division || body.dim1 || authUser.branchCode || '').trim(),
        dim2: String(body.department || body.dim2 || authUser.department || '').trim(),
        priorityCode: priority,
        requestType,
        subject,
        description,
        contactPhone: String(body.contactPhone || authUser.phoneNumber || '').trim(),
        contactEmail: String(body.contactEmail || authUser.email || '').trim(),
        locationBranch: String(body.locationBranch || authUser.branchName || authUser.branchCode || '').trim(),
        requiredDate: String(body.requiredDate || body.expectedResolutionDate || '').trim(),
        attachmentName: String(body.attachmentName || '').trim(),
      })
      res.status(201).json({ ticket })
    }),
  )

  router.patch(
    '/ict/helpdesk/tickets/:no',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUserIsIctAdmin(authUser)) {
        throw portalError('Only ICT officers can update helpdesk assignment and resolution', 403)
      }
      const current = await getIctHelpdeskTicket(String(req.params.no))
      if (ictTicketIsFinal(current)) {
        throw portalError('Closed or cancelled tickets cannot be reopened or updated', 409)
      }
      const body = (req.body ?? {}) as Record<string, unknown>
      const nextStatus = String(body.trackingStatus || body.status || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '_')
      if (nextStatus === 'NEW' && String(current.trackingStatus || '').toUpperCase() !== 'NEW') {
        throw portalError('Tickets cannot be moved back to New', 422)
      }
      const ticket = await updateIctHelpdeskTicket({
        docNo: String(req.params.no),
        actorEmployeeNo: authUser.employeeNo,
        trackingStatus: String(body.trackingStatus || body.status || '').trim(),
        assignee: String(body.assignee || '').trim(),
        ictTeam: String(body.ictTeam || '').trim(),
        expectedResolve: String(body.expectedResolutionDate || '').trim(),
        actionTaken: String(body.actionTaken || '').trim(),
        rootCause: String(body.rootCause || '').trim(),
        resolutionRemarks: String(body.resolutionRemarks || body.resolution || '').trim(),
        closureReason: String(body.closureReason || '').trim(),
        satisfaction: Number(body.satisfaction ?? 0) || 0,
        userClosingRemarks: String(body.userClosingRemarks || '').trim(),
      })
      res.json({ ticket })
    }),
  )

  router.post(
    '/ict/helpdesk/tickets/:no/cancel',
    safe(async (req, res) => {
      const authUser = user(req)
      const current = await getIctHelpdeskTicket(String(req.params.no))
      if (ictTicketIsFinal(current)) {
        throw portalError('Closed or cancelled tickets cannot be changed', 409)
      }
      const isOwner = current.requestedBy.toUpperCase() === authUser.employeeNo.toUpperCase()
      if (!isOwner && !authUserIsIctAdmin(authUser)) {
        throw portalError('You can only cancel your own ICT Helpdesk tickets', 403)
      }
      // Requesters may cancel only while the ticket is still New / unassigned work.
      if (!authUserIsIctAdmin(authUser)) {
        const tracking = String(current.trackingStatus || '').toUpperCase().replace(/\s+/g, '_')
        if (!['NEW', 'SUBMITTED', ''].includes(tracking)) {
          throw portalError('You can only cancel your ticket before ICT starts working on it', 422)
        }
      }
      const remarks = String((req.body as Record<string, unknown> | undefined)?.remarks ?? '').trim()
      if (!remarks) throw portalError('Cancellation remarks are required', 422)
      const ticket = await cancelIctHelpdeskTicket(String(req.params.no), remarks)
      res.json({ ticket })
    }),
  )

  router.post(
    '/ict/helpdesk/tickets/:no/confirm',
    safe(async (req, res) => {
      const authUser = user(req)
      const current = await getIctHelpdeskTicket(String(req.params.no))
      if (ictTicketIsFinal(current)) {
        throw portalError('This ticket is already closed', 409)
      }
      if (current.requestedBy.toUpperCase() !== authUser.employeeNo.toUpperCase()) {
        throw portalError('Only the requester can confirm resolution', 403)
      }
      const body = (req.body ?? {}) as Record<string, unknown>
      const remarks = String(body.remarks || body.userComments || '').trim()
      const satisfaction = Number(body.satisfaction ?? 0) || 0
      if (satisfaction < 1 || satisfaction > 5) {
        throw portalError('User satisfaction rating must be between 1 and 5', 422)
      }
      const ticket = await confirmIctHelpdeskTicket(String(req.params.no), remarks || 'Confirmed', satisfaction)
      res.json({ ticket })
    }),
  )

  router.get(
    '/lookups/:catalog',
    safe(async (req, res) => {
      const catalog = String(req.params.catalog)
      if (catalog === 'employee-dependants') {
        const authUser = user(req)
        const employeeNo = odataString(authUser.employeeNo)
        const rows = await fetchOData('QyHREmployeeKin', {
          $filter: `EmployeeCode eq '${employeeNo}'`,
        }).catch(() => [] as ODataRecord[])
        const mapped = mapEmployeeDependantLookupRows(Array.isArray(rows) ? rows : [])
        res.json({ rows: mapped })
        return
      }

      const rootSpec = LOOKUP_SPECS[catalog]
      if (!rootSpec) throw portalError(`Unsupported lookup catalog: ${catalog}`, 404)

      const mapLookupRows = (spec: LookupSpec, rows: unknown) =>
        (Array.isArray(rows) ? rows : [])
          .filter((row) => lookupMatches(row, spec))
          .map((row) => {
            const value = text(row, spec.valueKeys)
            if (!value) return null
            const meta = Object.fromEntries(
              Object.entries(spec.meta ?? {}).map(([key, keys]) => [key, text(row, keys)]),
            )
            return {
              value,
              label: lookupLabel(row, spec, value),
              ...(Object.keys(meta).length ? { meta } : {}),
            }
          })
          .filter(Boolean)

      if (catalog === 'departments') {
        let mapped = await fetchRequestingDepartmentOptions()
        if (mapped.length === 0) {
          let spec: LookupSpec | undefined = rootSpec
          while (spec) {
            try {
              const rows = await fetchODataFirstBase(spec.service, {
                ...(spec.filter ? { $filter: spec.filter } : {}),
              })
              const fallbackMapped = mapLookupRows(spec, rows).filter(
                (row): row is { value: string; label: string; meta?: Record<string, string> } =>
                  Boolean(row),
              )
              if (fallbackMapped.length > 0) {
                mapped = fallbackMapped
                break
              }
            } catch {
              // try next fallback spec
            }
            spec = spec.fallback
          }
        }
        const authUser = user(req)
        const employeeDept = String(authUser.department ?? '').trim()
        const employeeDeptName = String(authUser.departmentName ?? '').trim()
        for (const candidate of [employeeDept, employeeDeptName]) {
          if (!candidate) continue
          const resolvedDept = await resolveRequestingDepartmentCode(candidate)
          if (
            resolvedDept &&
            resolvedDept.length <= 20 &&
            !mapped.some((row) => row.value === resolvedDept)
          ) {
            mapped = [
              {
                value: resolvedDept,
                label:
                  employeeDeptName && employeeDeptName !== resolvedDept
                    ? employeeDeptName
                    : resolvedDept,
              },
              ...mapped,
            ]
            break
          }
        }
        res.json({ rows: mapped })
        return
      }

      // Walk primary + nested fallbacks until one returns mapped options.
      let spec: LookupSpec | undefined = rootSpec
      let mapped: ReturnType<typeof mapLookupRows> = []
      let lastError: unknown
      while (spec) {
        try {
          const rows = await fetchOData(spec.service, {
            ...(spec.filter ? { $filter: spec.filter } : {}),
          })
          mapped = mapLookupRows(spec, rows)
          if (mapped.length > 0) break
          if (!spec.fallback) break
          spec = spec.fallback
        } catch (error) {
          lastError = error
          if (!spec.fallback) throw error
          spec = spec.fallback
        }
      }
      if (mapped.length === 0 && lastError && !rootSpec.fallback) throw lastError

      if (catalog === 'divisions') {
        const authUser = user(req)
        const branchCode = String(authUser.branchCode ?? '').trim()
        const branchName = String(authUser.branchName ?? '').trim()
        for (const candidate of [branchCode, branchName]) {
          if (!candidate || candidate.length > 20) continue
          if (!mapped.some((row) => row && row.value === candidate)) {
            mapped = [
              {
                value: candidate,
                label: branchName && branchName !== candidate ? `${candidate} - ${branchName}` : candidate,
              },
              ...mapped,
            ]
          }
          break
        }
      }

      if (catalog === 'claim-types' && mapped.length === 0) {
        const claimRows = await fetchReceiptPaymentClaimTypeRows()
        mapped = mapLookupRows(rootSpec, claimRows)
      }
      if (catalog === 'claim-types') {
        mapped = mergeClaimTypeLookupRows(
          mapped.filter(
            (row): row is { value: string; label: string; meta?: Record<string, string> } =>
              Boolean(row),
          ),
        )
      }

      if (catalog === 'petty-cash-types') {
        // Prefer SOAP Expense Category list (BC 1.0.3.632+) — never show supplier/WHT payment codes.
        try {
          const soap = await callSoapMethod('PortalPettyCashExpenseCategories', {})
          const parsed = parseSoapJson(soap.returnValue)
          const categories = Array.isArray(parsed.categories) ? parsed.categories : []
          const soapMapped = categories
            .map((row) => {
              if (!row || typeof row !== 'object') return null
              const record = row as Record<string, unknown>
              const value = String(record.code ?? record.Code ?? '').trim()
              if (!value) return null
              const label = String(record.description ?? record.Description ?? value).trim() || value
              const hay = `${value} ${label}`.toUpperCase()
              if (
                hay.includes('SUPPLIER') ||
                hay.includes('VEND') ||
                hay.includes('WHT') ||
                hay.includes('WITHHOLD')
              ) {
                return null
              }
              return {
                value,
                label,
                meta: {
                  accountNo: String(record.glAccount ?? record.GLAccount ?? '').trim(),
                  accountName: label,
                },
              }
            })
            .filter(Boolean) as Array<{ value: string; label: string; meta?: Record<string, string> }>
          if (soapMapped.length > 0) {
            mapped = soapMapped
          }
        } catch {
          // Fall through to OData / Receipts & Payment Types.
        }
        mapped = mapped.filter((row) => {
          if (!row) return false
          const hay = `${row.value} ${row.label}`.toUpperCase()
          return !(
            hay.includes('SUPPLIER') ||
            hay.includes('VEND') ||
            hay.includes('WHT') ||
            hay.includes('WITHHOLD')
          )
        })
        if (mapped.length === 0) {
          const paymentRows = await filterPettyCashTypesByUsableGl(
            await fetchReceiptPaymentPettyCashTypeRows(),
          )
          mapped = mapLookupRows(rootSpec, paymentRows).filter((row) => {
            if (!row) return false
            const hay = `${row.value} ${row.label}`.toUpperCase()
            return !(
              hay.includes('SUPPLIER') ||
              hay.includes('VEND') ||
              hay.includes('WHT') ||
              hay.includes('WITHHOLD')
            )
          })
        }
      }

      if (catalog === 'imprest-types' && mapped.length === 0) {
        const imprestRows = await fetchReceiptPaymentImprestTypeRows()
        mapped = mapLookupRows(rootSpec, imprestRows)
      }

      res.json({ rows: mapped })
    }),
  )

  router.get(
    '/requests',
    safe(async (req, res) => {
      const module = typeof req.query.module === 'string' ? req.query.module : ''
      if (!isSupportedModule(module)) {
        throw portalError(
          `${module || 'This module'} is not implemented in the Business Central codeunit`,
          501,
          'UNSUPPORTED_MODULE',
        )
      }
      res.json(
        await mappedModuleRows(module, user(req), {
          gatePassSource: module === 'gatePass'
            ? gatePassSourceFromQuery(req.query.source)
            : undefined,
        }),
      )
    }),
  )

  router.post(
    '/requests',
    safe(async (req, res) => {
      const module = typeof req.body?.module === 'string' ? req.body.module : ''
      if (!isSupportedModule(module)) {
        throw portalError(
          `${module || 'This module'} is not implemented in the Business Central codeunit`,
          501,
          'UNSUPPORTED_MODULE',
        )
      }
      const spec = findFrontendModuleSpec(module)
      if (!spec) {
        throw portalError(
          `${module} uses a dedicated Business Central endpoint`,
          501,
          'DEDICATED_MODULE_ENDPOINT',
        )
      }
      const authUser = user(req)
      // Client rule (17 Nov 2026, BC 1.0.3.667): no new advance while 4 are not settled — refused before a draft exists.
      if (spec.module === 'imprest' && req.body?.submit === true) {
        await assertAdvanceRequestAllowed(String(authUser.employeeNo ?? '').trim())
      }
      // One BC document per form even on double clicks or network retries (clientRequestId).
      const no = await createOnce(createOnceKey(authUser.employeeNo, module, req.body?.clientRequestId), () =>
        createPortalModuleRequest(spec, authUser, req.body ?? {}),
      )
      res.status(201).json(await requestDetail(`${module}-${no}`, authUser, { fast: true }))
    }),
  )

  router.post(
    '/requests/:id/submit',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      forgetNotifications(authUser)
      const { module, no } = parseRequestId(requestId)
      if (module === 'leave') {
        throw portalError('Leave requests are submitted when they are created', 422)
      }
      const spec = findFrontendModuleSpec(module)
      if (!spec) throw portalError(`${module} is not supported`, 501)
      await requireOwnedPortalRequest(requestId, authUser)
      const resubmission = await sendBackResubmission(spec, no).catch(() => null)
      const correctedLines = resubmission
        ? await documentLinesForCorrection(module, no, authUser).catch(() => null)
        : null
      await submitPortalModuleRequest(spec, authUser, no)
      if (module === 'imprestSurrender') {
        await clearSettlementReturnOverlay(no).catch(() => null)
      }
      if (resubmission && correctedLines) {
        try {
          const sentBackEntryNo = Number(text(resubmission.sentBack, ['EntryNo', 'Entry_No'])) || 0
          recordCorrection(module, no, sentBackEntryNo, correctedLines)
        } catch (error) {
          console.warn(`Could not record the corrections of ${no}`, error)
        }
      }
      if (resubmission?.kept.length) {
        await keepApprovalsAfterCorrection(spec, module, no, resubmission).catch((error) =>
          console.warn(`Could not keep the earlier approvals of ${no} after correction`, error),
        )
      }
      const detail = promoteDetailAfterApprovalSubmit(
        module as PortalModuleKey,
        await requestDetail(requestId, authUser).catch(() => ({
          id: requestId,
          status: 'Pending Approval',
        })),
      )
      res.json(detail)
    }),
  )

  router.get(
    '/requests/:id',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module } = parseRequestId(requestId)
      if (module === 'leave') {
        const detail = await resolveLeaveRequestDetail(requestId, authUser, {
          allowMissingSource: true,
        })
        if (detail) {
          res.json(detail)
          return
        }
        throw portalError('Leave request not found', 404, 'REQUEST_NOT_FOUND')
      }
      const detail = await requestDetail(requestId, authUser)
      if (module === 'imprestSurrender') {
        const overlay = getSettlementReturnOverlay(String(detail.requestNo ?? ''))
        if (overlay?.active && ['Pending Approval', 'Approved', 'Draft', 'Open'].includes(String(detail.status ?? ''))) {
          const payload = (detail.payload && typeof detail.payload === 'object' ? detail.payload : {}) as Record<string, unknown>
          res.json({
            ...detail,
            status: 'Returned',
            payload: {
              ...payload,
              ReturnedForCorrection: true,
              ReturnComment: overlay.comment,
              ReturnedBy: overlay.returnedBy,
              ReturnedAt: overlay.returnedAt,
              sentBack: {
                reason: overlay.comment,
                sentBackBy: overlay.returnedBy,
                sentBackAt: overlay.returnedAt,
                reopenRequired: false,
              },
            },
          })
          return
        }
      }
      // A store LPR runs on its BC card actions (no draft edit / Request Approval / delete in the portal).
      if (module === 'purchaseRequisition' && (await isStoreLprDocument(String(detail.requestNo ?? '')))) {
        res.json({ ...detail, payload: { ...(detail.payload as Record<string, unknown>), LocalPurchaseFromStore: true } })
        return
      }
      res.json(detail)
    }),
  )

  router.post(
    '/requests/:id/cancel',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      const spec = findFrontendModuleSpec(module)
      if (!spec) {
        throw portalError(
          `${module} uses a dedicated Business Central endpoint`,
          501,
          'DEDICATED_MODULE_ENDPOINT',
        )
      }
      await requireOwnedPortalRequest(requestId, authUser)
      await cancelPortalModuleRequest(spec, authUser, no)
      res.json(await requestDetail(requestId, authUser).catch(() => ({ id: requestId, status: 'Cancelled' })))
    }),
  )

  router.delete(
    '/requests/:id',
    safe(async (req, res) => {
      const authUser = user(req)
      const requestId = String(req.params.id ?? '').trim()
      const { module, no } = parseRequestId(requestId)
      if (module === 'leave') {
        throw portalError(
          'Use the leave delete endpoint for leave drafts',
          400,
          'USE_LEAVE_DELETE',
        )
      }
      const spec = findFrontendModuleSpec(module)
      if (!spec) {
        throw portalError(
          `${module} uses a dedicated Business Central endpoint`,
          501,
          'DEDICATED_MODULE_ENDPOINT',
        )
      }
      if (!spec.soap.deleteDocument) {
        throw portalError(
          'Documents cannot be deleted from the portal for this module yet.',
          501,
          'DELETE_NOT_SUPPORTED',
        )
      }
      const ownedRow = await requireOwnedPortalRequest(requestId, authUser)
      if (module === 'purchaseRequisition') {
        const isOwner = portalModuleDocumentOwnedByUser(ownedRow, spec, authUser)
        const isStoreLpr =
          storeOriginatedPurchaseVisible(ownedRow, spec, true) || (await isStoreLprDocument(no))
        if (isStoreLpr) {
          throw portalError(
            'Purchase requisitions linked to an approved Store Request cannot be deleted. Use "Return to Store Manager" instead so the link and audit trail remain intact.',
            422,
            'LPR_DELETE_FORBIDDEN',
          )
        }
        if (!isOwner) {
          throw portalError(
            'Only the original requester can delete an unlinked draft Purchase Requisition.',
            403,
            'DELETE_FORBIDDEN',
          )
        }
      }
      const detail = await requestDetail(requestId, authUser).catch(() => null)
      const status = String(detail?.status ?? '').trim()
      const normalizedStatus = status.toLowerCase()
      const deletable = portalDraftDeleteAllowed(module, status)
      if (!deletable) {
        const storeDeleteMessage =
          normalizedStatus === 'pending approval'
            ? 'Cancel the pending approval first. After Business Central reopens the Store requisition, the draft can be deleted.'
            : 'A Store requisition can only be permanently deleted while its Business Central status is Open. Released, Posted, Rejected, and Cancelled documents are retained for audit.'
        throw portalError(
          module === 'storeRequisition'
            ? storeDeleteMessage
            : normalizedStatus === 'pending approval'
              ? 'Cancel the pending approval first; then the draft can be deleted.'
              : 'Only draft, cancelled, or rejected documents can be permanently deleted. Approved documents cannot be deleted.',
          422,
          'DELETE_NOT_ALLOWED',
        )
      }
      await deletePortalModuleDocument(spec, authUser, no)
      res.json({ ok: true, message: 'Draft permanently deleted.' })
    }),
  )

  // --- ESS multi-step flow: edit header, line CRUD, post-create attachments ---
  // These mirror the `/api/staff/:module/...` SOAP routes but follow the React
  // `/api/requests/:id/...` JSON contract used by MultiStepRequestPage.

  function requireMutableModule(id: string) {
    const { module, no } = parseRequestId(id)
    if (module === 'leave') {
      throw portalError('Leave requests cannot be edited line-by-line', 422)
    }
    const spec = findFrontendModuleSpec(module)
    if (!spec) {
      throw portalError(`${module} uses a dedicated Business Central endpoint`, 501)
    }
    return { module, no, spec }
  }

  async function requireOwnedPortalRequest(requestId: string, authUser: AuthUser) {
    const { module, no } = parseRequestId(requestId)
    if (module === 'leave') {
      const row = await fetchLeaveApplication(no, {
        employeeNo: authUser.employeeNo,
        userId: authUser.userID,
      })
      if (!row || !leaveRecordOwnedByUser(row, authUser)) {
        throw portalError('Request not found', 404, 'REQUEST_NOT_FOUND')
      }
      return row
    }
    const spec = findFrontendModuleSpec(module)
    if (!spec) throw portalError(`${module} uses a dedicated Business Central endpoint`, 501)
    const row = await getPortalModuleDocument(spec, authUser, no, false)
    if (!row) {
      throw portalError('Request not found', 404, 'REQUEST_NOT_FOUND')
    }
    if (portalModuleDocumentOwnedByUser(row, spec, authUser)) return row
    await warmLocalPurchaseAccess(module, authUser)
    if (await storeLprVisible(row, spec, authUser)) return row
    throw portalError('Request not found', 404, 'REQUEST_NOT_FOUND')
  }

  async function requireUploadableRequest(requestId: string, authUser: AuthUser) {
    const ownedRow = await requireOwnedPortalRequest(requestId, authUser)
    const detail = await requestDetail(requestId, authUser)
    const { module } = parseRequestId(requestId)
    if (!canModifyAttachmentsBeforeApproval(detail.status, detail.approvalSteps, ownedRow, module)) {
      throw portalError(
        'Attachments are locked because this request has already received an approval.',
        422,
        'ATTACHMENT_LOCKED',
      )
    }
    return detail
  }

  router.patch(
    '/requests/:id',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { no, spec } = requireMutableModule(requestId)
      await requireOwnedPortalRequest(requestId, authUser)
      await updatePortalModuleHeader(spec, authUser, no, req.body ?? {})
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.post(
    '/requests/:id/lines',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { no, spec } = requireMutableModule(requestId)
      await requireOwnedPortalRequest(requestId, authUser)
      await savePortalModuleLine(spec, authUser, no, { ...(req.body ?? {}), action: 'create' })
      res.status(201).json(await requestDetail(requestId, authUser))
    }),
  )

  router.put(
    '/requests/:id/lines',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { no, spec } = requireMutableModule(requestId)
      await requireOwnedPortalRequest(requestId, authUser)
      const lines = Array.isArray(req.body?.lines)
        ? (req.body.lines as Record<string, unknown>[])
        : []
      await setPortalModuleLines(spec, authUser, no, lines)
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.patch(
    '/requests/:id/lines/:lineId',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { no, spec } = requireMutableModule(requestId)
      await requireOwnedPortalRequest(requestId, authUser)
      await savePortalModuleLine(spec, authUser, no, {
        ...(req.body ?? {}),
        action: 'edit',
        lineNo: req.params.lineId,
      })
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.delete(
    '/requests/:id/lines/:lineId',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { no, spec } = requireMutableModule(requestId)
      await requireOwnedPortalRequest(requestId, authUser)
      await deletePortalModuleLine(spec, authUser, no, String(req.params.lineId))
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.patch(
    '/requests/:id/lines/:lineId/receive',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module } = parseRequestId(requestId)
      if (module !== 'storeRequisition') {
        throw portalError('Line receiving is only supported for Store Requisition', 422)
      }
      await requireOwnedPortalRequest(requestId, authUser)
      throw portalError(
        'Requester receive is not used. Inventory is reduced when Operations posts the GIV in Business Central.',
        422,
        'STORE_RECEIVE_DISABLED',
      )
    }),
  )

  router.get(
    '/requests/:id/procurement-process',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Purchase process applies to Purchase Requisition only', 422)
      }
      await requestDetail(requestId, authUser)
      const result = await callSoapMethod('GetPurchaseProcurementProcess', { requestNo: no })
      const process = parseProcurementProcess(result.returnValue)
      const linkOptions = await listProcurementLinkOptions(no, procurementStageCode(process)).catch(
        () => null,
      )
      res.json({
        ...process,
        ...(linkOptions
          ? {
              linkKind: linkOptions.kind,
              linkOptions: linkOptions.options,
            }
          : { linkOptions: [] }),
      })
    }),
  )

  router.post(
    '/requests/:id/procurement-process',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Purchase process applies to Purchase Requisition only', 422)
      }
      await requestDetail(requestId, authUser)
      const currentResult = await callSoapMethod('GetPurchaseProcurementProcess', { requestNo: no })
      const currentProcess = parseProcurementProcess(currentResult.returnValue)
      const actionComment = String(req.body?.actionComment ?? '').trim()
      const actionCode = assertPurchaseProcessActionAllowed(
        authUser,
        procurementStageCode(currentProcess),
        String(req.body?.actionCode ?? ''),
        actionComment,
      )
      const result = await callSoapMethod('UpdatePurchaseProcurementProcess', {
        requestNo: no,
        actionCode,
        linkedDocumentNo: String(req.body?.linkedDocumentNo ?? ''),
        actionComment,
        actorUserID: authUser.userID,
        actorJobTitle: String(authUser.jobTitle ?? ''),
      })
      res.json({
        process: parseProcurementProcess(result.returnValue),
        request: await requestDetail(requestId, authUser),
      })
    }),
  )

  router.get(
    '/requests/:id/requisition-voucher',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const detail = await approvedStoreDocument(requestId, authUser)
      const pdf = buildStoreBorrowingFormPdf(storeDocumentInput(detail, 'requisition'))
      sendPdf(res, pdf, `Store-Requisition-${detail.requestNo}.pdf`)
    }),
  )

  router.get(
    '/requests/:id/borrowing-form',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const detail = await approvedStoreDocument(requestId, authUser)
      // Older BC apps have no PortalStoreRequisitionPdf: keep the portal-built form.
      const pdf =
        (await storeRequisitionBcPdf(detail.requestNo, 'BORROWING')).pdf ??
        buildStoreBorrowingFormPdf(storeDocumentInput(detail, 'borrowing'))
      sendPdf(res, pdf, `Item-Borrowing-Form-${detail.requestNo}.pdf`)
    }),
  )

  /** Store Issuance Voucher (GIV) — BC report Store Issue, after the requester accepted the item. */
  router.get(
    '/requests/:id/store-issue-voucher',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const detail = await approvedStoreDocument(requestId, authUser)
      const issueNo = text(detail.payload as ODataRecord, ['StoreIssueNo', 'Store_Issue_No'])
      if (!issueNo) {
        throw portalError(
          'The goods issue voucher (GIV) is created when you accept the item on the borrowing form.',
          409,
          'STORE_GIV_NOT_READY',
        )
      }
      const { pdf, error } = await storeRequisitionBcPdf(detail.requestNo, 'GIV')
      if (!pdf) {
        throw /PortalStoreRequisitionPdf|no action|soapaction|not published|could not find/i.test(error) || !error
          ? portalError(
              'Publish Business Central 1.0.3.544 to download the Store Issuance Voucher (GIV) from the portal.',
              502,
              'STORE_DOCUMENT_NOT_PUBLISHED',
            )
          : portalError(error, 422, 'STORE_DOCUMENT_FAILED')
      }
      sendPdf(res, pdf, `Store-Issuance-Voucher-${issueNo}.pdf`)
    }),
  )

  /** Store Keeper: in-stock items at the issuing store for Add Item to Issue. */
  router.get(
    '/requests/:id/store-offer-items',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'storeRequisition') {
        throw portalError('Store items apply to Store Requisition only', 422)
      }
      if (!(await storeUserRoles(authUser)).keeper) {
        throw portalError('Only the storekeeper can add the item to issue.', 403, 'PROCESS_ACTION_FORBIDDEN')
      }
      await requestDetail(requestId, authUser)
      const result = await callStoreIssueHandoff('PortalStoreOfferItems', no, authUser.userID, {
        searchText: String(req.query.search ?? '').trim().slice(0, 50),
      })
      const parsed = parseSoapJson(result?.returnValue)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        issuingStore: String(parsed.issuingStore ?? ''),
        items: Array.isArray(parsed.items) ? parsed.items : [],
      })
    }),
  )

  /** The signed-in user's Store Manager / Store Keeper roles (portal job title or BC assignment). */
  router.get(
    '/store-requisition/my-roles',
    safe(async (req, res) => {
      const roles = await storeUserRoles(user(req))
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ storeManager: roles.manager, storeKeeper: roles.keeper })
    }),
  )

  /** Store, Unit of Measure and Project lists for the store requisition form (null = not in this BC app). */
  router.get(
    '/store-requisition/options',
    safe(async (req, res) => {
      user(req)
      const [storeOptions, unitsOfMeasure, projects, lprOfficers, features] = await Promise.all([
        storeRequisitionStoreOptions(callSoapMethod),
        listStoreUnitsOfMeasure(callSoapMethod),
        listStoreProjects(callSoapMethod),
        listLprOfficers(callSoapMethod),
        listStoreFeatures(callSoapMethod),
      ])
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        stores: storeOptions.stores,
        storesFromBc: storeOptions.fromBc,
        // The BC Unit of Measure list; the BC lookup values until BC publishes PortalUnitsOfMeasure.
        unitsOfMeasure: unitsOfMeasure ?? ABH_UNITS_OF_MEASURE_FALLBACK,
        unitsFromBc: Boolean(unitsOfMeasure),
        projects,
        lprOfficers,
        features,
      })
    }),
  )

  router.get(
    '/requests/:id/store-process',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'storeRequisition') {
        throw portalError('Store process applies to Store Requisition only', 422)
      }
      const detail = await requestDetail(requestId, authUser)
      const result = await callSoapMethod('GetStoreRequisitionProcess', { requestNo: no })
      const process = parseProcurementProcess(result.returnValue)
      const stockCheck = await buildStoreRequisitionStockCheck(
        detail.payload as ODataRecord,
        requestDetailLines(detail as Record<string, unknown>),
      )
      // While the LPR runs, show its BC step and whether the goods are received yet.
      const lprNo = String((process.links as Record<string, unknown> | undefined)?.lprNo ?? '').trim()
      const localPurchase =
        lprNo && procurementStageCode(process) === 'PROCUREMENT_REQUEST'
          ? await loadLocalPurchaseChain(lprNo)
              .then(localPurchaseProgress)
              .catch(() => null)
          : null
      res.json({ ...process, stockCheck, ...(localPurchase ? { localPurchase } : {}) })
    }),
  )

  router.post(
    '/requests/:id/store-process',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      forgetNotifications(authUser)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'storeRequisition') {
        throw portalError('Store process applies to Store Requisition only', 422)
      }
      const detail = await requestDetail(requestId, authUser)
      const requestedAction = String(req.body?.actionCode ?? '').trim().toUpperCase()
      // Fixed Asset requests follow the same BC hand-off (store offer, borrowing form, GIV) and
      // LPR path; only the old direct stock GIV shortcut is item-only.
      if (requestedAction === 'STOCK_AVAILABLE' && storeRequisitionIsAsset(detail.payload as ODataRecord)) {
        throw portalError(
          'Asset Store Requisitions use the store offer: Add Item to Issue, then Submit to Store Manager.',
          422,
          'ASSET_STORE_PROCESS_NOT_SUPPORTED',
        )
      }
      if (
        requestedAction === 'PREPARE_ISSUE' ||
        requestedAction === 'ACCEPT_ISSUE' ||
        requestedAction === 'ACCEPT_ITEM' ||
        requestedAction === 'DECLINE_ITEM' ||
        requestedAction === 'CONFIRM_RECEIPT' ||
        STORE_KEEPER_OFFER_ACTIONS.includes(requestedAction)
      ) {
        const issueStage = storeIssueStageCode(
          (detail.payload as ODataRecord).IssueStage ??
            (detail.payload as ODataRecord).Issue_Stage,
        )
        if (requestedAction === 'PREPARE_ISSUE') {
          if (!(await storeUserRoles(authUser)).keeperStep) {
            throw portalError('Only the storekeeper can submit an issue to the store manager.', 403, 'PROCESS_ACTION_FORBIDDEN')
          }
          if (issueStage) {
            throw portalError('This requisition has already been handed to the store manager.', 409, 'INVALID_PROCESS_TRANSITION')
          }
          await callStoreIssueHandoff('PreparePortalStoreIssue', no, authUser.userID)
        } else if (STORE_KEEPER_OFFER_ACTIONS.includes(requestedAction)) {
          // Store Keeper on the approved request: Add Item to Issue, remove an offer,
          // Offer Another Item or Close Request (BC checks the store roster and the stage).
          // The Store Manager may only change the item while reviewing a submitted issue.
          const roles = await storeUserRoles(authUser)
          if (!(issueStage === 'PREPARED' ? roles.keeper : roles.keeperStep)) {
            throw portalError(
              'Only the storekeeper can change the item to issue or close the request.',
              403,
              'PROCESS_ACTION_FORBIDDEN',
            )
          }
          if (requestedAction === 'ADD_STORE_OFFER') {
            const itemNo = String(req.body?.itemNo ?? '').trim().toUpperCase().slice(0, 20)
            const quantity = Number(req.body?.quantity ?? 0)
            if (!itemNo) throw portalError('Select the item to issue.', 422, 'STORE_OFFER_INVALID')
            if (!Number.isFinite(quantity) || quantity <= 0) {
              throw portalError('Enter the quantity to issue.', 422, 'STORE_OFFER_INVALID')
            }
            await callStoreIssueHandoff('AddPortalStoreOffer', no, authUser.userID, { itemNo, quantity })
          } else if (requestedAction === 'REMOVE_STORE_OFFER') {
            const lineNo = Number(req.body?.lineNo ?? 0)
            if (!Number.isInteger(lineNo) || lineNo <= 0) {
              throw portalError('Choose the store offer line to remove.', 422, 'STORE_OFFER_INVALID')
            }
            await callStoreIssueHandoff('RemovePortalStoreOffer', no, authUser.userID, { lineNo })
          } else if (requestedAction === 'OFFER_ANOTHER_ITEM') {
            await callStoreIssueHandoff('OfferAnotherPortalStoreItem', no, authUser.userID)
          } else {
            await callStoreIssueHandoff('ClosePortalStoreRequest', no, authUser.userID)
          }
        } else if (requestedAction === 'ACCEPT_ISSUE') {
          if (!(await storeUserRoles(authUser)).manager) {
            throw portalError(
              'Only the store manager can accept this item. In Business Central, add the user on Warehouse Employees for the central store (MAIN), or as Store Manager on the store card.',
              403,
              'PROCESS_ACTION_FORBIDDEN',
            )
          }
          if (issueStage !== 'PREPARED') {
            throw portalError('The storekeeper must submit the issue before the store manager can accept it.', 409, 'INVALID_PROCESS_TRANSITION')
          }
          await callStoreIssueHandoff('AcceptPortalStoreIssue', no, authUser.userID)
        } else if (requestedAction === 'ACCEPT_ITEM' || requestedAction === 'DECLINE_ITEM') {
          const payload = detail.payload as ODataRecord
          const owners = [
            detail.makerEmployeeNo,
            text(payload, ['EmployeeNo', 'Employee_No', 'UserID', 'User_ID', 'RequesterID', 'Requester_ID']),
          ]
            .map((value) => String(value ?? '').trim().toUpperCase())
            .filter(Boolean)
          const actors = [authUser.employeeNo, authUser.userID]
            .map((value) => String(value ?? '').trim().toUpperCase())
            .filter(Boolean)
          if (!owners.some((owner) => actors.includes(owner))) {
            throw portalError('Only the requester can accept or decline the offered item.', 403, 'PROCESS_ACTION_FORBIDDEN')
          }
          if (issueStage !== 'ACCEPTED') {
            throw portalError(
              'The store manager must accept the offered item before you can accept or decline it.',
              409,
              'INVALID_PROCESS_TRANSITION',
            )
          }
          await callStoreIssueHandoff(
            requestedAction === 'ACCEPT_ITEM' ? 'AcceptPortalRevisedItem' : 'DeclinePortalRevisedItem',
            no,
            authUser.userID,
          )
        } else {
          const payload = detail.payload as ODataRecord
          const owners = [
            detail.makerEmployeeNo,
            text(payload, ['EmployeeNo', 'Employee_No', 'UserID', 'User_ID', 'RequesterID', 'Requester_ID']),
          ]
            .map((value) => String(value ?? '').trim().toUpperCase())
            .filter(Boolean)
          const actors = [authUser.employeeNo, authUser.userID]
            .map((value) => String(value ?? '').trim().toUpperCase())
            .filter(Boolean)
          if (!owners.some((owner) => actors.includes(owner))) {
            throw portalError('Only the requester can confirm receipt of goods in transit.', 403, 'PROCESS_ACTION_FORBIDDEN')
          }
          const lineRows = [
            ...requestDetailLines(detail as Record<string, unknown>),
            ...(Array.isArray(payload.lines) ? (payload.lines as Array<Record<string, unknown>>) : []),
          ]
          const issuedByManager = lineRows.some((line) => Number(line.quantityIssued ?? line.QuantityIssued ?? 0) > 0)
          if (issueStage === 'RECEIVED') {
            throw portalError('Receipt is already confirmed for this store requisition.', 409, 'INVALID_PROCESS_TRANSITION')
          }
          if (issueStage === 'PREPARED' || issueStage === 'ACCEPTED') {
            throw portalError(
              'Open the Item Borrowing Form and accept the item first. That creates the goods issue voucher (GIV); confirm receipt once you have the item.',
              409,
              'INVALID_PROCESS_TRANSITION',
            )
          }
          // GIVs posted before the hand-off flow have no issue stage; keep their portal-only receipt.
          const legacyIssue =
            !issueStage && (issuedByManager || String(detail.status ?? '').trim().toLowerCase() === 'posted')
          if (issueStage !== 'TRANSIT' && !legacyIssue) {
            throw portalError(
              'Confirm receipt after the store issues the item (GIV) and the request is In Transit.',
              409,
              'INVALID_PROCESS_TRANSITION',
            )
          }
          try {
            await callStoreIssueHandoff('ConfirmPortalStoreReceipt', no, authUser.userID)
          } catch (error) {
            const code = (error as { code?: string }).code
            const message = error instanceof Error ? error.message : ''
            const portalCanContinue =
              code === 'STORE_HANDOFF_NOT_PUBLISHED' ||
              (legacyIssue && /in transit|issue stage|not been issued|not issued|must accept/i.test(message))
            if (!portalCanContinue) throw error
          }
        }
        const refreshed = await requestDetail(requestId, authUser)
        // Stage after the action; offer add/remove keep Business Central's own value.
        const issueStageAfter: Record<string, string> = {
          PREPARE_ISSUE: 'Prepared by Store',
          OFFER_ANOTHER_ITEM: 'Prepared by Store',
          ACCEPT_ISSUE: 'Accepted by Manager',
          ACCEPT_ITEM: 'In Transit',
          DECLINE_ITEM: '',
          CONFIRM_RECEIPT: 'Received',
        }
        const requestWithStage =
          requestedAction in issueStageAfter
            ? {
                ...refreshed,
                payload: {
                  ...(refreshed.payload ?? {}),
                  IssueStage: issueStageAfter[requestedAction],
                },
              }
            : refreshed
        const stockCheck = await buildStoreRequisitionStockCheck(
          requestWithStage.payload as ODataRecord,
          requestDetailLines(requestWithStage as Record<string, unknown>),
        )
        res.json({
          process: { stageCode: requestedAction, stockCheck },
          request: requestWithStage,
        })
        return
      }
      if (
        ['REQUEST_FOR_LPR', 'START_LPR', 'SEND_BACK_LPR_REQUEST', 'ISSUE_AFTER_LPR'].includes(requestedAction)
      ) {
        // Local Purchase store actions need the BC app with the LPR portal methods.
        await requireLocalPurchaseAccess(authUser)
      }
      const storeRoles = await storeUserRoles(authUser)
      if (requestedAction === 'START_LPR' && !storeRoles.manager) {
        throw portalError('Only the store manager can start the Local Purchase Requisition.', 403, 'PROCESS_ACTION_FORBIDDEN')
      }
      if (requestedAction === 'SEND_BACK_LPR_REQUEST' && !storeRoles.manager) {
        throw portalError('Only the store manager can send a Request for LPR back to the storekeeper.', 403, 'PROCESS_ACTION_FORBIDDEN')
      }
      if (requestedAction === 'REQUEST_FOR_LPR' && !storeRoles.keeperStep) {
        throw portalError('Only the storekeeper can send Request for LPR to the store manager.', 403, 'PROCESS_ACTION_FORBIDDEN')
      }
      if (requestedAction === 'ISSUE_AFTER_LPR' && !storeRoles.keeperStep) {
        throw portalError('Only the storekeeper can issue after the LPR is received.', 403, 'PROCESS_ACTION_FORBIDDEN')
      }
      const currentResult = await callSoapMethod('GetStoreRequisitionProcess', { requestNo: no })
      const currentProcess = parseProcurementProcess(currentResult.returnValue)
      if (requestedAction === 'ISSUE_AFTER_LPR' && procurementStageCode(currentProcess) === 'PROCUREMENT_REQUEST') {
        const lprNo = String((currentProcess.links as Record<string, unknown> | undefined)?.lprNo ?? '').trim()
        const progress = lprNo
          ? await loadLocalPurchaseChain(lprNo)
              .then(localPurchaseProgress)
              .catch(() => null)
          : null
        if (progress && !progress.received) {
          throw portalError(
            `The goods for ${progress.lprNo || lprNo} are not received yet${progress.processStep ? ` (now: ${progress.processStep})` : ''}. Issue after the GRN is posted into the store.`,
            409,
            'LPR_NOT_RECEIVED',
          )
        }
      }
      const actionComment = String(req.body?.actionComment ?? '').trim()
      // A Store Keeper / Manager assigned in BC acts as Operations/Store for these steps.
      const storeActor = storeRoles.keeper
        ? { ...authUser, roles: [...(authUser.roles ?? []), 'operations'] }
        : authUser
      const actionCode = assertStoreProcessActionAllowed(
        storeActor,
        procurementStageCode(currentProcess),
        String(req.body?.actionCode ?? ''),
        actionComment,
      )
      const stockCheck = await buildStoreRequisitionStockCheck(
        detail.payload as ODataRecord,
        requestDetailLines(detail as Record<string, unknown>),
      )
      // 382 behaviour for every existing action (incl. STOCK_UNAVAILABLE); only the
      // Local Purchase codes, which need the newer BC app, bypass the prep gate.
      const skipStockGate = ['ISSUE_AFTER_LPR', 'REQUEST_FOR_LPR', 'START_LPR', 'SEND_BACK_LPR_REQUEST'].includes(actionCode)
      if (!skipStockGate && stockCheck.needsBcPrep) {
        throw portalError(formatStoreStockFailure(stockCheck), 422, 'STORE_BC_PREP_REQUIRED')
      }
      if (actionCode === 'STOCK_AVAILABLE' && !stockCheck.allAvailable) {
        throw portalError(formatStoreStockFailure(stockCheck), 422, 'STORE_STOCK_UNAVAILABLE')
      }
      const linkedDocumentNo = String(req.body?.linkedDocumentNo ?? '')
      const updateParams = {
        requestNo: no,
        actionCode,
        linkedDocumentNo,
        actionComment,
        actorUserID: authUser.userID,
        actorJobTitle: String(authUser.jobTitle ?? ''),
      }
      let result: Awaited<ReturnType<typeof callSoapMethod>>
      if (actionCode === 'START_LPR') {
        // Start Local Purchase (LPR) like the BC card: source, project, then the officer.
        const options = startLprOptionsFromBody(req.body ?? {}, linkedDocumentNo)
        if (options.error) throw portalError(options.error, 422, 'INVALID_START_LPR')
        if (await listLprOfficers(callSoapMethod)) {
          result = await callSoapMethod('StartPortalStoreLpr', {
            requestNo: no,
            projectNo: linkedDocumentNo,
            actionComment,
            actorUserID: authUser.userID,
            actorJobTitle: String(authUser.jobTitle ?? ''),
            procurementSource: options.procurementSource,
            officerType: options.officerType,
          })
        } else if (options.custom) {
          throw portalError(
            'Publish Business Central 1.0.3.544 to choose Foreign or the other procurement officer from the portal.',
            502,
            'START_LPR_OPTIONS_NOT_PUBLISHED',
          )
        } else {
          result = await callSoapMethod('UpdateStoreRequisitionProcess', updateParams)
        }
      } else {
        result = await callSoapMethod('UpdateStoreRequisitionProcess', updateParams).catch((error: unknown) => {
          if (
            actionCode === 'SEND_BACK_LPR_REQUEST' &&
            error instanceof Error &&
            /Unsupported store requisition action/i.test(error.message)
          ) {
            throw portalError(
              'Sending a Request for LPR back needs Business Central 1.0.3.587 or later. Until it is published, tell the store keeper directly.',
              409,
              'BC_UPDATE_REQUIRED',
            )
          }
          throw error
        })
      }
      const process = parseProcurementProcess(result.returnValue)
      res.json({
        process: { ...process, stockCheck },
        request: await requestDetail(requestId, authUser),
      })
    }),
  )

  /**
   * Local Purchase executable actions (FAD approve LPR, Convert to RFQ, vendor quotes,
   * winner/technical/FAD final, Create PO, PO approvals, receive, invoice, CEO pay, close).
   * Requires BC StaffPortal PortalLocalPurchaseAction after AL deploy.
   */
  /** Local Purchase must be live in BC (PortalLocalPurchase* methods); otherwise 382 behaviour applies. */
  async function requireLocalPurchaseAccess(authUser: AuthUser) {
    const access = await localPurchaseAccessFor(authUser)
    if (!access.enabled) {
      throw portalError(
        'Local Purchase is not enabled in Business Central yet. Publish the BC app with the Local Purchase portal methods first.',
        409,
        'LPR_NOT_ENABLED',
      )
    }
    return access
  }

  function assertLprAction(
    roles: LocalPurchaseRole[],
    actionCode: string,
    actionComment = '',
    hasPayload = false,
  ) {
    try {
      return assertLocalPurchaseActionAllowed(roles, actionCode, actionComment, hasPayload)
    } catch (error) {
      const err = error as { status?: number; code?: string; message?: string }
      throw portalError(err.message || String(error), err.status ?? 400, err.code)
    }
  }

  router.get(
    '/local-purchase/access',
    safe(async (req, res) => {
      const access = await localPurchaseAccessFor(user(req))
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ enabled: access.enabled, roles: access.roles })
    }),
  )

  /** BC projects (Job) for Start LPR: project first, then BC assigns the Project Procurement Officer. */
  router.get(
    '/local-purchase/projects',
    safe(async (req, res) => {
      const { roles } = await requireLocalPurchaseAccess(user(req))
      if (!roles.length) {
        throw portalError('Only Store / Local Purchase users can list projects.', 403, 'LPR_ACTION_FORBIDDEN')
      }
      const result = await callSoapMethod('PortalLprProjects', {})
      const projects = parseSoapJson(result.returnValue).projects
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ projects: Array.isArray(projects) ? projects : [] })
    }),
  )

  /** BC bank accounts for Pay Vendor & Close LPR (Finance Checker picks the bank each time). */
  router.get(
    '/local-purchase/bank-accounts',
    safe(async (req, res) => {
      const { roles } = await requireLocalPurchaseAccess(user(req))
      if (!roles.includes('financeChecker')) {
        throw portalError('Only the Finance Checker can list bank accounts for LPR payment.', 403, 'LPR_ACTION_FORBIDDEN')
      }
      const result = await callSoapMethod('PortalLprBankAccounts', {})
      const bankAccounts = parseSoapJson(result.returnValue).bankAccounts
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ bankAccounts: Array.isArray(bankAccounts) ? bankAccounts : [] })
    }),
  )

  /**
   * BC vendors for the vendor-quote Vendor No. lookup. Read through the procurement codeunit
   * (Business Central 1.0.3.570+, no web service to publish); older BC falls back to QyVendorsList.
   */
  router.get(
    '/local-purchase/vendors',
    safe(async (req, res) => {
      const { roles } = await requireLocalPurchaseAccess(user(req))
      if (!roles.some((role) => role === 'procurement' || role === 'projectProcurement')) {
        throw portalError('Only Procurement can list vendors for vendor quotes.', 403, 'LPR_ACTION_FORBIDDEN')
      }
      let vendors: Array<{ no: string; name: string }> = []
      try {
        const result = await callSoapMethod('PortalLprVendors', {})
        vendors = normalizeLprVendors(parseSoapJson(result.returnValue).vendors)
      } catch {
        // Business Central before 1.0.3.570: try the OData vendor list below.
      }
      if (vendors.length === 0) {
        vendors = normalizeLprVendors(await fetchOData('QyVendorsList', {}).catch(() => []))
      }
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ vendors })
    }),
  )

  /**
   * The store keeper's lists for item setup before Post Receive (SET_RECEIVE_ITEM): item categories,
   * sub-categories, VAT product and FA posting groups (BC 1.0.3.593). `available` is false on older
   * BC, where the item is set in Business Central (Prepare Local Receive).
   */
  router.get(
    '/local-purchase/receive-item-options',
    safe(async (req, res) => {
      const { roles } = await requireLocalPurchaseAccess(user(req))
      if (!roles.includes('storeManager') && !roles.includes('operations')) {
        throw portalError('Only the Store Manager sets up the items before receiving.', 403, 'LPR_ACTION_FORBIDDEN')
      }
      res.setHeader('Cache-Control', 'private, no-store')
      try {
        const options = parseSoapJson((await callSoapMethod('PortalReceiveItemOptions', {})).returnValue)
        res.json({ available: true, ...options })
      } catch {
        res.json({ available: false, itemCategories: [], itemSubCategories: [], vatProdPostingGroups: [], faPostingGroups: [] })
      }
    }),
  )

  /**
   * The stores the Store Manager can receive a Local PO into (BC 1.0.3.613 PortalLprReceivingStores):
   * the name to show and the locationCode for ASSIGN_STORE. `available` is false on older BC.
   */
  router.get(
    '/local-purchase/receiving-stores',
    safe(async (req, res) => {
      const { roles } = await requireLocalPurchaseAccess(user(req))
      if (!roles.includes('storeManager')) {
        throw portalError('Only the Store Manager assigns the receiving store.', 403, 'LPR_ACTION_FORBIDDEN')
      }
      res.setHeader('Cache-Control', 'private, no-store')
      try {
        const parsed = parseSoapJson((await callSoapMethod('PortalLprReceivingStores', {})).returnValue)
        const stores = (Array.isArray(parsed.stores) ? (parsed.stores as Array<Record<string, unknown>>) : [])
          .map((row) => ({
            storeCode: String(row.storeCode ?? '').trim(),
            name: String(row.name ?? '').trim(),
            locationCode: String(row.locationCode ?? '').trim(),
            centralStore: row.centralStore === true || String(row.centralStore).toLowerCase() === 'true',
            allowReceive: row.allowReceive !== false && String(row.allowReceive).toLowerCase() !== 'false',
            mainStore: String(row.mainStore ?? '').trim(),
          }))
          .filter((row) => row.locationCode)
        res.json({ available: true, stores })
      } catch (error) {
        res.json({
          available: false,
          stores: [],
          message: error instanceof Error ? error.message : 'Business Central did not return the stores.',
        })
      }
    }),
  )

  /**
   * Payment terms, payment methods and shipment methods for the Purchase Order card
   * (UPDATE_PO_HEADER, BC 1.0.3.594 / SOAP 1.0.3.595). `available` is false on older BC.
   */
  router.get(
    '/local-purchase/payment-options',
    safe(async (req, res) => {
      await requireLocalPurchaseAccess(user(req))
      res.setHeader('Cache-Control', 'private, no-store')
      try {
        const options = parseSoapJson((await callSoapMethod('PortalLprPaymentOptions', {})).returnValue)
        const list = (value: unknown) =>
          (Array.isArray(value) ? (value as Array<Record<string, unknown>>) : [])
            .map((row) => ({ code: String(row?.code ?? '').trim(), description: String(row?.description ?? '').trim() }))
            .filter((row) => row.code)
        res.json({
          available: true,
          paymentTerms: list(options.paymentTerms),
          paymentMethods: list(options.paymentMethods),
          shipmentMethods: list(options.shipmentMethods),
        })
      } catch {
        res.json({ available: false, paymentTerms: [], paymentMethods: [], shipmentMethods: [] })
      }
    }),
  )

  /** The BC 1.0.3.594 vendor quote keys, only those sent (older BC ignores keys it does not know). */
  function vendorQuoteExtras(body: Record<string, unknown> | undefined) {
    const extras: Record<string, unknown> = {}
    if (typeof body?.vendorQuoteNo === 'string') extras.vendorQuoteNo = body.vendorQuoteNo.trim().slice(0, 50)
    if (body?.vatPercent !== undefined && body?.vatPercent !== '') {
      const vatPercent = Number(body.vatPercent)
      if (!Number.isFinite(vatPercent) || vatPercent < 0 || vatPercent > 100) {
        throw portalError('VAT % must be between 0 and 100.', 422, 'LPR_QUOTE_VAT_INVALID')
      }
      extras.vatPercent = vatPercent
    }
    if (Array.isArray(body?.lines)) {
      extras.lines = (body.lines as Array<Record<string, unknown>>).map((line) => {
        const rfqLineNo = Number(line?.rfqLineNo)
        const unitPrice = Number(line?.unitPrice ?? 0)
        if (!Number.isInteger(rfqLineNo) || rfqLineNo <= 0) {
          throw portalError('Each item price needs its RFQ line.', 422, 'LPR_QUOTE_LINE_INVALID')
        }
        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
          throw portalError('Item prices must be zero or more.', 422, 'LPR_QUOTE_PRICE_INVALID')
        }
        return {
          rfqLineNo,
          unitPrice,
          ...(typeof line?.remarks === 'string' ? { remarks: line.remarks.trim().slice(0, 250) } : {}),
        }
      })
    }
    return extras
  }

  /** RFQ No. for vendor-quote calls: the chain's Local RFQ (or the requested one, if it belongs to the chain). */
  async function requireChainRfqNo(requestNo: string, requested: unknown) {
    const chain = await loadLocalPurchaseChain(requestNo)
    const chainRfqNo = String(chain.rfq?.no ?? chain.lpr?.createdRfqNo ?? '').trim()
    const rfqNo = String(requested ?? '').trim() || chainRfqNo || requestNo
    if (rfqNo.toUpperCase() !== requestNo.toUpperCase() && rfqNo.toUpperCase() !== chainRfqNo.toUpperCase()) {
      throw portalError(
        `${rfqNo} is not the Local RFQ for ${requestNo}.`,
        422,
        'LPR_DOCUMENT_NOT_IN_CHAIN',
      )
    }
    return rfqNo
  }

  /**
   * Store LPRs where the signed-in user has a step to do now (My Approvals → Local Purchase).
   * LPR steps are approved on the LPR card, not through BC approval entries, so they never reach
   * Requests to Approve; this list is how FAD, the Operations Manager, officers and the Store
   * Keeper find them. Built from the same list and BC chain as the LPR page.
   */
  router.get(
    '/local-purchase/waiting',
    safe(async (req, res) => {
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ items: await localPurchaseWaitingItems(user(req)) })
    }),
  )

  /**
   * The store requisition behind a store LPR, for its requester's attachments (specifications,
   * drawings…): open to everyone working the LPR (Procurement Officer, Operations Manager, FAD…).
   */
  async function lprStoreRequisitionNo(requestId: string, authUser: AuthUser) {
    const { module, no } = parseRequestId(requestId)
    if (module !== 'purchaseRequisition') {
      throw portalError('Store requisition attachments apply to a Local Purchase Requisition (LPR).', 422)
    }
    const { roles } = await requireLocalPurchaseAccess(authUser)
    if (!roles.length) {
      throw portalError('Only Local Purchase users can open the store requisition attachments.', 403, 'LPR_ACTION_FORBIDDEN')
    }
    await requestDetail(requestId, authUser)
    const chain = await loadLocalPurchaseChain(no)
    return String(chain.storeRequisitionNo ?? '').trim()
  }

  const STORE_REQUISITION_TABLE_ID = findModuleSpec('store-requisition')?.headerTableId ?? 50575
  const VENDOR_QUOTE_TABLE_ID = 53492
  const PURCHASE_HEADER_TABLE_ID = 38

  async function sendBcDocumentAttachment(
    res: Response,
    tableID: number,
    docNo: string,
    attachmentID: string,
    rawFileName: string,
    rawFileType?: string,
  ) {
    const result = await callSoapMethod('GetDocumentAttachment', {
      docNo,
      attachmentID,
      tableID,
    })
    if (!result.returnValue) throw portalError('Attachment was not found', 404)
    const fileName = (rawFileName || 'attachment').replace(/[^\x20-\x7E]|"/g, '_')
    res.setHeader('Content-Type', inferAttachmentMimeType(fileName, rawFileType))
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
    res.send(Buffer.from(result.returnValue, 'base64'))
  }

  async function loadVendorQuoteAttachmentsByLine(rfqNo: string) {
    const rows = rfqNo ? await fetchDocumentAttachments(rfqNo, VENDOR_QUOTE_TABLE_ID).catch(() => [] as ODataRecord[]) : []
    const mapped = mapAttachments(rows)
    const byLine = new Map<number, Array<ReturnType<typeof mapAttachments>[number] & { category: 'financial' | 'technical' }>>()
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index]!
      const lineNo = Number(row.LineNo ?? row.Line_No ?? 0)
      const file = mapped[index]
      if (!file || lineNo <= 0) continue
      const [enriched] = await enrichAttachmentsWithUploaders([file], {
        tableId: VENDOR_QUOTE_TABLE_ID,
        docNo: rfqNo,
        lineNo,
      })
      const item = {
        ...(enriched ?? file),
        category: classifyVendorQuoteAttachment(file.description),
      }
      const existing = byLine.get(lineNo) ?? []
      existing.push(item)
      byLine.set(lineNo, existing)
    }
    return byLine
  }

  async function loadEnrichedVendorQuotes(rfqNo: string, roles: LocalPurchaseRole[]) {
    if (!rfqNo) return { rfqNo: '', quotes: [], attachmentHistory: [] }
    const [soapRes, byLine] = await Promise.all([
      callSoapMethod('PortalListVendorQuotes', { rfqNo }),
      loadVendorQuoteAttachmentsByLine(rfqNo),
    ])
    const parsed = parseSoapJson(soapRes.returnValue)
    const rawQuotes = Array.isArray(parsed.quotes) ? parsed.quotes : []
    const enriched = rawQuotes.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry
      const q = entry as Record<string, unknown>
      const lineNo = Number(q.lineNo ?? 0)
      const attachmentFiles = byLine.get(lineNo) ?? []
      return {
        ...q,
        attachmentFiles,
        attachments: Math.max(Number(q.attachments ?? 0), attachmentFiles.length),
      }
    })
    return {
      ...redactVendorQuotesForRole({ ...parsed, quotes: enriched }, roles),
      attachmentHistory: listAttachmentAudit(VENDOR_QUOTE_TABLE_ID, rfqNo),
    }
  }

  async function lprRfqContext(requestId: string, authUser: AuthUser, rawRfqNo?: unknown) {
    const { module, no } = parseRequestId(requestId)
    if (module !== 'purchaseRequisition') {
      throw portalError('Local RFQ attachments apply to a Purchase Requisition / Local RFQ only.', 422)
    }
    const { roles } = await requireLocalPurchaseAccess(authUser)
    if (!roles.length) {
      throw portalError('Only Local Purchase users can open Local RFQ documents.', 403, 'LPR_ACTION_FORBIDDEN')
    }
    await requestDetail(requestId, authUser)
    const chain = await loadLocalPurchaseChain(no)
    const rfqNo = String(rawRfqNo ?? chain.rfq?.no ?? chain.lpr?.createdRfqNo ?? '').trim()
    if (!rfqNo) throw portalError(`${no} has no Local RFQ yet.`, 404, 'LPR_RFQ_NOT_FOUND')
    if (String(chain.rfq?.no ?? chain.lpr?.createdRfqNo ?? '').trim().toUpperCase() !== rfqNo.toUpperCase()) {
      const chainNos = localPurchaseChainDocumentNos(chain)
      if (!chainNos.includes(rfqNo.toUpperCase())) {
        throw portalError(`${rfqNo} is not part of the Local Purchase chain for ${no}.`, 422, 'LPR_DOCUMENT_NOT_IN_CHAIN')
      }
    }
    return { roles, chain, rfqNo }
  }

  router.get(
    '/requests/:id/local-purchase/store-attachments',
    safe(async (req, res) => {
      const storeRequisitionNo = await lprStoreRequisitionNo(String(req.params.id), user(req))
      const attachments = storeRequisitionNo
        ? await enrichAttachmentsWithUploaders(
            mapAttachments(await fetchDocumentAttachments(storeRequisitionNo, STORE_REQUISITION_TABLE_ID)),
            { tableId: STORE_REQUISITION_TABLE_ID, docNo: storeRequisitionNo },
          )
        : []
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        storeRequisitionNo,
        attachments,
      })
    }),
  )

  router.get(
    '/requests/:id/local-purchase/store-attachments/:attachmentId/download',
    safe(async (req, res) => {
      const storeRequisitionNo = await lprStoreRequisitionNo(String(req.params.id), user(req))
      if (!storeRequisitionNo) throw portalError('This LPR has no store requisition.', 404)
      await sendBcDocumentAttachment(
        res,
        STORE_REQUISITION_TABLE_ID,
        storeRequisitionNo,
        String(req.params.attachmentId),
        String(req.query.fileName ?? 'attachment'),
        String(req.query.fileType ?? ''),
      )
    }),
  )

  function assertRfqAttachmentEditable(roles: LocalPurchaseRole[], chain: LocalPurchaseChain) {
    const rfqStage = String(chain.rfq?.flowStage ?? '').trim().toUpperCase()
    const lockedStages = new Set(['READY FOR PO', 'PO CREATED', 'LPR CLOSED'])
    if (lockedStages.has(rfqStage)) {
      throw portalError('RFQ attachments are locked after supplier selection has been approved.', 422, 'ATTACHMENT_LOCKED')
    }
    const canTechUpload = roles.includes('technical') && rfqStage === 'PENDING TECHNICAL'
    const canProcOrOpsUpload = roles.some(
      (role) => role === 'procurement' || role === 'projectProcurement' || role === 'operationsManager',
    )
    if (!canTechUpload && !canProcOrOpsUpload) {
      throw portalError(
        'Only the Technical evaluator (during Technical review) or Procurement / Operations Manager can modify RFQ documents.',
        403,
        'LPR_ACTION_FORBIDDEN',
      )
    }
  }

  /** RFQ & Technical evaluation attachments on the Local RFQ header (Table ID 38). */
  router.get(
    '/requests/:id/local-purchase/rfq-attachments',
    safe(async (req, res) => {
      const { roles, rfqNo } = await lprRfqContext(String(req.params.id), user(req), req.query.rfqNo)
      const hideFinancial = isTechnicalOnlyViewer(roles)
      const files = (
        await enrichAttachmentsWithUploaders(
          mapAttachments(await fetchDocumentAttachments(rfqNo, PURCHASE_HEADER_TABLE_ID)),
          { tableId: PURCHASE_HEADER_TABLE_ID, docNo: rfqNo },
        )
      )
        .map((file) => ({ ...file, category: classifyVendorQuoteAttachment(file.description) }))
        .filter((file) => !hideFinancial || !/\bfinancial\b/i.test(file.description))
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        rfqNo,
        attachments: files,
        attachmentHistory: listAttachmentAudit(PURCHASE_HEADER_TABLE_ID, rfqNo),
      })
    }),
  )

  router.post(
    '/requests/:id/local-purchase/rfq-attachments',
    safe(async (req, res) => {
      const authUser = user(req)
      const { roles, chain, rfqNo } = await lprRfqContext(String(req.params.id), authUser, req.body?.rfqNo)
      assertRfqAttachmentEditable(roles, chain)
      const rawFileName = String(req.body?.fileName ?? '').trim() || 'technical-evaluation'
      const rawDescription = String(req.body?.description ?? '').trim()
      const description = rawDescription
        ? rawDescription
        : roles.includes('technical')
          ? `Technical Evaluation — ${rawFileName}`
          : `Supporting Technical Document — ${rawFileName}`
      const validated = validatePortalAttachment({ ...(req.body ?? {}), description })
      await uploadPortalAttachment(PURCHASE_HEADER_TABLE_ID, rfqNo, {
        ...(req.body ?? {}),
        description,
      })
      const actorName = await resolvePortalActorFullName(authUser)
      const rawRows = await fetchDocumentAttachments(rfqNo, PURCHASE_HEADER_TABLE_ID).catch(() => [] as ODataRecord[])
      const mappedRaw = mapAttachments(rawRows)
      const matchedUploaded = mappedRaw.find(
        (file) => file.fileName.toLowerCase() === validated.fileName.toLowerCase(),
      )
      recordAttachmentAudit({
        tableId: PURCHASE_HEADER_TABLE_ID,
        docNo: rfqNo,
        attachmentId: matchedUploaded?.id,
        action: 'Uploaded',
        fileName: validated.fileName,
        description: validated.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      const hideFinancial = isTechnicalOnlyViewer(roles)
      const files = (
        await enrichAttachmentsWithUploaders(mappedRaw, {
          tableId: PURCHASE_HEADER_TABLE_ID,
          docNo: rfqNo,
          fallbackUploaderName: actorName,
        })
      )
        .map((file) => ({ ...file, category: classifyVendorQuoteAttachment(file.description) }))
        .filter((file) => !hideFinancial || !/\bfinancial\b/i.test(file.description))
      res.status(201).json({
        rfqNo,
        attachments: files,
        attachmentHistory: listAttachmentAudit(PURCHASE_HEADER_TABLE_ID, rfqNo),
      })
    }),
  )

  router.delete(
    '/requests/:id/local-purchase/rfq-attachments/:attachmentId',
    safe(async (req, res) => {
      const authUser = user(req)
      const { roles, chain, rfqNo } = await lprRfqContext(
        String(req.params.id),
        authUser,
        req.query.rfqNo ?? req.body?.rfqNo,
      )
      assertRfqAttachmentEditable(roles, chain)
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const existingRows = await fetchDocumentAttachments(rfqNo, PURCHASE_HEADER_TABLE_ID).catch(() => [] as ODataRecord[])
      const existing = mapAttachments(existingRows).find((file) => file.id === attachmentId)
      if (!existing) throw portalError('RFQ attachment was not found.', 404, 'ATTACHMENT_NOT_FOUND')
      if (isTechnicalOnlyViewer(roles) && /\bfinancial\b/i.test(existing.description)) {
        throw portalError('Technical team cannot modify financial quotation documents.', 403, 'LPR_ATTACHMENT_FORBIDDEN')
      }
      const delRes = await callSoapMethod('DeleteDocumentAttachment', {
        docNo: rfqNo,
        docID: attachmentId,
      })
      if (!delRes.returnValue || String(delRes.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the RFQ attachment', 502)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      recordAttachmentAudit({
        tableId: PURCHASE_HEADER_TABLE_ID,
        docNo: rfqNo,
        attachmentId,
        action: 'Deleted',
        fileName: existing.fileName,
        description: existing.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      const hideFinancial = isTechnicalOnlyViewer(roles)
      const files = (
        await enrichAttachmentsWithUploaders(
          mapAttachments(await fetchDocumentAttachments(rfqNo, PURCHASE_HEADER_TABLE_ID).catch(() => [] as ODataRecord[])),
          { tableId: PURCHASE_HEADER_TABLE_ID, docNo: rfqNo },
        )
      )
        .map((file) => ({ ...file, category: classifyVendorQuoteAttachment(file.description) }))
        .filter((file) => !hideFinancial || !/\bfinancial\b/i.test(file.description))
      res.json({
        rfqNo,
        attachments: files,
        attachmentHistory: listAttachmentAudit(PURCHASE_HEADER_TABLE_ID, rfqNo),
      })
    }),
  )

  router.post(
    '/requests/:id/local-purchase/rfq-attachments/:attachmentId/replace',
    safe(async (req, res) => {
      const authUser = user(req)
      const { roles, chain, rfqNo } = await lprRfqContext(
        String(req.params.id),
        authUser,
        req.body?.rfqNo ?? req.query.rfqNo,
      )
      assertRfqAttachmentEditable(roles, chain)
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const existingRows = await fetchDocumentAttachments(rfqNo, PURCHASE_HEADER_TABLE_ID).catch(() => [] as ODataRecord[])
      const existing = mapAttachments(existingRows).find((file) => file.id === attachmentId)
      if (!existing) throw portalError('RFQ attachment to replace was not found.', 404, 'ATTACHMENT_NOT_FOUND')
      if (isTechnicalOnlyViewer(roles) && /\bfinancial\b/i.test(existing.description)) {
        throw portalError('Technical team cannot replace financial quotation documents.', 403, 'LPR_ATTACHMENT_FORBIDDEN')
      }
      const rawFileName = String(req.body?.fileName ?? '').trim() || existing.fileName
      const rawDescription = String(req.body?.description ?? '').trim()
      const description = rawDescription || existing.description || `Supporting Technical Document — ${rawFileName}`
      const validated = validatePortalAttachment({ ...(req.body ?? {}), description })
      const delRes = await callSoapMethod('DeleteDocumentAttachment', {
        docNo: rfqNo,
        docID: attachmentId,
      })
      if (!delRes.returnValue || String(delRes.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not remove the previous RFQ attachment', 502)
      }
      await uploadPortalAttachment(PURCHASE_HEADER_TABLE_ID, rfqNo, {
        ...(req.body ?? {}),
        description: validated.description,
      })
      const actorName = await resolvePortalActorFullName(authUser)
      const afterRows = await fetchDocumentAttachments(rfqNo, PURCHASE_HEADER_TABLE_ID).catch(() => [] as ODataRecord[])
      const afterMapped = mapAttachments(afterRows)
      const matchedUploaded = afterMapped.find(
        (file) => file.fileName.toLowerCase() === validated.fileName.toLowerCase(),
      )
      recordAttachmentAudit({
        tableId: PURCHASE_HEADER_TABLE_ID,
        docNo: rfqNo,
        attachmentId: matchedUploaded?.id,
        action: 'Replaced',
        fileName: validated.fileName,
        replacedFileName: existing.fileName,
        description: validated.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      const hideFinancial = isTechnicalOnlyViewer(roles)
      const files = (
        await enrichAttachmentsWithUploaders(afterMapped, {
          tableId: PURCHASE_HEADER_TABLE_ID,
          docNo: rfqNo,
          fallbackUploaderName: actorName,
        })
      )
        .map((file) => ({ ...file, category: classifyVendorQuoteAttachment(file.description) }))
        .filter((file) => !hideFinancial || !/\bfinancial\b/i.test(file.description))
      res.json({
        rfqNo,
        attachments: files,
        attachmentHistory: listAttachmentAudit(PURCHASE_HEADER_TABLE_ID, rfqNo),
      })
    }),
  )

  router.get(
    '/requests/:id/local-purchase/rfq-attachments/:attachmentId/download',
    safe(async (req, res) => {
      const { roles, rfqNo } = await lprRfqContext(String(req.params.id), user(req), req.query.rfqNo)
      const rows = await fetchDocumentAttachments(rfqNo, PURCHASE_HEADER_TABLE_ID).catch(() => [] as ODataRecord[])
      const files = mapAttachments(rows)
      const match = files.find((file) => file.id === String(req.params.attachmentId))
      if (!match) throw portalError('Attachment was not found on this RFQ.', 404)
      if (isTechnicalOnlyViewer(roles) && /\bfinancial\b/i.test(match.description)) {
        throw portalError('Technical team cannot access financial quotation documents.', 403, 'LPR_ATTACHMENT_FORBIDDEN')
      }
      await sendBcDocumentAttachment(
        res,
        PURCHASE_HEADER_TABLE_ID,
        rfqNo,
        match.id,
        String(req.query.fileName ?? match.fileName),
        String(req.query.fileType ?? match.fileType),
      )
    }),
  )

  /** Download or preview a vendor quote attachment (Table ID 53492); financial quotes are blocked for Technical-only users. */
  router.get(
    '/requests/:id/local-purchase/vendor-quotes/:lineNo/attachments/:attachmentId/download',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Vendor quote attachments apply to Purchase Requisition / Local RFQ only.', 422)
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      if (!roles.length) {
        throw portalError('Only Local Purchase users can open vendor quote attachments.', 403, 'LPR_ACTION_FORBIDDEN')
      }
      await requestDetail(requestId, authUser)
      const lineNo = Number(req.params.lineNo)
      if (!Number.isInteger(lineNo) || lineNo <= 0) {
        throw portalError('Vendor quote line number is required.', 422, 'LPR_QUOTE_LINE_REQUIRED')
      }
      const rfqNo = await requireChainRfqNo(no, req.query.rfqNo ?? req.query.documentNo)
      const byLine = await loadVendorQuoteAttachmentsByLine(rfqNo)
      const match = (byLine.get(lineNo) ?? []).find((file) => file.id === String(req.params.attachmentId))
      if (!match) {
        throw portalError('Vendor quote attachment was not found.', 404, 'ATTACHMENT_NOT_FOUND')
      }
      if (isTechnicalOnlyViewer(roles) && match.category === 'financial') {
        throw portalError(
          'Technical evaluators can open supporting technical documents only; financial quotations are hidden.',
          403,
          'LPR_ATTACHMENT_FORBIDDEN',
        )
      }
      await sendBcDocumentAttachment(
        res,
        VENDOR_QUOTE_TABLE_ID,
        rfqNo,
        match.id,
        String(req.query.fileName ?? match.fileName),
        String(req.query.fileType ?? match.fileType),
      )
    }),
  )

  /**
   * Local Purchase chain for one LPR / Local RFQ / Local PO: Store Req ↔ LPR ↔ RFQ ↔ Vendor Quotes ↔
   * PO ↔ GRN ↔ Invoice, plus the next BC step(s) and whether the signed-in role owns them.
   */
  router.get(
    '/requests/:id/local-purchase',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Local Purchase chain applies to Purchase Requisition (LPR/RFQ/PO) only.', 422)
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      const chain = await loadLocalPurchaseChain(String(req.query.documentNo ?? no).trim() || no)
      const rfqNo = String(chain.rfq?.no ?? '').trim()
      const quotes = await loadEnrichedVendorQuotes(rfqNo, roles)
      const hidePricing = isTechnicalOnlyViewer(roles)
      const editing = localPurchaseEditing(chain, roles)
      res.json({
        chain: redactLocalPurchaseChainForRole(chain, roles),
        quotes,
        roles,
        hidePricing,
        nextActions: localPurchaseNextActions(chain, roles),
        // The assigned Procurement Officer edits the cards as in BC (BC checks the officer again).
        cardEditable: editing.lpr,
        editing,
      })
    }),
  )

  /**
   * Local Purchase documents printed by Business Central (BC 1.0.3.594 reports, SOAP 1.0.3.595):
   * VENDOR_RFQ (the RFQ for the vendors) and RFQ_ANALYSIS (RFQ Response Analysis) of the chain's
   * Local RFQ, PO (the Purchase Order) of its Local PO. BC marks them DRAFT until they are approved.
   */
  router.get(
    '/requests/:id/local-purchase/pdf/:kind',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Local Purchase documents apply to Purchase Requisition (LPR/RFQ/PO) only.', 422)
      }
      const kind = String(req.params.kind ?? '').trim().toUpperCase()
      const names: Record<string, string> = {
        VENDOR_RFQ: 'Vendor-RFQ',
        RFQ_ANALYSIS: 'RFQ-Response-Analysis',
        PO: 'Purchase-Order',
      }
      if (!names[kind]) throw portalError('Choose VENDOR_RFQ, RFQ_ANALYSIS or PO.', 422, 'LPR_DOCUMENT_KIND_INVALID')
      const { roles } = await requireLocalPurchaseAccess(authUser)
      if (isTechnicalOnlyViewer(roles) && (kind === 'RFQ_ANALYSIS' || kind === 'PO')) {
        throw portalError(
          'Technical evaluators cannot view vendor pricing analysis or Purchase Order documents.',
          403,
          'LPR_DOCUMENT_FORBIDDEN',
        )
      }
      await requestDetail(requestId, authUser)
      const chain = await loadLocalPurchaseChain(no)
      const documentNo =
        kind === 'PO'
          ? String(chain.po?.no ?? chain.rfq?.createdPoNo ?? '').trim()
          : String(chain.rfq?.no ?? chain.lpr?.createdRfqNo ?? '').trim()
      if (!documentNo) {
        throw portalError(
          kind === 'PO' ? `${no} has no Purchase Order yet.` : `${no} has no Local RFQ yet.`,
          409,
          'LPR_DOCUMENT_NOT_READY',
        )
      }
      let pdf: Buffer | null = null
      try {
        const { returnValue } = await callSoapMethod('PortalLocalPurchasePdf', { documentNo, documentKind: kind })
        const bytes = Buffer.from(String(returnValue ?? '').trim(), 'base64')
        pdf = bytes.subarray(0, 4).toString() === '%PDF' ? bytes : null
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw /PortalLocalPurchasePdf|no action|soapaction|not published|could not find/i.test(message)
          ? portalError(
              'Publish Business Central 1.0.3.595 to print the Local Purchase documents from the portal.',
              502,
              'LPR_DOCUMENT_NOT_PUBLISHED',
            )
          : portalError(message, 422, 'LPR_DOCUMENT_FAILED')
      }
      if (!pdf) throw portalError(`Business Central did not return the PDF for ${documentNo}.`, 502, 'LPR_DOCUMENT_FAILED')
      sendPdf(res, pdf, `${names[kind]}-${documentNo}.pdf`)
    }),
  )

  /**
   * BC "Open Store Requisition" on the LPR card: the store requisition this LPR was started from,
   * for anyone who may open the LPR (only that store requisition, read-only).
   */
  router.get(
    '/requests/:id/local-purchase/store-requisition',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Open Store Requisition applies to a Local Purchase Requisition only.', 422)
      }
      await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      const chain = await loadLocalPurchaseChain(no)
      const storeRequisitionNo = String(chain.storeRequisitionNo ?? '').trim()
      if (!storeRequisitionNo) {
        throw portalError(`${no} was not started from a store requisition.`, 404, 'LPR_NO_STORE_REQUISITION')
      }
      res.setHeader('Cache-Control', 'private, no-store')
      const [detail, process] = await Promise.all([
        requestDetail(`storeRequisition-${storeRequisitionNo}`, authUser, { forApproval: true }),
        callSoapMethod('GetStoreRequisitionProcess', { requestNo: storeRequisitionNo })
          .then((result) => parseProcurementProcess(result.returnValue))
          .catch(() => null),
      ])
      res.json({ request: detail, process })
    }),
  )

  router.post(
    '/requests/:id/local-purchase',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      forgetNotifications(authUser)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition' && module !== 'storeRequisition') {
        throw portalError(
          'Local Purchase actions apply to Purchase Requisition (LPR/RFQ/PO) or Store Requisition.',
          422,
        )
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      const actionComment = String(req.body?.actionComment ?? req.body?.comment ?? '').trim()
      const payload =
        req.body?.payload && typeof req.body.payload === 'object'
          ? req.body.payload
          : undefined
      const payloadJson =
        typeof req.body?.payloadJson === 'string'
          ? req.body.payloadJson
          : payload
            ? JSON.stringify(payload)
            : ''
      const documentNo = String(req.body?.documentNo ?? no).trim()
      if (!documentNo) {
        throw portalError('documentNo is required.', 422, 'LPR_DOCUMENT_REQUIRED')
      }
      if (module === 'purchaseRequisition' && documentNo.toUpperCase() !== no.toUpperCase()) {
        const chainNos = localPurchaseChainDocumentNos(await loadLocalPurchaseChain(no))
        if (!chainNos.includes(documentNo.toUpperCase())) {
          throw portalError(
            `${documentNo} is not part of the Local Purchase chain for ${no}.`,
            422,
            'LPR_DOCUMENT_NOT_IN_CHAIN',
          )
        }
      }
      const actionCode = assertLprAction(
        roles,
        String(req.body?.actionCode ?? ''),
        actionComment,
        Boolean(payloadJson),
      )
      if (actionCode === 'ASSIGN_STORE') {
        const locationCode = String((payload as Record<string, unknown> | undefined)?.locationCode ?? '').trim()
        if (!locationCode || locationCode.length > 20) {
          throw portalError('Choose the store the goods are received into.', 422, 'LPR_STORE_REQUIRED')
        }
      }
      // BC 1.0.3.613: item setup before receiving is the Store Manager's step (BC checks the
      // session user, which is the portal's service user, so the portal checks it).
      if (actionCode === 'SET_RECEIVE_ITEM' && !roles.includes('storeManager') && module === 'purchaseRequisition') {
        if (localPurchaseStoreStep(await loadLocalPurchaseChain(no)).managed) {
          throw portalError('Only the Store Manager sets up the items before receiving.', 403, 'LPR_ACTION_FORBIDDEN')
        }
      }
      const actorName = await resolvePortalActorFullName(authUser)
      let result: { returnValue?: unknown }
      if (actionCode === 'SEND_BACK_LPR_TO_STORE' || actionCode === 'RESUBMIT_LPR_FROM_STORE') {
        const currentChain = await loadLocalPurchaseChain(no)
        if (actionCode === 'SEND_BACK_LPR_TO_STORE' && !String(currentChain.storeRequisitionNo ?? '').trim()) {
          throw portalError(
            'Only Purchase Requisitions linked to an approved Store Request can be returned to the Store Manager.',
            422,
            'LPR_STORE_LINK_REQUIRED',
          )
        }
        try {
          result = await callSoapMethod('PortalLocalPurchaseAction', {
            documentNo,
            actionCode,
            linkedDocumentNo: String(req.body?.linkedDocumentNo ?? ''),
            actionComment,
            actorUserID: authUser.userID,
            payloadJson,
          })
          if (actionCode === 'SEND_BACK_LPR_TO_STORE') {
            recordLprReturnToStore({
              lprNo: no,
              storeRequisitionNo: String(currentChain.storeRequisitionNo ?? '').trim(),
              returnedByUserId: authUser.userID,
              returnedByName: actorName,
              returnedByRole: roles.join(', '),
              comment: actionComment,
              bcNativeApplied: true,
            })
          } else {
            recordLprResubmitFromStore({
              lprNo: no,
              actorUserId: authUser.userID,
              actorName,
              comment: actionComment,
              bcNativeApplied: true,
            })
          }
        } catch (error: unknown) {
          if (error instanceof Error && /Unsupported Local Purchase action/i.test(error.message)) {
            if (actionCode === 'SEND_BACK_LPR_TO_STORE') {
              const lprStatusKey = String(currentChain.lpr?.lprStatus ?? '').trim().toUpperCase()
              const lprStageKey = String(currentChain.lpr?.flowStage ?? '').trim().toUpperCase()
              const isPastDraft =
                lprStatusKey.includes('PENDING OPERATIONS') ||
                lprStageKey.includes('PENDING OPERATIONS') ||
                lprStatusKey.includes('PENDING FINANCE') ||
                lprStageKey === 'PENDING FAD'
              if (isPastDraft && (roles.includes('operationsManager') || roles.includes('fad'))) {
                await callSoapMethod('PortalLocalPurchaseAction', {
                  documentNo,
                  actionCode: 'SEND_BACK_LPR',
                  linkedDocumentNo: '',
                  actionComment: `[Returned to Store Manager] ${actionComment}`,
                  actorUserID: authUser.userID,
                  payloadJson: '',
                }).catch(() => null)
              }
              recordLprReturnToStore({
                lprNo: no,
                storeRequisitionNo: String(currentChain.storeRequisitionNo ?? '').trim(),
                returnedByUserId: authUser.userID,
                returnedByName: actorName,
                returnedByRole: roles.join(', '),
                comment: actionComment,
                bcNativeApplied: false,
              })
              result = {
                returnValue: JSON.stringify({
                  ok: true,
                  actionCode,
                  documentNo,
                  flowStage: 'Returned to Store',
                  overlay: true,
                }),
              }
            } else {
              recordLprResubmitFromStore({
                lprNo: no,
                actorUserId: authUser.userID,
                actorName,
                comment: actionComment,
                bcNativeApplied: false,
              })
              result = {
                returnValue: JSON.stringify({
                  ok: true,
                  actionCode,
                  documentNo,
                  flowStage: 'LPR Draft',
                  overlay: true,
                }),
              }
            }
          } else {
            throw error
          }
        }
        notificationCache.clear()
        lprWaitingCache.clear()
      } else {
        result = await callSoapMethod('PortalLocalPurchaseAction', {
          documentNo,
          actionCode,
          linkedDocumentNo: String(req.body?.linkedDocumentNo ?? ''),
          actionComment,
          actorUserID: authUser.userID,
          payloadJson,
        }).catch(async (error: unknown) => {
          if (
            actionCode === 'DELETE_LPR' &&
            error instanceof Error &&
            /Unsupported Local Purchase action/i.test(error.message)
          ) {
            const prSpec = findFrontendModuleSpec('purchaseRequisition')
            if (prSpec) {
              await deletePortalModuleDocument(prSpec, authUser, documentNo)
              return { returnValue: JSON.stringify({ ok: true, deleted: true, actionCode, resultNo: documentNo }) }
            }
          }
          if (error instanceof Error && /Unsupported Local Purchase action/i.test(error.message)) {
            throw portalError(
              'This action from the portal needs the latest Business Central app published. Until it is published, run it on the card in Business Central.',
              409,
              'BC_UPDATE_REQUIRED',
            )
          }
          // The comment on a routine approval is optional from BC 1.0.3.647; older BC still refuses
          // an approval without one.
          if (!actionComment && error instanceof Error && /Write a comment for this approval/i.test(error.message)) {
            throw portalError(
              'Business Central still asks for a comment on this approval (the comment becomes optional with BC 1.0.3.647). Add a comment and approve again.',
              409,
              'BC_UPDATE_REQUIRED',
            )
          }
          throw error
        })
        notificationCache.clear()
        lprWaitingCache.clear()
        if (actionCode === 'DELETE_LPR' || actionCode === 'CANCEL_LPR' || actionCode === 'CANCEL_RFQ' || actionCode === 'CANCEL_PO') {
          clearLprReturnNotification(no)
        }
      }
      res.json({
        result: parseSoapJson(result.returnValue),
        roles,
        request: await requestDetail(requestId, authUser).catch(() => null),
      })
    }),
  )

  router.get(
    '/requests/:id/vendor-quotes',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Vendor quotes apply to Purchase Requisition / Local RFQ only.', 422)
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      const rfqNo = await requireChainRfqNo(no, req.query.rfqNo ?? req.query.documentNo)
      res.json(await loadEnrichedVendorQuotes(rfqNo, roles))
    }),
  )

  /** Vendor Quotes (Local RFQ) → Attachments: quote file per vendor (required before Auto Select Winner). */
  router.post(
    '/requests/:id/vendor-quotes/:lineNo/attachments',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Vendor quotes apply to Purchase Requisition / Local RFQ only.', 422)
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      assertLprAction(roles, 'UPSERT_VENDOR_QUOTE', '', true)
      const lineNo = Number(req.params.lineNo)
      if (!Number.isInteger(lineNo) || lineNo <= 0) {
        throw portalError('Vendor quote line number is required.', 422, 'LPR_QUOTE_LINE_REQUIRED')
      }
      const rfqNo = await requireChainRfqNo(no, req.body?.rfqNo)
      const documentKind = String(req.body?.documentKind ?? '').trim().toLowerCase() === 'technical' ? 'technical' : 'financial'
      const rawBody = { ...(req.body ?? {}) } as Record<string, unknown>
      const rawDesc = String(rawBody.description ?? '').trim()
      const rawFileName = String(rawBody.fileName ?? 'document').trim()
      if (documentKind === 'technical') {
        rawBody.description = rawDesc && /^supporting technical|^technical\b/i.test(rawDesc)
          ? rawDesc
          : `Supporting Technical Document — ${rawDesc || rawFileName}`
      } else {
        rawBody.description = rawDesc && /^financial quotation/i.test(rawDesc)
          ? rawDesc
          : `Financial Quotation — ${rawDesc || rawFileName}`
      }
      let attachment: ReturnType<typeof validatePortalAttachment>
      try {
        attachment = validatePortalAttachment(rawBody)
      } catch (error) {
        const err = error as { status?: number; message?: string }
        throw portalError(err.message || String(error), err.status ?? 422, 'ATTACHMENT_INVALID')
      }
      const result = await callSoapMethod('PortalAttachVendorQuoteFile', {
        rfqNo,
        lineNo,
        fileName: attachment.fileName,
        fileBase64: attachment.contentBase64,
        description: attachment.description,
      })
      const actorName = await resolvePortalActorFullName(authUser)
      const byLine = await loadVendorQuoteAttachmentsByLine(rfqNo)
      const matched = (byLine.get(lineNo) ?? []).find(
        (file) => file.fileName.toLowerCase() === attachment.fileName.toLowerCase(),
      )
      recordAttachmentAudit({
        tableId: VENDOR_QUOTE_TABLE_ID,
        docNo: rfqNo,
        lineNo,
        attachmentId: matched?.id,
        action: 'Uploaded',
        fileName: attachment.fileName,
        description: attachment.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      res.status(201).json({
        result: parseSoapJson(result.returnValue),
        quotes: await loadEnrichedVendorQuotes(rfqNo, roles),
      })
    }),
  )

  router.delete(
    '/requests/:id/vendor-quotes/:lineNo/attachments/:attachmentId',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Vendor quotes apply to Purchase Requisition / Local RFQ only.', 422)
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      assertLprAction(roles, 'UPSERT_VENDOR_QUOTE', '', true)
      const lineNo = Number(req.params.lineNo)
      if (!Number.isInteger(lineNo) || lineNo <= 0) {
        throw portalError('Vendor quote line number is required.', 422, 'LPR_QUOTE_LINE_REQUIRED')
      }
      const chain = await loadLocalPurchaseChain(no)
      const rfqStage = String(chain.rfq?.flowStage ?? '').trim().toUpperCase()
      if (rfqStage === 'READY FOR PO' || rfqStage === 'PO CREATED' || rfqStage === 'LPR CLOSED') {
        throw portalError('Vendor quote attachments are locked after supplier selection approval.', 422, 'ATTACHMENT_LOCKED')
      }
      const rfqNo = await requireChainRfqNo(no, req.query.rfqNo ?? req.body?.rfqNo)
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const byLine = await loadVendorQuoteAttachmentsByLine(rfqNo)
      const existing = (byLine.get(lineNo) ?? []).find((file) => file.id === attachmentId)
      if (!existing) throw portalError('Vendor quote attachment was not found.', 404, 'ATTACHMENT_NOT_FOUND')
      const delRes = await callSoapMethod('DeleteDocumentAttachment', {
        docNo: rfqNo,
        docID: attachmentId,
      })
      if (!delRes.returnValue || String(delRes.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the vendor quote attachment.', 502)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      recordAttachmentAudit({
        tableId: VENDOR_QUOTE_TABLE_ID,
        docNo: rfqNo,
        lineNo,
        attachmentId,
        action: 'Deleted',
        fileName: existing.fileName,
        description: existing.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      res.json({
        quotes: await loadEnrichedVendorQuotes(rfqNo, roles),
      })
    }),
  )

  router.post(
    '/requests/:id/vendor-quotes/:lineNo/attachments/:attachmentId/replace',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Vendor quotes apply to Purchase Requisition / Local RFQ only.', 422)
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      assertLprAction(roles, 'UPSERT_VENDOR_QUOTE', '', true)
      const lineNo = Number(req.params.lineNo)
      if (!Number.isInteger(lineNo) || lineNo <= 0) {
        throw portalError('Vendor quote line number is required.', 422, 'LPR_QUOTE_LINE_REQUIRED')
      }
      const chain = await loadLocalPurchaseChain(no)
      const rfqStage = String(chain.rfq?.flowStage ?? '').trim().toUpperCase()
      if (rfqStage === 'READY FOR PO' || rfqStage === 'PO CREATED' || rfqStage === 'LPR CLOSED') {
        throw portalError('Vendor quote attachments are locked after supplier selection approval.', 422, 'ATTACHMENT_LOCKED')
      }
      const rfqNo = await requireChainRfqNo(no, req.body?.rfqNo ?? req.query.rfqNo)
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const byLine = await loadVendorQuoteAttachmentsByLine(rfqNo)
      const existing = (byLine.get(lineNo) ?? []).find((file) => file.id === attachmentId)
      if (!existing) throw portalError('Vendor quote attachment to replace was not found.', 404, 'ATTACHMENT_NOT_FOUND')
      const documentKind =
        req.body?.documentKind
          ? String(req.body.documentKind).trim().toLowerCase() === 'technical'
            ? 'technical'
            : 'financial'
          : existing.category
      const rawBody = { ...(req.body ?? {}) } as Record<string, unknown>
      const rawDesc = String(rawBody.description ?? '').trim()
      const rawFileName = String(rawBody.fileName ?? existing.fileName).trim()
      if (documentKind === 'technical') {
        rawBody.description = rawDesc && /^supporting technical|^technical\b/i.test(rawDesc)
          ? rawDesc
          : `Supporting Technical Document — ${rawDesc || rawFileName}`
      } else {
        rawBody.description = rawDesc && /^financial quotation/i.test(rawDesc)
          ? rawDesc
          : `Financial Quotation — ${rawDesc || rawFileName}`
      }
      let attachment: ReturnType<typeof validatePortalAttachment>
      try {
        attachment = validatePortalAttachment(rawBody)
      } catch (error) {
        const err = error as { status?: number; message?: string }
        throw portalError(err.message || String(error), err.status ?? 422, 'ATTACHMENT_INVALID')
      }
      const delRes = await callSoapMethod('DeleteDocumentAttachment', {
        docNo: rfqNo,
        docID: attachmentId,
      })
      if (!delRes.returnValue || String(delRes.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not remove the previous vendor quote attachment.', 502)
      }
      const result = await callSoapMethod('PortalAttachVendorQuoteFile', {
        rfqNo,
        lineNo,
        fileName: attachment.fileName,
        fileBase64: attachment.contentBase64,
        description: attachment.description,
      })
      const actorName = await resolvePortalActorFullName(authUser)
      const afterByLine = await loadVendorQuoteAttachmentsByLine(rfqNo)
      const matched = (afterByLine.get(lineNo) ?? []).find(
        (file) => file.fileName.toLowerCase() === attachment.fileName.toLowerCase(),
      )
      recordAttachmentAudit({
        tableId: VENDOR_QUOTE_TABLE_ID,
        docNo: rfqNo,
        lineNo,
        attachmentId: matched?.id,
        action: 'Replaced',
        fileName: attachment.fileName,
        replacedFileName: existing.fileName,
        description: attachment.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      res.json({
        result: parseSoapJson(result.returnValue),
        quotes: await loadEnrichedVendorQuotes(rfqNo, roles),
      })
    }),
  )

  router.post(
    '/requests/:id/vendor-quotes',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'purchaseRequisition') {
        throw portalError('Vendor quotes apply to Purchase Requisition / Local RFQ only.', 422)
      }
      const { roles } = await requireLocalPurchaseAccess(authUser)
      await requestDetail(requestId, authUser)
      assertLprAction(roles, 'UPSERT_VENDOR_QUOTE', '', true)
      const rfqNo = await requireChainRfqNo(no, req.body?.rfqNo ?? req.body?.documentNo)
      const payload = {
        vendorNo: String(req.body?.vendorNo ?? ''),
        quotedAmount: req.body?.quotedAmount ?? req.body?.amount ?? 0,
        leadTimeDays: req.body?.leadTimeDays ?? req.body?.leadTime ?? 0,
        quoteDate: String(req.body?.quoteDate ?? ''),
        notes: String(req.body?.notes ?? ''),
        lineNo: req.body?.lineNo ?? undefined,
        // BC 1.0.3.594 (LPR-UAT-2 Test Issues-3): the vendor's quotation no., VAT % (15, or 0 when the
        // vendor is not VAT registered) and item prices; with item prices BC makes the quoted amount their total.
        ...vendorQuoteExtras(req.body),
      }
      const result = await callSoapMethod('PortalLocalPurchaseAction', {
        documentNo: rfqNo,
        actionCode: 'UPSERT_VENDOR_QUOTE',
        linkedDocumentNo: String(req.body?.lineNo ?? ''),
        actionComment: '',
        actorUserID: authUser.userID,
        payloadJson: JSON.stringify(payload),
      })
      res.json({
        result: parseSoapJson(result.returnValue),
        quotes: await loadEnrichedVendorQuotes(rfqNo, roles),
      })
    }),
  )

  // ==================== FOREIGN PROCUREMENT (IMPORT) ====================

  const FOREIGN_PROC_TABLE_ID = 53701

  async function foreignProcRolesFor(authUser: AuthUser) {
    const access = await localPurchaseAccessFor(authUser).catch(() => ({
      enabled: false,
      roles: [] as LocalPurchaseRole[],
    }))
    const roles = [...access.roles]
    const portalRoles = Array.isArray(authUser.roles) ? authUser.roles.map((r) => String(r).toLowerCase()) : []
    if (portalRoles.includes('procurement') && !roles.includes('procurement')) roles.push('procurement')
    if (portalRoles.includes('finance') && !roles.includes('financeChecker')) roles.push('financeChecker')
    if (portalRoles.includes('audit') && !roles.includes('auditor')) roles.push('auditor')
    if (portalRoles.includes('ceo') && !roles.includes('ceo')) roles.push('ceo')
    if (!roles.length && authUser.employeeNo) roles.push('operations')
    return { roles, hasBcRoles: access.roles.length > 0 }
  }

  async function fetchForeignWorkspace(authUser: AuthUser) {
    try {
      const soap = await callSoapMethod('PortalForeignProcWorkspace', { actorUserID: authUser.userID })
      const parsed = parseSoapJson(soap.returnValue) as {
        requests?: Array<Record<string, unknown>>
        vendors?: Array<Record<string, unknown>>
        alerts?: Array<Record<string, unknown>>
        setup?: Record<string, unknown>
      }
      return { source: 'bc' as const, ...parsed }
    } catch (error) {
      if (!soapMethodMissing(error, 'PortalForeignProcWorkspace')) throw error
      const local = getForeignWorkspaceStore()
      return {
        source: 'portal-store' as const,
        requests: local.requests as unknown as Array<Record<string, unknown>>,
        vendors: local.vendors as unknown as Array<Record<string, unknown>>,
        alerts: local.alerts as unknown as Array<Record<string, unknown>>,
        setup: local.setup as unknown as Record<string, unknown>,
      }
    }
  }

  async function fetchForeignDetail(fprNo: string, authUser: AuthUser): Promise<Record<string, unknown>> {
    try {
      const soap = await callSoapMethod('PortalForeignProcDetail', {
        fprNo,
        actorUserID: authUser.userID,
      })
      return { source: 'bc' as const, ...(parseSoapJson(soap.returnValue) as Record<string, unknown>) }
    } catch (error) {
      if (!soapMethodMissing(error, 'PortalForeignProcDetail')) throw error
      const detail = getForeignDetailStore(fprNo)
      if (!detail) throw portalError(`Foreign Purchase Request ${fprNo} was not found.`, 404, 'FPR_NOT_FOUND')
      return { source: 'portal-store' as const, ...(detail as unknown as Record<string, unknown>) }
    }
  }

  async function dispatchForeignAction(
    authUser: AuthUser,
    fprNo: string,
    actionCode: string,
    actionComment: string,
    payload: Record<string, unknown>,
  ) {
    const { roles, hasBcRoles } = await foreignProcRolesFor(authUser)
    const normalized = assertForeignProcActionAllowed(roles, actionCode, actionComment, hasBcRoles || Boolean(authUser.employeeNo))
    const actorName = await resolvePortalActorFullName(authUser)
    try {
      const soap = await callSoapMethod('PortalForeignProcAction', {
        fprNo,
        actionCode: normalized,
        actionComment,
        actorUserID: authUser.userID,
        payloadJson: JSON.stringify(payload ?? {}),
      })
      notificationCache.clear()
      return { source: 'bc' as const, ...(parseSoapJson(soap.returnValue) as Record<string, unknown>) }
    } catch (error) {
      if (!soapMethodMissing(error, 'PortalForeignProcAction')) throw error
      const out = runForeignActionStore({
        fprNo,
        actionCode: normalized,
        actionComment,
        actorUserId: authUser.userID,
        actorName,
        employeeNo: authUser.employeeNo,
        payload,
      })
      notificationCache.clear()
      return { source: 'portal-store' as const, ...(out as unknown as Record<string, unknown>) }
    }
  }

  router.get(
    '/foreign-procurement/workspace',
    safe(async (req, res) => {
      const authUser = user(req)
      const [{ roles }, workspace, storeSpec, lprSpec, bcVendorsRaw, projectsRaw] = await Promise.all([
        foreignProcRolesFor(authUser),
        fetchForeignWorkspace(authUser),
        Promise.resolve(findModuleSpec('store-requisition')),
        Promise.resolve(findFrontendModuleSpec('purchaseRequisition')),
        fetchOData('Vendor_Card', { $top: 100 }).catch(() => [] as ODataRecord[]),
        listStoreProjects(callSoapMethod).catch(() => []),
      ])
      const [storeRows, lprRows] = await Promise.all([
        storeSpec
          ? ((await listPortalModuleRows(storeSpec, authUser, { includeAll: true }).catch(() => [])) as ODataRecord[])
          : Promise.resolve([] as ODataRecord[]),
        lprSpec
          ? ((await listPortalModuleRows(lprSpec, authUser, { includeAll: true }).catch(() => [])) as ODataRecord[])
          : Promise.resolve([] as ODataRecord[]),
      ])
      const approvedStoreReqs = storeRows
        .filter((r) => statusFromBc(documentStatusFromBc(r, 'storeRequisition')) === 'Approved')
        .slice(0, 50)
        .map((r) => ({
          no: text(r, ['No', 'No_']),
          purpose: text(r, ['Purpose', 'Description', 'Request_Description', 'RequestDescription']),
          store: text(r, ['IssuingStore', 'Issuing_Store', 'StoreCode']),
          requiredDate: text(r, ['RequiredDate', 'Required_Date']).slice(0, 10),
        }))
      const approvedLocalPrs = lprRows
        .filter((r) => {
          const st = String(statusFromBc(documentStatusFromBc(r, 'purchaseRequisition'))).toLowerCase()
          const lprSt = text(r, ['ABH_LPR_Status', 'ABHLPRStatus', 'LPR_Status']).toLowerCase()
          return st === 'approved' || st === 'released' || lprSt.includes('approved')
        })
        .slice(0, 50)
        .map((r) => ({
          no: text(r, ['No', 'No_']),
          description: text(r, [
            'Request_Description',
            'RequestDescription',
            'Posting_Description',
            'PostingDescription',
            'Description',
          ]),
          departmentCode: text(r, ['Shortcut_Dimension_2_Code', 'ShortcutDimension2Code', 'Department']),
          requiredDate: text(r, ['Requested_Receipt_Date', 'RequestedReceiptDate']).slice(0, 10),
        }))
      const bcVendors = (Array.isArray(bcVendorsRaw) ? bcVendorsRaw : []).map((v) => ({
        vendorNo: text(v, ['No']),
        vendorName: text(v, ['Name']),
        countryCode: text(v, ['Country_Region_Code', 'CountryRegionCode']),
        currencyCode: text(v, ['Currency_Code', 'CurrencyCode']),
      }))
      const requests = (workspace.requests ?? []).map((r) => ({
        ...r,
        allowedActions: foreignProcNextActionsForStatus(String(r.status ?? ''), roles, {
          highValueEscalated: Boolean(r.highValueEscalated),
          ceoApprovedBy: String(r.ceoApprovedBy ?? ''),
          closed: Boolean(r.closed),
          hasRfqOrPo: Boolean(String(r.createdRfqNo ?? '').trim() || String(r.createdPoNo ?? '').trim()),
        }),
      }))
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        source: workspace.source,
        roles,
        isTechnicalOnly: isTechnicalOnlyForeignViewer(roles),
        setup: workspace.setup ?? null,
        requests,
        vendors: workspace.vendors ?? [],
        alerts: workspace.alerts ?? [],
        approvedStoreReqs,
        approvedLocalPrs,
        bcVendors,
        projects: projectsRaw ?? [],
      })
    }),
  )

  router.get(
    '/foreign-procurement/requests/:fprNo',
    safe(async (req, res) => {
      const authUser = user(req)
      const fprNo = String(req.params.fprNo ?? '').trim()
      const [{ roles }, rawDetail] = await Promise.all([
        foreignProcRolesFor(authUser),
        fetchForeignDetail(fprNo, authUser),
      ])
      const detail = redactForeignDetailForRole(rawDetail, roles)
      const reqObj = (detail.request ?? {}) as Record<string, unknown>
      const rawAtts = await fetchDocumentAttachments(fprNo, FOREIGN_PROC_TABLE_ID).catch(() => [] as ODataRecord[])
      const attachments = await enrichAttachmentsWithUploaders(mapAttachments(rawAtts), {
        tableId: FOREIGN_PROC_TABLE_ID,
        docNo: fprNo,
      })
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        ...detail,
        roles,
        isTechnicalOnly: isTechnicalOnlyForeignViewer(roles),
        allowedActions: foreignProcNextActionsForStatus(String(reqObj.status ?? ''), roles, {
          highValueEscalated: Boolean(reqObj.highValueEscalated),
          ceoApprovedBy: String(reqObj.ceoApprovedBy ?? ''),
          closed: Boolean(reqObj.closed),
          hasRfqOrPo: Boolean(
            String(reqObj.createdRfqNo ?? '').trim() ||
              String(reqObj.createdPoNo ?? '').trim() ||
              (Array.isArray((detail as Record<string, unknown>).purchaseOrders) &&
                ((detail as Record<string, unknown>).purchaseOrders as unknown[]).length > 0),
          ),
        }),
        attachments,
        attachmentHistory: listAttachmentAudit(FOREIGN_PROC_TABLE_ID, fprNo),
      })
    }),
  )

  router.post(
    '/foreign-procurement/requests',
    safe(async (req, res) => {
      const authUser = user(req)
      const body = (req.body ?? {}) as Record<string, unknown>
      const actionCode = body.localPrNo
        ? 'CREATE_FPR_FROM_LPR'
        : body.storeRequisitionNo
          ? 'CREATE_FPR_FROM_STORE'
          : 'CREATE_FPR'
      const result = await dispatchForeignAction(authUser, '', actionCode, '', body)
      res.status(201).json(result)
    }),
  )

  router.post(
    '/foreign-procurement/vendors',
    safe(async (req, res) => {
      const authUser = user(req)
      const result = await dispatchForeignAction(authUser, '', 'UPSERT_VENDOR', '', (req.body ?? {}) as Record<string, unknown>)
      res.json(result)
    }),
  )

  router.post(
    '/foreign-procurement/requests/:fprNo/action',
    safe(async (req, res) => {
      const authUser = user(req)
      const fprNo = String(req.params.fprNo ?? '').trim()
      const body = (req.body ?? {}) as Record<string, unknown>
      const actionCode = String(body.actionCode ?? '').trim()
      const actionComment = String(body.actionComment ?? '').trim()
      const payload =
        body.payload && typeof body.payload === 'object'
          ? (body.payload as Record<string, unknown>)
          : body
      const [{ roles }, result] = await Promise.all([
        foreignProcRolesFor(authUser),
        dispatchForeignAction(authUser, fprNo, actionCode, actionComment, payload),
      ])
      res.json(redactForeignDetailForRole(result, roles))
    }),
  )

  router.post(
    '/foreign-procurement/requests/:fprNo/attachments',
    safe(async (req, res) => {
      const authUser = user(req)
      const fprNo = String(req.params.fprNo ?? '').trim()
      const rawFileName = String(req.body?.fileName ?? '').trim() || 'foreign-procurement-doc'
      const description = String(req.body?.description ?? '').trim() || rawFileName
      const validated = validatePortalAttachment({ ...(req.body ?? {}), description })
      await uploadPortalAttachment(FOREIGN_PROC_TABLE_ID, fprNo, {
        ...(req.body ?? {}),
        description: validated.description,
      })
      const actorName = await resolvePortalActorFullName(authUser)
      const rows = await fetchDocumentAttachments(fprNo, FOREIGN_PROC_TABLE_ID).catch(() => [] as ODataRecord[])
      const mapped = mapAttachments(rows)
      const matched = mapped.find((f) => f.fileName.toLowerCase() === validated.fileName.toLowerCase())
      recordAttachmentAudit({
        tableId: FOREIGN_PROC_TABLE_ID,
        docNo: fprNo,
        attachmentId: matched?.id,
        action: 'Uploaded',
        fileName: validated.fileName,
        description: validated.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      res.status(201).json({
        attachments: await enrichAttachmentsWithUploaders(mapped, { tableId: FOREIGN_PROC_TABLE_ID, docNo: fprNo }),
        attachmentHistory: listAttachmentAudit(FOREIGN_PROC_TABLE_ID, fprNo),
      })
    }),
  )

  router.delete(
    '/foreign-procurement/requests/:fprNo/attachments/:attachmentId',
    safe(async (req, res) => {
      const authUser = user(req)
      const fprNo = String(req.params.fprNo ?? '').trim()
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const rows = await fetchDocumentAttachments(fprNo, FOREIGN_PROC_TABLE_ID).catch(() => [] as ODataRecord[])
      const existing = mapAttachments(rows).find((f) => f.id === attachmentId)
      if (!existing) throw portalError('Attachment not found.', 404, 'ATTACHMENT_NOT_FOUND')
      const delRes = await callSoapMethod('DeleteDocumentAttachment', { docNo: fprNo, docID: attachmentId })
      if (!delRes.returnValue || String(delRes.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the attachment', 502)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      recordAttachmentAudit({
        tableId: FOREIGN_PROC_TABLE_ID,
        docNo: fprNo,
        attachmentId,
        action: 'Deleted',
        fileName: existing.fileName,
        description: existing.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      const after = mapAttachments(await fetchDocumentAttachments(fprNo, FOREIGN_PROC_TABLE_ID).catch(() => [] as ODataRecord[]))
      res.json({
        attachments: await enrichAttachmentsWithUploaders(after, { tableId: FOREIGN_PROC_TABLE_ID, docNo: fprNo }),
        attachmentHistory: listAttachmentAudit(FOREIGN_PROC_TABLE_ID, fprNo),
      })
    }),
  )

  router.get(
    '/foreign-procurement/requests/:fprNo/attachments/:attachmentId/download',
    safe(async (req, res) => {
      user(req)
      const fprNo = String(req.params.fprNo ?? '').trim()
      await sendBcDocumentAttachment(
        res,
        FOREIGN_PROC_TABLE_ID,
        fprNo,
        String(req.params.attachmentId),
        String(req.query.fileName ?? 'attachment'),
        String(req.query.fileType ?? ''),
      )
    }),
  )

  router.get(
    '/foreign-procurement/reports',
    safe(async (req, res) => {
      const authUser = user(req)
      const ws = await fetchForeignWorkspace(authUser)
      const requests = ws.requests ?? []
      const details = await Promise.all(
        requests.map((r) => fetchForeignDetail(String(r.no ?? ''), authUser).catch(() => null)),
      )
      let totalCommittedLcy = 0
      let totalPaidFcy = 0
      let totalPaidLcy = 0
      let totalFxGainLossLcy = 0
      let totalCustomsDutyVatLcy = 0
      let totalLandedCostLcy = 0
      let openPosCount = 0
      let pendingClosingCount = 0
      const reconciliationRows: Array<Record<string, unknown>> = []

      for (const d of details) {
        if (!d) continue
        const r = (d.request ?? {}) as Record<string, unknown>
        const pos = Array.isArray(d.purchaseOrders) ? (d.purchaseOrders as Array<Record<string, unknown>>) : []
        const cust = Array.isArray(d.customs) ? (d.customs as Array<Record<string, unknown>>) : []
        const costs = Array.isArray(d.landedCosts) ? (d.landedCosts as Array<Record<string, unknown>>) : []
        const pays = Array.isArray(d.payments) ? (d.payments as Array<Record<string, unknown>>) : []
        const invs = Array.isArray(d.invoices) ? (d.invoices as Array<Record<string, unknown>>) : []

        if (pos.length && !r.closed) openPosCount += 1
        if (!r.closed) pendingClosingCount += 1
        const fxComm = pos.reduce((s, x) => s + (Number(x.fxCommittedLcy ?? x.amountLcy ?? 0) || 0), 0)
        const customsSum = cust.reduce((s, x) => s + (Number(x.totalCustomsCostLcy ?? 0) || 0), 0)
        const landedSum = costs.reduce((s, x) => s + (Number(x.amountLcy ?? 0) || 0), 0)
        const paidFcy = pays.reduce((s, x) => s + (Number(x.amountFcy ?? 0) || 0), 0)
        const paidLcy = pays.reduce((s, x) => s + (Number(x.amountLcy ?? 0) || 0), 0)
        const fxGainLoss = pays.reduce((s, x) => s + (Number(x.fxGainLossLcy ?? 0) || 0), 0)
        totalCommittedLcy += fxComm
        totalCustomsDutyVatLcy += customsSum
        totalLandedCostLcy += landedSum
        totalPaidFcy += paidFcy
        totalPaidLcy += paidLcy
        totalFxGainLossLcy += fxGainLoss

        reconciliationRows.push({
          fprNo: r.no,
          description: r.description,
          status: r.status,
          currencyCode: r.currencyCode,
          poAmountFcy: pos.reduce((s, x) => s + (Number(x.amountFcy ?? 0) || 0), 0),
          threeWayMatched: invs.length > 0 && invs.every((i) => i.threeWayMatchOk === true),
          landedCostAllocated: costs.length === 0 || costs.every((c) => c.allocated === true),
          paidFcy,
          fxGainLossLcy: fxGainLoss,
          closed: Boolean(r.closed),
        })
      }

      res.json({
        summary: {
          totalRequests: requests.length,
          openPosCount,
          pendingClosingCount,
          totalCommittedLcy: Math.round(totalCommittedLcy * 100) / 100,
          totalCustomsDutyVatLcy: Math.round(totalCustomsDutyVatLcy * 100) / 100,
          totalLandedCostLcy: Math.round(totalLandedCostLcy * 100) / 100,
          totalPaidFcy: Math.round(totalPaidFcy * 100) / 100,
          totalPaidLcy: Math.round(totalPaidLcy * 100) / 100,
          totalFxGainLossLcy: Math.round(totalFxGainLossLcy * 100) / 100,
        },
        vendors: ws.vendors ?? [],
        alerts: ws.alerts ?? [],
        reconciliationRows,
      })
    }),
  )

  router.post(
    '/requests/:id/post-receipt',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module } = parseRequestId(requestId)
      if (module !== 'storeRequisition') {
        throw portalError('Posting receipts is only supported for Store Requisition', 422)
      }
      await requireOwnedPortalRequest(requestId, authUser)
      throw portalError(
        'Requester receive is not used. Inventory is reduced when Operations posts the GIV in Business Central.',
        422,
        'STORE_RECEIVE_DISABLED',
      )
    }),
  )

  router.post(
    '/requests/:id/attachments',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      await requireUploadableRequest(requestId, authUser)
      const description = String(req.body?.description ?? '').trim()
      if (!description) {
        throw portalError('Attachment description is required', 422, 'ATTACHMENT_DESCRIPTION_REQUIRED')
      }
      const validated = validatePortalAttachment(req.body ?? {})
      const parsed = parseRequestId(requestId)
      let tableId = 50532
      let docNo = parsed.no
      if (parsed.module === 'leave') {
        await uploadPortalAttachment(50532, parsed.no, req.body ?? {})
      } else {
        const { no, spec } = requireMutableModule(requestId)
        if (!moduleSpecSupportsAttachments(spec)) {
          throw portalError(
            'Attachments are not supported for this document type in Business Central',
            501,
          )
        }
        tableId = spec.headerTableId
        const row = await getPortalModuleDocument(spec, authUser, no, false)
        if (row) docNo = resolveAttachmentDocNo(spec, row, no)
        await uploadPortalModuleAttachment(spec, user(req), no, req.body ?? {})
      }
      const updated = await requestDetailWithAttachments(requestId, authUser)
      const actorName = await resolvePortalActorFullName(authUser)
      const matched = updated.attachments.find(
        (file) => file.fileName.toLowerCase() === validated.fileName.toLowerCase(),
      )
      recordAttachmentAudit({
        tableId,
        docNo,
        attachmentId: matched?.id,
        action: 'Uploaded',
        fileName: validated.fileName,
        description: validated.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      res.status(201).json(await requestDetailWithAttachments(requestId, authUser))
    }),
  )

  router.get(
    '/requests/:id/attachments/:attachmentId/download',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const soapRef = parseSoapApprovalId(requestId)
      if (soapRef?.module === PROFILE_CHANGE_MODULE) {
        await sendProfileChangeAttachment(res, authUser, soapRef.no, String(req.params.attachmentId ?? ''))
        return
      }
      const { module, no } = parseRequestId(requestId)
      const spec = module === 'leave' ? undefined : findFrontendModuleSpec(module)
      const tableID = module === 'leave' ? 50532 : spec?.headerTableId
      if (!tableID) throw portalError('Attachment table is not configured', 501)
      await requestDetail(requestId, authUser)
      let docNo = no
      if (spec) {
        const row = await getPortalModuleDocument(spec, authUser, no, false)
        if (row) docNo = resolveAttachmentDocNo(spec, row, no)
      }
      const result = await callSoapMethod('GetDocumentAttachment', {
        docNo,
        attachmentID: req.params.attachmentId,
        tableID,
      })
      if (!result.returnValue) throw portalError('Attachment was not found', 404)
      const fileName = String(req.query.fileName ?? 'attachment').replaceAll('"', '')
      res.setHeader('Content-Type', String(req.query.fileType ?? 'application/octet-stream'))
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.delete(
    '/requests/:id/attachments/:attachmentId',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const detail = await requireUploadableRequest(requestId, authUser)
      const { module, no } = parseRequestId(requestId)
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const existing = detail.attachments.find((file) => String(file.id) === attachmentId)
      let tableId = 50532
      let docNo = no
      if (module !== 'leave') {
        const spec = findFrontendModuleSpec(module)
        if (spec) {
          tableId = spec.headerTableId
          const row = await getPortalModuleDocument(spec, authUser, no, false)
          if (row) docNo = resolveAttachmentDocNo(spec, row, no)
        }
      }
      const result = await callSoapMethod('DeleteDocumentAttachment', {
        docNo,
        docID: attachmentId,
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the attachment', 502)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      recordAttachmentAudit({
        tableId,
        docNo,
        attachmentId,
        action: 'Deleted',
        fileName: existing?.fileName || `attachment-${attachmentId}`,
        description: existing?.description || '',
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      res.json(await requestDetailWithAttachments(requestId, authUser))
    }),
  )

  router.post(
    '/requests/:id/attachments/:attachmentId/replace',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const detail = await requireUploadableRequest(requestId, authUser)
      const { module, no } = parseRequestId(requestId)
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const existing = detail.attachments.find((file) => String(file.id) === attachmentId)
      if (!existing) {
        throw portalError('Attachment to replace was not found', 404, 'ATTACHMENT_NOT_FOUND')
      }
      const rawDescription = String(req.body?.description ?? '').trim() || existing.description || existing.fileName
      const validated = validatePortalAttachment({ ...(req.body ?? {}), description: rawDescription })
      let tableId = 50532
      let docNo = no
      if (module !== 'leave') {
        const spec = findFrontendModuleSpec(module)
        if (!spec || !moduleSpecSupportsAttachments(spec)) {
          throw portalError('Attachments are not supported for this document type in Business Central', 501)
        }
        tableId = spec.headerTableId
        const row = await getPortalModuleDocument(spec, authUser, no, false)
        if (row) docNo = resolveAttachmentDocNo(spec, row, no)
      }
      const delRes = await callSoapMethod('DeleteDocumentAttachment', {
        docNo,
        docID: attachmentId,
      })
      if (!delRes.returnValue || String(delRes.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not remove the previous attachment', 502)
      }
      await uploadPortalAttachment(tableId, docNo, {
        ...(req.body ?? {}),
        description: validated.description,
      })
      const updated = await requestDetailWithAttachments(requestId, authUser)
      const actorName = await resolvePortalActorFullName(authUser)
      const matched = updated.attachments.find(
        (file) => file.fileName.toLowerCase() === validated.fileName.toLowerCase(),
      )
      recordAttachmentAudit({
        tableId,
        docNo,
        attachmentId: matched?.id,
        action: 'Replaced',
        fileName: validated.fileName,
        replacedFileName: existing.fileName,
        description: validated.description,
        actorEmployeeNo: authUser.employeeNo,
        actorName,
        actorUserId: authUser.userID,
      })
      res.json(await requestDetailWithAttachments(requestId, authUser))
    }),
  )

  router.get(
    '/approvals',
    safe(async (req, res) => {
      const authUser = user(req)
      const type = typeof req.query.type === 'string' ? req.query.type.toLowerCase() : 'pending'
      if (type === 'approved' || type === 'rejected') {
        const queues = await decidedApprovalQueues(authUser)
        res.json({ rows: sortNewestFirst(type === 'approved' ? queues.approved : queues.rejected) })
        return
      }
      const clause = approverIdFilterClause(await approverIdCandidates(authUser))
      const [rows, soapQueue] = await Promise.all([
        fetchOData('QyApprovalEntry', {
          $filter: `Status eq 'Open' and ${clause}`,
          $top: 1000,
        }) as Promise<ODataRecord[] | null>,
        soapApprovalQueues(authUser),
      ])
      const liveRows = await filterApprovalEntriesWithExistingSource(
        (Array.isArray(rows) ? rows : []).filter((row) => !isEmployeeExitApprovalEntry(row)),
      )
      const financeItems = await labelMedicalClaims(
        liveRows.map((row) => approvalQueueItem(row)).filter((item) => item.requestNo),
      )
      res.json({
        rows: sortNewestFirst([...financeItems, ...soapQueue.queueItems.filter((item) => item.requestNo)]),
      })
    }),
  )

  router.get(
    '/approvals/:id',
    safe(async (req, res) => {
      const authUser = user(req)
      const rawId = String(req.params.id)
      const soapRef = parseSoapApprovalId(rawId)
      if (soapRef) {
        const joined = await soapApproverIds(authUser)
        const actingIds = await approverIdCandidates(authUser)
        if (soapRef.module === EMPLOYEE_EXIT_MODULE) {
          const queued = (await listEmployeeExitApprovals(joined)).find(
            (row) => row.requestNo === soapRef.no,
          )
          const fallback = queued
            ? null
            : await getEmployeeExitRequestByNo(soapRef.no)
          const request = queued ?? fallback
          if (!request || (!queued && !employeeExitActingUserMayView(request, actingIds))) {
            throw portalError('Employee Exit approval was not found for this user', 404)
          }
          res.json(employeeExitToPortalRequest(request))
          return
        }
        if (soapRef.module === OVERTIME_MODULE) {
          const actingIds = await approverIdCandidates(authUser)
          const queued = (await listOvertimeApprovals(joined, 'pending')).find(
            (row) => row.requestNo === soapRef.no,
          )
          const request = queued ?? (await getOvertimeRequestByNo(soapRef.no))
          if (!request || (!queued && !overtimeActingUserMayView(request, actingIds))) {
            throw portalError('Overtime approval was not found for this user', 404)
          }
          const detail = overtimeToPortalRequest(request, authUser.userID)
          res.json(await withOvertimeSendBack(detail))
          return
        }
        if (soapRef.module === OT_PAYMENT_MODULE) {
          const queued = (await listOtPaymentApprovals(joined, 'pending')).find(
            (row) => row.paymentNo === soapRef.no,
          )
          const request = queued ?? (await getOtPaymentByNo(soapRef.no))
          if (!request || (!queued && !otPaymentActingUserMayView(request, actingIds))) {
            throw portalError('Overtime payment approval was not found for this user', 404)
          }
          const detail = otPaymentToPortalRequest(request, authUser.userID)
          res.json(await withOvertimeSendBack(detail))
          return
        }
        if (soapRef.module === OVERTIME_WORK_MODULE) {
          const actingIds = await approverIdCandidates(authUser)
          const queued = (await listOvertimeWorkApprovals(actingIds, 'pending')).find(
            (row) => row.requestNo === soapRef.no,
          )
          const request = queued ?? (await getOvertimeWorkRequest(soapRef.no))
          if (
            !request ||
            (!queued &&
              !request.steps.some((step) => actingIds.some((id) => id.toLowerCase() === step.approverUserId.toLowerCase())))
          ) {
            throw portalError('Overtime work request approval was not found for this user', 404)
          }
          const detail = overtimeWorkToPortalRequest(request, authUser.userID)
          res.json({ ...detail, approvalComment: await approvalCommentLimits() })
          return
        }
        if (soapRef.module === PROFILE_CHANGE_MODULE) {
          const queued = (await listProfileChangeApprovals(joined, 'pending')).find(
            (row) => row.requestNo === soapRef.no,
          )
          const request = queued ?? (await getProfileChangeByNo(soapRef.no))
          if (!request || (!queued && !profileChangeActingUserMayView(request, actingIds))) {
            throw portalError('Profile change approval was not found for this user', 404)
          }
          const detail = profileChangeToPortalRequest(request, authUser.userID)
          res.json({ ...detail, approvalComment: await approvalCommentLimits() })
          return
        }
        const letter = (await listHrServiceLetterApprovals(joined)).find(
          (row) => row.requestNo === soapRef.no,
        )
        if (!letter) throw portalError('HR letter approval was not found for this user', 404)
        res.json(hrLetterToPortalRequest(letter, authUser.userID))
        return
      }

      const { requestId, module, no, entryRows } = await resolveApprovalReference(rawId, authUser)
      const entry = newestApprovalEntry(entryRows)
      if (!entry) throw portalError('Approval entry not found', 404)

      const queueItem = approvalQueueItem(entry)
      const allDocumentEntries = await fetchAllApprovalEntriesForDocument(no, entry)
      const timelineEntries = allDocumentEntries.length
        ? allDocumentEntries
        : selectApprovalWorkflowEntries(entryRows, entry)
      const approvalSteps = mapApprovalStepsWithSequence(timelineEntries)
      const documentOutcome = documentOutcomeFromApprovalEntries(timelineEntries)
      const source =
        module === 'leave'
          ? await resolveLeaveRequestDetail(requestId, authUser, {
              allowMissingSource: true,
              approvalEntries: timelineEntries,
              forApproval: true,
            })
          : await requestDetail(requestId, authUser, { forApproval: true }).catch(() => null)
      const resolvedStatus =
        documentOutcome === 'Rejected' || source?.status === 'Rejected'
          ? 'Rejected'
          : documentOutcome || source?.status || queueItem.status
      const approvalComment = await approvalCommentLimits()
      if (source) {
        res.json({
          ...source,
          status: resolvedStatus,
          approvalComment,
          payload: { ...(source.payload as Record<string, unknown> | undefined), sendBackSupported: sendBackSupported(module) },
          makerEmployeeNo: queueItem.makerEmployeeNo || source.makerEmployeeNo,
          makerName: queueItem.makerName || source.makerName,
          submittedAt: queueItem.submittedAt || source.submittedAt,
          approvalSteps:
            approvalSteps.length >= (source.approvalSteps?.length ?? 0)
              ? approvalSteps
              : source.approvalSteps?.length
                ? source.approvalSteps
                : approvalSteps,
        })
        return
      }

      // Approval entries outlive some source documents in BC. The checker must
      // still be able to review the audit record and action an open entry.
      res.json({
        id: requestId,
        requestNo: no,
        requestType: module,
        title: queueItem.title || `${module} approval`,
        status: resolvedStatus,
        approvalComment,
        makerEmployeeNo: queueItem.makerEmployeeNo,
        makerName: queueItem.makerName,
        departmentCode: '',
        departmentName: '',
        responsibleCenter: '',
        amount: queueItem.amount,
        sourceDocument: { documentNo: no, erpEntity: queueItem.title },
        createdAt: queueItem.submittedAt,
        submittedAt: queueItem.submittedAt,
        approverEmployeeNo: queueItem.approverEmployeeNo,
        approverName: queueItem.approverEmployeeNo,
        auditTrail: [],
        approvalSteps,
        attachments: [],
        payload: {
          sourceDocumentAvailable: false,
          documentType: text(entry, ['DocumentType', 'Document_Type']),
          senderId: text(entry, ['SenderID', 'UserID']),
          approverId: text(entry, ['ApproverID']),
          approvalEntryNo: text(entry, ['EntryNo', 'Entry_No']),
          sequenceNo: text(entry, ['SequenceNo', 'Sequence_No']),
          dueDate: text(entry, ['DueDate']),
          currencyCode: text(entry, ['CurrencyCode', 'Currency_Code']),
          lines: [],
        },
      })
    }),
  )

  router.post(
    '/approvals/:id/decide',
    safe(async (req, res) => {
      const authUser = user(req)
      const rawId = String(req.params.id)
      const soapRef = parseSoapApprovalId(rawId)
      // HR letters and Employee Exit keep their remarks elsewhere: one line, as before.
      const { decision, comment, soapComment } = parseApprovalDecision(
        req.body?.decision,
        req.body?.comment ?? req.body?.comments,
        !soapRef && (await bcTakesLongApprovalComments()),
      )
      if (soapRef && decision === 'Returned' && (soapRef.module === OVERTIME_MODULE || soapRef.module === OT_PAYMENT_MODULE)) {
        // BC 1.0.3.654: Send Back for Correction on overtime (Stage 1 request, Stage 2 payment request).
        const joined = await soapApproverIds(authUser)
        if (soapRef.module === OVERTIME_MODULE) {
          await sendBackOvertimeApproval({ approverUserIds: joined, requestNo: soapRef.no, remarks: comment })
        } else {
          await sendBackOtPaymentApproval({ approverUserIds: joined, paymentNo: soapRef.no, remarks: comment })
        }
        forgetNotifications(authUser)
        res.json({ id: `${soapRef.module}-${soapRef.no}`, requestNo: soapRef.no, status: decision })
        return
      }
      if (soapRef) {
        if (decision === 'Returned') {
          throw portalError(
            'Return for correction is not supported for this request type.',
            422,
            'RETURN_NOT_SUPPORTED',
          )
        }
        const joined = await soapApproverIds(authUser)
        if (soapRef.module === EMPLOYEE_EXIT_MODULE) {
          await decideEmployeeExitApproval({
            approverUserId: joined,
            id: soapRef.no,
            approve: decision === 'Approved',
            remarks: comment,
          })
        } else if (soapRef.module === OVERTIME_MODULE) {
          await decideOvertimeApproval({
            approverUserIds: joined,
            requestNo: soapRef.no,
            approve: decision === 'Approved',
            remarks: comment,
          })
          forgetNotifications(authUser)
        } else if (soapRef.module === OT_PAYMENT_MODULE) {
          await decideOtPaymentApproval({
            approverUserIds: joined,
            paymentNo: soapRef.no,
            approve: decision === 'Approved',
            remarks: comment,
          })
          forgetNotifications(authUser)
        } else if (soapRef.module === OVERTIME_WORK_MODULE) {
          await decideOvertimeWorkApproval({
            requestNo: soapRef.no,
            actingUserIds: await approverIdCandidates(authUser),
            isApprove: decision === 'Approved',
            comments: comment,
          })
          forgetNotifications(authUser)
        } else if (soapRef.module === PROFILE_CHANGE_MODULE) {
          await decideProfileChange({
            approverUserIds: joined,
            requestNo: soapRef.no,
            approve: decision === 'Approved',
            remarks: comment,
          })
          forgetNotifications(authUser)
        } else {
          await decideHrServiceLetterApproval({
            approverUserId: joined,
            id: soapRef.no,
            approve: decision === 'Approved',
            remarks: comment,
          })
        }
        res.json({ id: `${soapRef.module}-${soapRef.no}`, requestNo: soapRef.no, status: decision })
        return
      }

      const { requestId, module, no, entryRows } = await resolveApprovalReference(rawId, authUser)
      if (decision === 'Returned' && !sendBackSupported(module)) {
        throw portalError(
          'Send Back for Correction is not available for this request type. Reject it with a reason instead.',
          422,
          'RETURN_NOT_SUPPORTED',
        )
      }
      // resolveApprovalReference already limits rows to identities belonging to
      // this authenticated employee. Pick the newest exact Open entry instead
      // of letting OData `$top=1` select an arbitrary historical workflow run.
      const entry = newestApprovalEntry(
        entryRows.filter((candidate) => approvalEntryStatus(candidate) === 'Open'),
      )
      if (!entry) throw portalError('Open approval entry not found', 404)

      // Approve/reject as the User Setup identity BC recorded on the entry. The
      // entry was fetched only after that User ID was tied to this employee.
      const entryApproverId = text(entry, ['ApproverID']) || authUser.userID
      // The lines as they were sent back, to show the requester's corrections on resubmission.
      const sentBackLines =
        decision === 'Returned'
          ? await documentLinesForCorrection(module, no, authUser).catch(() => null)
          : null
      const decisionRequest = approvalDecisionSoapRequest(module, {
        entryNo: text(entry, ['EntryNo', 'Entry_No']),
        docNo: no,
        userID: entryApproverId,
        isApprove: decision === 'Approved',
        comments: soapComment,
      })
      const result = await callSoapMethod(decisionRequest.method, decisionRequest.params)
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError(`Business Central did not mark ${no} as ${decision.toLowerCase()}`, 502)
      }
      forgetNotifications(authUser)
      if (sentBackLines) {
        try {
          rememberSentBackLines(module, no, Number(text(entry, ['EntryNo', 'Entry_No'])) || 0, sentBackLines)
        } catch (error) {
          console.warn(`Could not keep the sent-back lines of ${no}`, error)
        }
      }
      // The source document can stop being readable through the pending-approval
      // query immediately after BC records the decision. Return an explicit
      // decision result instead of a partial PortalRequest; caching that partial
      // object caused the approval detail page to crash to a blank screen.
      res.json({ id: requestId, requestNo: no, status: decision })
    }),
  )

  router.get(
    '/approvals/count/:type/:status',
    safe(async (req, res) => {
      const authUser = user(req)
      const clause = approverIdFilterClause(await approverIdCandidates(authUser))
      const status = String(req.params.status)
      const [rows, soapQueue] = await Promise.all([
        fetchOData('QyApprovalEntry', {
          $filter: `Status eq '${odataString(status)}' and ${clause}`,
          $top: 1000,
        }) as Promise<ODataRecord[] | null>,
        soapApprovalQueues(authUser),
      ])
      const liveRows = await filterApprovalEntriesWithExistingSource(
        (Array.isArray(rows) ? rows : []).filter((row) => !isEmployeeExitApprovalEntry(row)),
      )
      const soapCount = status === 'Open' ? soapQueue.queueItems.length : 0
      res.json({ totalAll: liveRows.length + soapCount, isNotified: authUser.isNotified })
    }),
  )

  router.get(
    '/dashboard/summary',
    safe(async (req, res) => {
      const authUser = user(req)
      const approverClause = approverIdFilterClause(await approverIdCandidates(authUser))
      const approvalFilter = (status: string) => `Status eq '${status}' and ${approverClause}`
      const countLiveApprovalEntries = async (status: string) => {
        const rows = (await fetchOData('QyApprovalEntry', {
          $filter: approvalFilter(status),
          $top: 1000,
        })) as ODataRecord[] | null
        const liveRows = await filterApprovalEntriesWithExistingSource(
          (Array.isArray(rows) ? rows : []).filter((row) => !isEmployeeExitApprovalEntry(row)),
        )
        return liveRows.length
      }
      // Sources that failed: shown on the dashboard instead of silently counting 0.
      const warnings: string[] = []
      let overtimeBcRead = true
      const listModules: SupportedFrontendModule[] = [
        'imprest',
        'imprestSurrender',
        'staffClaim',
        'pettyCash',
        'purchaseRequisition',
        'storeRequisition',
      ]
      const [
        pendingApprovals,
        decidedQueues,
        leaveApplications,
        leaveRowsRaw,
        moduleRows,
        overtimeRows,
        overtimeWorkRows,
        soapQueue,
      ] = await Promise.all([
        countLiveApprovalEntries('Open'),
        // The same documents as Approved / Rejected Documents (one per document, newest round).
        decidedApprovalQueues(authUser),
        fetchODataCount('QyHRLeaveApplications', {
          $filter: `UserID eq '${odataString(authUser.userID)}'`,
        }),
        fetchOData('QyHRLeaveApplications', {
          $filter: `UserID eq '${odataString(authUser.userID)}'`,
          $top: 50,
        }).catch(() => [] as ODataRecord[]),
        Promise.all(listModules.map((module) => mappedModuleRows(module, authUser))),
        listOvertimeRequests(authUser.employeeNo).catch((error: unknown) => {
          overtimeBcRead = false
          warnings.push(
            `Overtime requests could not be loaded from Business Central: ${error instanceof Error ? error.message : String(error)}`,
          )
          return []
        }),
        listOvertimeWorkRequests(authUser.employeeNo).catch(() => []),
        soapApprovalQueues(authUser),
      ])
      const [imprest, surrender, claims, pettyCash, purchase, store] = moduleRows
      const leaveRecent = (Array.isArray(leaveRowsRaw) ? leaveRowsRaw : []).map((row) => {
        const mapped = mapRequest(row, 'leave')
        return {
          ...mapped,
          status: resolveLeaveStatus(row),
          createdAt: mapped.createdAt || mapped.submittedAt || new Date().toISOString(),
        }
      })
      const overtimeRecent = overtimeRows.map((row) => {
        const portal = overtimeToPortalRequest(row)
        return {
          ...portal,
          createdAt: portal.createdAt || portal.submittedAt || new Date().toISOString(),
        }
      })
      // The portal keeps a local copy of each BC Stage 1 request (same OTR number). BC's row carries the
      // live status and amount, so the copy is listed only when BC has no such request.
      const bcOvertimeNos = new Set(overtimeRows.map((row) => row.requestNo.trim().toUpperCase()))
      // A copy of a BC request that BC no longer has (deleted in BC) is not shown either.
      const portalOnlyWorkRows = overtimeWorkRows.filter(
        (row) => !bcOvertimeNos.has(row.requestNo.trim().toUpperCase()) && !(overtimeBcRead && row.bcStage1),
      )
      const overtimeWorkRecent = portalOnlyWorkRows.map((row) => overtimeWorkToPortalRequest(row))
      const allMine = [...moduleRows.flat(), ...leaveRecent, ...overtimeRecent, ...overtimeWorkRecent].toSorted(
        (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
      )
      const recentActivity = allMine.slice(0, 12)
      const openRequests = allMine.filter((row) =>
        ['Draft', 'Pending Approval', 'Returned'].includes(row.status),
      ).length
      const overtimeRequests = overtimeRows.length + portalOnlyWorkRows.length
      // Medical Claims are Staff Claim documents in BC (BC 1.0.3.648 Is Medical Claim): counted on their own card,
      // as the Staff Claims page does not list them (UAT 16 Nov 2026).
      const medicalClaimRows = claims.filter(
        (row) =>
          isMedicalClaimHeader(((row as { payload?: unknown }).payload ?? {}) as ODataRecord) ||
          /medical/i.test(String((row as { title?: unknown }).title ?? '')),
      )
      const staffOnlyClaimCount = claims.length - medicalClaimRows.length
      const documentsByModule = [
        { key: 'leave', label: 'Leave', count: leaveApplications },
        { key: 'overtime', label: 'Overtime', count: overtimeRequests },
        { key: 'staffClaim', label: 'Staff Claims', count: staffOnlyClaimCount },
        { key: 'medicalClaim', label: 'Medical Claims', count: medicalClaimRows.length },
        { key: 'imprest', label: 'Advance Request', count: imprest.length },
        { key: 'imprestSurrender', label: 'Advance Settlement', count: surrender.length },
        { key: 'pettyCash', label: 'Petty Cash', count: pettyCash.length },
        { key: 'storeRequisition', label: 'Store Req', count: store.length },
        { key: 'purchaseRequisition', label: 'Local Purchase', count: purchase.length },
      ]
      const statusBuckets = new Map<string, number>()
      for (const row of allMine) {
        const bucket = dashboardWorkflowBucket(row.status)
        statusBuckets.set(bucket, (statusBuckets.get(bucket) ?? 0) + 1)
      }
      const workflowStatus = (['Posted', 'Pending', 'Draft', 'Returned', 'Rejected'] as const).map((label) => ({
        label,
        count: statusBuckets.get(label) ?? 0,
      }))
      // Stock Power BI KPIs are for Store Managers only (job title or BC warehouse role).
      const storeRoles = await storeUserRoles(authUser).catch(() => ({ manager: false, keeper: false }))
      const stockAvailability = storeRoles.manager
        ? await buildDashboardStockAvailability()
        : undefined
      let dashboardLeaveBalance = authUser.leaveBalance
      if (!(Number.isFinite(dashboardLeaveBalance) && dashboardLeaveBalance > 0)) {
        try {
          const soap = await callSoapMethod('FnGetEmployeeLeaveBalances', {
            employeeNo: authUser.employeeNo,
          })
          const parsed = parseEmployeeLeaveBalancesReturn(soap.returnValue)
          dashboardLeaveBalance =
            parsed.employeeEarnedLeaveDays ?? parsed.annualLeaveBalance ?? dashboardLeaveBalance
        } catch {
          // keep session leaveBalance when SOAP is unreachable
        }
      }
      res.json({
        pendingApprovals: pendingApprovals + soapQueue.queueItems.length,
        approvedDocuments: decidedQueues.approved.length,
        rejectedDocuments: decidedQueues.rejected.length,
        leaveApplications,
        staffClaims: staffOnlyClaimCount,
        medicalClaims: medicalClaimRows.length,
        imprestRequisitions: imprest.length,
        imprestSurrenders: surrender.length,
        pettyCash: pettyCash.length,
        purchaseRequisitions: purchase.length,
        storeRequisitions: store.length,
        overtimeRequests,
        leaveBalance: dashboardLeaveBalance,
        openRequests,
        unresolved: openRequests,
        recentActivity,
        documentsByModule,
        workflowStatus,
        ...(stockAvailability ? { stockAvailability } : {}),
        ...(warnings.length ? { warnings } : {}),
      })
    }),
  )

  /** What is waiting for the signed-in user: the bell in the top bar and the dashboard banners. */
  router.get(
    '/notifications',
    safe(async (req, res) => {
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(await portalNotifications(user(req)))
    }),
  )

  router.post(
    '/claims/validate-hospital-category',
    safe(async (req, res) => {
      const authUser = user(req)
      const medicalAmount = Number(req.body?.medicalAmount ?? 0)
      const hospitalCategory = hospitalCategoryCode(req.body?.hospitalCategory)
      const patient = req.body?.patient
      const dependant = String(req.body?.dependant ?? '').trim()
      const patientCode = isDependantMedicalPatient(patient) ? 2 : 1
      // Local fallback: 80% of receipt (hospital category is classification only).
      const policy = localMedicalRefundAmounts(hospitalCategory, medicalAmount)
      let amountToRefund = policy.amountToRefund
      let coveragePercent = policy.coveragePercent
      let availableBalance: number | null = null
      let remainingBalance: number | null = null
      let employeeContribution: number | null = null
      let budgetCapped = false
      let usedBcPolicy = false

      // BC 1.0.3.631+: min(80% of receipt, remaining Self/Dependant budget).
      try {
        const result = await callSoapMethod('FetchMedicalClaimAmountPolicy', {
          employeeNo: authUser.employeeNo,
          medicalAmount,
          hospitalCategory,
          patient: patientCode,
          dependant: patientCode === 2 ? dependant : '',
        })
        const parsed = parseSoapJson(result.returnValue)
        const soapRefund = Number(
          parsed.AmountToRefund ?? parsed.amountToRefund ?? parsed.Amount ?? parsed.amount ?? 0,
        )
        if (Number.isFinite(soapRefund) && soapRefund >= 0 && medicalAmount > 0) {
          amountToRefund = Math.round(soapRefund * 100) / 100
          usedBcPolicy = true
          availableBalance = Number(parsed.AvailableBalance ?? parsed.availableBalance)
          if (!Number.isFinite(availableBalance as number)) availableBalance = null
          remainingBalance = Number(parsed.RemainingBalance ?? parsed.remainingBalance)
          if (!Number.isFinite(remainingBalance as number)) remainingBalance = null
          employeeContribution = Number(parsed.EmployeeContribution ?? parsed.employeeContribution)
          if (!Number.isFinite(employeeContribution as number)) {
            employeeContribution = Math.round((medicalAmount - amountToRefund) * 100) / 100
          }
          if (availableBalance != null && availableBalance >= 0) {
            budgetCapped = amountToRefund < policy.amountToRefund - 0.0001
          }
          coveragePercent =
            medicalClaimCoveragePercent(medicalAmount, amountToRefund, 0) || coveragePercent
        }
      } catch {
        usedBcPolicy = false
      }

      if (!usedBcPolicy) {
        try {
          const result = await callSoapMethod('FetchMedicalClaimAmount', {
            medicalAmount,
            hospitalCategory,
          })
          const parsed = parseSoapJson(result.returnValue)
          const soapRefund = Number(
            parsed.AmountToRefund ?? parsed.amountToRefund ?? parsed.Amount ?? parsed.amount ?? 0,
          )
          if (soapRefund > 0) {
            amountToRefund = Math.min(soapRefund, policy.amountToRefund)
            coveragePercent =
              medicalClaimCoveragePercent(medicalAmount, amountToRefund, 0) || coveragePercent
          }
        } catch {
          // Local 80% already applied.
        }
        let balances: EmployeeMedicalBalances | null = null
        try {
          const soapResult = await callSoapMethod('FnGetEmployeeMedicalBalances', {
            employeeNo: authUser.employeeNo,
          })
          balances = parseEmployeeMedicalBalancesReturn(soapResult.returnValue)
        } catch {
          balances = null
        }
        const capped = applyMedicalBudgetCap(amountToRefund, patient, balances)
        amountToRefund = capped.amountToRefund
        availableBalance = capped.availableBalance
        budgetCapped = capped.capped
        employeeContribution = Math.round((medicalAmount - amountToRefund) * 100) / 100
      }

      if (medicalAmount > 0 && amountToRefund > 0) {
        coveragePercent = medicalClaimCoveragePercent(medicalAmount, amountToRefund, 0) || coveragePercent
      }
      res.json({
        Amount: amountToRefund,
        amount: amountToRefund,
        AmountToRefund: amountToRefund,
        amountToRefund,
        coveragePercent,
        CoveragePercent: coveragePercent,
        availableBalance,
        RemainingBalance: remainingBalance,
        remainingBalance,
        EmployeeContribution: employeeContribution,
        employeeContribution,
        budgetCapped,
        policyCoveragePercent: MEDICAL_CLAIM_COMPANY_COVERAGE_PERCENT,
        usedBcPolicy,
      })
    }),
  )

  router.post(
    '/imprest/fetch-line-amount',
    safe(async (req, res) => {
      let result
      try {
        result = await callSoapMethod('FetchImprestLineAmount', {
          headerNo: String(req.body?.headerNo ?? ''),
          noOfDays: Number(req.body?.noOfDays ?? 0),
          advanceType: String(req.body?.advanceType ?? ''),
          destinationCode: String(req.body?.destinationCode ?? req.body?.destination ?? ''),
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (/please enter daily rate/i.test(message)) {
          res.json({ amount: 0, dailyRate: 0, requiresManualRate: true })
          return
        }
        throw error
      }
      const noOfDays = Number(req.body?.noOfDays ?? 0)
      const amount = Number(result.returnValue ?? 0)
      if (!Number.isFinite(amount) || amount <= 0) {
        // Missing/manual Job Grade rate is editable, not a blocking portal error.
        res.json({ amount: 0, dailyRate: 0, requiresManualRate: true })
        return
      }
      const dailyRate =
        noOfDays > 0 ? Math.round((amount / noOfDays) * 100) / 100 : 0
      res.json({ amount, dailyRate, requiresManualRate: false })
    }),
  )

  /** BC 1.0.3.630/643 — ESSP purpose dropdown by employee division (Finance Advance Request). */
  router.get(
    '/advance-payment/context',
    safe(async (req, res) => {
      const authUser = user(req)
      const employeeNo = String(req.query.employeeNo ?? authUser.employeeNo ?? '').trim()
      if (!employeeNo) {
        throw portalError('Employee number is required for Advance Request purpose context.', 422)
      }
      const result = await callSoapMethod('PortalAdvancePaymentContext', { employeeNo })
      res.json(parseSoapJson(result.returnValue))
    }),
  )

  /** BC 1.0.3.668 — active Jobs for Advance Request "project related" picker (any signed-in employee). */
  router.get(
    '/advance/projects',
    safe(async (_req, res) => {
      const result = await callSoapMethod('PortalLprProjects', {})
      const projects = parseSoapJson(result.returnValue).projects
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ projects: Array.isArray(projects) ? projects : [] })
    }),
  )

  /** BC 1.0.3.652 — ESSP Staff Salary Advance: employee facts and policy limits for the form and its checks. */
  router.get(
    '/salary-advance/context',
    safe(async (req, res) => {
      const authUser = user(req)
      const docNo = String(req.query.docNo ?? '').trim().toUpperCase()
      if (docNo) await requireOwnedPortalRequest(`salaryAdvance-${docNo}`, authUser)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(await getSalaryAdvanceContext(authUser, docNo))
    }),
  )

  /** BC 1.0.3.653 — the requester confirms receipt of the paid advance; settlement is allowed only after it. */
  router.post(
    '/advance-payment/:no/confirm-receipt',
    safe(async (req, res) => {
      const authUser = user(req)
      const advanceNo = String(req.params.no ?? '').trim().toUpperCase()
      if (!advanceNo) throw portalError('Advance number is required.', 422)
      await requireOwnedPortalRequest(`imprest-${advanceNo}`, authUser)
      res.json(
        await confirmAdvanceReceipt(authUser.employeeNo, advanceNo, String(req.body?.remarks ?? '')),
      )
    }),
  )

  /** BC 1.0.3.731 — Step 5: Payables creates a Normal Payment Voucher linked to an approved Advance Request. */
  router.post(
    '/advance-payment/:no/create-pv',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canPreparePv) {
        throw portalError('Only Accounts Payable / Finance Officers can create a Payment Voucher from an approved Advance.', 403)
      }
      const advanceNo = String(req.params.no ?? '').trim().toUpperCase()
      if (!advanceNo) throw portalError('Advance number is required.', 422)
      try {
        res.json(await createPvFromAdvance(advanceNo, authUser.userID))
      } catch (error) {
        if (soapMethodMissing(error, 'PortalAdvanceCreatePv')) {
          throw portalError(
            'Creating a Payment Voucher from an Advance requires Business Central 1.0.3.731 (PortalAdvanceCreatePv).',
            501,
            'BC_731_REQUIRED',
          )
        }
        throw error
      }
    }),
  )

  /** BC 1.0.3.636 / 1.0.3.728 — Advance Settlement (Surrender): settleable advances + V2 workflow context. */
  router.get(
    '/advance-settlement/context',
    safe(async (req, res) => {
      const authUser = user(req)
      let employeeNo = String(authUser.employeeNo ?? '').trim()
      const surrenderNo = String(req.query.surrenderNo ?? '').trim()
      if (surrenderNo) {
        const access = await paymentControlAccessFor(authUser)
        if (!access.isFinanceReviewer && !access.canActAsExec) {
          await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, authUser)
        } else {
          const spec = findFrontendModuleSpec('imprestSurrender')
          const row = spec ? await getPortalModuleDocument(spec, authUser, surrenderNo, false).catch(() => null) : null
          const docEmp = row ? String(row.EmployeeNo || row.PFNo || '').trim() : ''
          if (docEmp) employeeNo = docEmp
        }
      }
      if (!employeeNo) {
        throw portalError('Employee number is required for Advance Settlement context.', 422)
      }
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(await getAdvanceSettlementContext(employeeNo, surrenderNo))
    }),
  )

  /** BC 1.0.3.728 — Review Queue for OD / Logistics, Checkers, FD, and COO to inspect settlements across employees. */
  router.get(
    '/advance-settlement/queue',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer && !access.canActAsExec && !authUser.canApprove) {
        throw portalError('Only authorized reviewers, OD / Logistics, Finance, or Executives can open the Settlement Review Queue.', 403)
      }
      const rows = (await fetchOData('QyImprestSurrenderHeader', { $top: 100 }).catch(() => [])) as ODataRecord[]
      const items = (Array.isArray(rows) ? rows : [])
        .map((row) => ({
          no: String(row.No || row.SurrenderDocNo || '').trim(),
          employeeNo: String(row.EmployeeNo || row.PFNo || '').trim(),
          employeeName: String(row.EmployeeName || row.Payee || row.EmployeeNo || 'Employee').trim(),
          imprestIssueDocNo: String(row.ImprestIssueDocNo || '').trim(),
          status: String(row.Status || row.ApprovalStatus || 'Draft').trim(),
          flowStage: String(row.FlowStage || row.ABHFlowStage || '').trim(),
          date: String(row.Date || row.SurrenderDate || row.SystemCreatedAt || '').slice(0, 10),
          totalAmount: Number(row.TotalAmount || row.Amount || row.ImprestAmount || 0),
          actualSpent: Number(row.ActualSpent || row.TotalActualSpent || 0),
        }))
        .filter((r) => Boolean(r.no))
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ items })
    }),
  )

  /** BC 1.0.3.669 — Option 1 / Option 2 settlement with its amounts and receipt no. (total = the advance). */
  router.post(
    '/advance-settlement/option',
    safe(async (req, res) => {
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, user(req))
      const settlementOption = String(req.body?.settlementOption ?? '') === 'option2' ? 'option2' : 'option1'
      const receiptedAmount = Number(req.body?.receiptedAmount)
      const nonReceiptedAmount = settlementOption === 'option2' ? Number(req.body?.nonReceiptedAmount) : 0
      const rawReceiptNo = String(req.body?.receiptNo ?? '').trim()
      if (!(Number.isFinite(receiptedAmount) && receiptedAmount > 0)) {
        throw portalError('Enter the expense amount with receipt.', 422)
      }
      if (settlementOption === 'option2' && !(Number.isFinite(nonReceiptedAmount) && nonReceiptedAmount > 0)) {
        throw portalError('Option 2: enter the expense amount without receipt, or choose Option 1.', 422)
      }
      const existingReceipts = rawReceiptNo
        ? []
        : (await getAdvanceSettlementContext(user(req).employeeNo, surrenderNo).catch(() => null))?.receipts ?? []
      const receiptNo = rawReceiptNo || String(existingReceipts[0]?.receiptNo ?? '').trim() || 'PER-RECEIPT'
      res.json(
        await saveAdvanceSettlementOption({ surrenderNo, settlementOption, receiptedAmount, nonReceiptedAmount, receiptNo }),
      )
    }),
  )

  router.post(
    '/advance-settlement/save',
    safe(async (req, res) => {
      const surrenderNo = String(req.body?.surrenderNo ?? req.body?.docNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, user(req))
      const refundSettlementOption =
        String(req.body?.refundSettlementOption ?? '').toLowerCase() === 'paylater' ? 'payLater' : 'payNow'
      const pendingRepaymentAmount =
        req.body?.pendingRepaymentAmount !== undefined ? Number(req.body.pendingRepaymentAmount) : undefined
      if (
        refundSettlementOption === 'payLater' &&
        pendingRepaymentAmount !== undefined &&
        Number.isFinite(pendingRepaymentAmount) &&
        pendingRepaymentAmount > 5000
      ) {
        throw portalError(
          `Remaining balance (ETB ${pendingRepaymentAmount.toLocaleString()}) exceeds ETB 5,000.00. Pay later is disabled — record remaining expenses or complete full repayment before submitting.`,
          422,
        )
      }
      res.json(
        await saveAdvanceSettlementDetails({
          surrenderNo,
          refundDateText: String(req.body?.refundDateText ?? req.body?.refundDate ?? '').trim(),
          refundPaymentReference: String(
            req.body?.refundPaymentReference ?? req.body?.refundReference ?? '',
          ).trim(),
          additionalClaimJustification: String(
            req.body?.additionalClaimJustification ?? req.body?.claimJustification ?? '',
          ).trim(),
          declarationConfirmed: ['true', '1', 'yes'].includes(
            String(req.body?.declarationConfirmed ?? req.body?.agreed ?? '').trim().toLowerCase(),
          ),
          settlementRemarks: String(req.body?.settlementRemarks ?? req.body?.remarks ?? '').trim(),
          refundSettlementOption,
          pendingRepaymentAmount,
        }),
      )
    }),
  )

  /**
   * Add an expense entry (BC 1.0.3.636), or — with `entryNo` or a receipt / reference no. — create or change one through
   * BC 1.0.3.663 (PortalAdvanceSettlementSaveExpense).
   */
  router.post(
    '/advance-settlement/expenses',
    safe(async (req, res) => {
      const surrenderNo = String(req.body?.surrenderNo ?? req.body?.docNo ?? '').trim()
      const entryNo = Math.max(0, Math.trunc(Number(req.body?.entryNo ?? req.body?.lineNo ?? 0) || 0))
      const expenseCategory = String(req.body?.expenseCategory ?? req.body?.category ?? '').trim() || 'EXPENSE'
      const expenseDescription = String(
        req.body?.expenseDescription ?? req.body?.description ?? '',
      ).trim()
      const expenseAmount = Number(req.body?.expenseAmount ?? req.body?.amount ?? 0)
      const referenceNo = String(req.body?.referenceNo ?? '').trim().slice(0, 50)
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      if (expenseDescription.length < 3) {
        throw portalError('Enter the expense purpose (at least 3 characters).', 422)
      }
      if (!Number.isFinite(expenseAmount) || expenseAmount < 0 || (!entryNo && expenseAmount <= 0)) {
        throw portalError('Enter an expense amount greater than zero.', 422)
      }
      await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, user(req))
      const lineNo =
        entryNo || referenceNo
          ? await saveAdvanceSettlementExpense({
              surrenderNo,
              entryNo,
              expenseCategory,
              expenseDescription: expenseDescription.slice(0, 250),
              expenseAmount,
              referenceNo,
            }).catch((error) => {
              if (soapMethodMissing(error, 'PortalAdvanceSettlementSaveExpense')) {
                throw portalError(
                  'Changing an expense entry or saving its receipt / reference number needs Business Central 1.0.3.663.',
                  501,
                  'BC_663_REQUIRED',
                )
              }
              throw error
            })
          : await addAdvanceSettlementExpense({
              surrenderNo,
              expenseCategory,
              expenseDescription,
              expenseAmount,
            })
      res.json({ lineNo, entryNo: lineNo, surrenderNo })
    }),
  )

  /** BC 1.0.3.663 — remove an expense entry the employee added to a draft settlement. */
  router.delete(
    '/advance-settlement/expenses/:entryNo',
    safe(async (req, res) => {
      const surrenderNo = String(req.query.surrenderNo ?? '').trim()
      const entryNo = Math.trunc(Number(req.params.entryNo ?? 0) || 0)
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      if (entryNo <= 0) throw portalError('Expense entry number is required.', 422)
      await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, user(req))
      await deleteAdvanceSettlementExpense(surrenderNo, entryNo).catch((error) => {
        if (soapMethodMissing(error, 'PortalAdvanceSettlementDeleteExpense')) {
          throw portalError('Removing an expense entry needs Business Central 1.0.3.663.', 501, 'BC_663_REQUIRED')
        }
        throw error
      })
      res.json({ ok: true, entryNo, surrenderNo })
    }),
  )

  /** Finance Payables Training (19-12-2025) §2a — Return settlement to originating requester with mandatory comment. */
  router.post(
    '/advance-settlement/return',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer) {
        throw portalError('Only Finance / Payables or an authorized reviewer can return a settlement for correction.', 403)
      }
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      const comment = String(req.body?.comment ?? req.body?.reason ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      if (comment.length < 3) {
        throw portalError('Specify the reason for returning this settlement (at least 3 characters).', 422)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      res.json(
        await returnAdvanceSettlementForCorrection({
          surrenderNo,
          comment,
          actorUserId: authUser.userID,
          actorName,
        }),
      )
    }),
  )

  /** Finance Payables Training (19-12-2025) §2b — Receipt-by-Receipt details & 3% WHT (>20k Goods / >10k Services). */
  router.get(
    '/advance-settlement/receipts',
    safe(async (req, res) => {
      const authUser = user(req)
      const surrenderNo = String(req.query.surrenderNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer) {
        await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, authUser)
      }
      const receipts = listStoredSettlementReceipts(surrenderNo)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        surrenderNo,
        receipts,
        whtSummary: summarizeReceiptWithholding(receipts),
      })
    }),
  )

  router.post(
    '/advance-settlement/receipts',
    safe(async (req, res) => {
      const authUser = user(req)
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer) {
        await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, authUser)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const result = await saveAdvanceSettlementReceipt({
        id: req.body?.id ? String(req.body.id) : undefined,
        entryNo: req.body?.entryNo !== undefined ? Number(req.body.entryNo) : undefined,
        surrenderNo,
        receiptNo: String(req.body?.receiptNo ?? '').trim(),
        receiptDate: String(req.body?.receiptDate ?? '').trim(),
        vendorName: String(req.body?.vendorName ?? '').trim(),
        vendorTin: String(req.body?.vendorTin ?? '').trim(),
        receiptType: req.body?.receiptType,
        vatPercent: req.body?.vatPercent !== undefined ? Number(req.body.vatPercent) : undefined,
        transactionType: req.body?.transactionType,
        description: String(req.body?.description ?? '').trim(),
        grossAmount: Number(req.body?.grossAmount ?? 0),
        taxRemark: req.body?.taxRemark ? String(req.body.taxRemark).trim() : undefined,
        verifiedByFinance: access.isPayables ? Boolean(req.body?.verifiedByFinance) : false,
        verifiedBy: access.isPayables ? actorName : undefined,
        recordedBy: actorName,
      })
      res.json({ ok: true, surrenderNo, ...result })
    }),
  )

  router.delete(
    '/advance-settlement/receipts/:surrenderNo/:receiptId',
    safe(async (req, res) => {
      const authUser = user(req)
      const surrenderNo = String(req.params.surrenderNo ?? '').trim()
      const receiptId = String(req.params.receiptId ?? '').trim()
      if (!surrenderNo || !receiptId) throw portalError('Settlement and receipt IDs are required.', 422)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer) {
        await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, authUser)
      }
      const result = await removeAdvanceSettlementReceipt(surrenderNo, receiptId)
      res.json({ ok: true, surrenderNo, ...result })
    }),
  )

  /** BC 1.0.3.728 — Step 1 -> 2: Initiator submits multi-receipt draft to OD / Logistics Officer. */
  router.post(
    '/advance-settlement/submit-to-od',
    safe(async (req, res) => {
      const authUser = user(req)
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, authUser)
      res.json(await submitSettlementToOd(surrenderNo, authUser.userID))
    }),
  )

  /** BC 1.0.3.728 — Step 2 -> 4: OD / Logistics sends validated tax & Per Diem summary back to Initiator. */
  router.post(
    '/advance-settlement/od-send-summary',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer && !access.canActAsExec) {
        throw portalError('Only OD / Logistics Officer or an authorized Finance reviewer can send the summary for confirmation.', 403)
      }
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      res.json(await sendSettlementSummaryFromOd(surrenderNo, authUser.userID))
    }),
  )

  /** BC 1.0.3.728 — Step 4 -> 5: Initiator confirms OD's summary before Ops Mgr / Div Dir / Finance Mgr / FD / COO approvals. */
  router.post(
    '/advance-settlement/confirm-summary',
    safe(async (req, res) => {
      const authUser = user(req)
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, authUser)
      res.json(await confirmSettlementSummaryByInitiator(surrenderNo, authUser.userID))
    }),
  )

  /** BC 1.0.3.728 — Step 5/6/7: Checker (Ops Mgr -> Div Dir -> Finance Mgr -> FD -> COO Per Diem) approves current V2 step. */
  router.post(
    '/advance-settlement/approve-step',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer && !access.canActAsExec && !authUser.canApprove) {
        throw portalError('Only an authorized approver (Ops Mgr, Division Director, Finance Mgr, FD, or COO) can approve this step.', 403)
      }
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      if (!surrenderNo) throw portalError('Settlement document number is required.', 422)
      res.json(await approveSettlementV2Step(surrenderNo, authUser.userID))
    }),
  )

  /** BC 1.0.3.728 — Link multiple Advance PVs to one Settlement. */
  router.post(
    '/advance-settlement/link-advance',
    safe(async (req, res) => {
      const authUser = user(req)
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      const advanceNo = String(req.body?.advanceNo ?? '').trim()
      if (!surrenderNo || !advanceNo) throw portalError('Settlement number and Advance number are required.', 422)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer && !access.canActAsExec) {
        await requireOwnedPortalRequest(`imprestSurrender-${surrenderNo}`, authUser)
      }
      res.json(await linkAdvanceToSettlement(surrenderNo, advanceNo))
    }),
  )

  /** BC 1.0.3.728 — Generate Per Diem lines on a Settlement (OD / Logistics). */
  router.post(
    '/advance-settlement/generate-per-diem',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer && !access.canActAsExec) {
        throw portalError('Only OD / Logistics or an authorized Finance reviewer can generate Per Diem lines.', 403)
      }
      const surrenderNo = String(req.body?.surrenderNo ?? '').trim()
      const fromPlace = String(req.body?.fromPlace ?? '').trim()
      const toPlace = String(req.body?.toPlace ?? '').trim()
      const startDateText = String(req.body?.startDateText ?? req.body?.startDate ?? '').trim()
      const endDateText = String(req.body?.endDateText ?? req.body?.endDate ?? '').trim()
      const dailyRate = Number(req.body?.dailyRate ?? 3000)
      res.json(
        await generateSettlementPerDiem({
          surrenderNo,
          fromPlace,
          toPlace,
          startDateText,
          endDateText,
          dailyRate,
        }),
      )
    }),
  )

  /** BC 1.0.3.632+ — Petty Cash Request expense categories (not supplier/vendor payment types). */
  router.get(
    '/petty-cash/expense-categories',
    safe(async (_req, res) => {
      const result = await callSoapMethod('PortalPettyCashExpenseCategories', {})
      const parsed = parseSoapJson(result.returnValue)
      const categories = Array.isArray(parsed.categories) ? parsed.categories : []
      const rows = categories
        .map((row) => {
          if (!row || typeof row !== 'object') return null
          const record = row as Record<string, unknown>
          const code = String(record.code ?? record.Code ?? '').trim()
          if (!code) return null
          const hay = `${code} ${record.description ?? record.Description ?? ''}`.toUpperCase()
          if (
            hay.includes('SUPPLIER') ||
            hay.includes('VEND') ||
            hay.includes('WHT') ||
            hay.includes('WITHHOLD')
          ) {
            return null
          }
          return {
            value: code,
            label: String(record.description ?? record.Description ?? code).trim() || code,
            meta: {
              accountNo: String(record.glAccount ?? record.GLAccount ?? '').trim(),
              accountType: String(record.accountType ?? record.AccountType ?? '').trim(),
              directExpense: Boolean(record.directExpense ?? record.DirectExpense),
            },
          }
        })
        .filter(Boolean)
      res.json({
        label: String(parsed.label ?? 'Expense Category'),
        currencyDefault: String(parsed.currencyDefault ?? 'ETB'),
        usingMarkedTypes: Boolean(parsed.usingMarkedTypes),
        rows,
      })
    }),
  )

  router.get(
    '/attendance',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = (await fetchOData('QyAttendanceLedger', {
        $filter: `StaffNo eq '${odataString(authUser.employeeNo)}'`,
      })) as ODataRecord[] | null
      res.json({ rows: (Array.isArray(rows) ? rows : []).map((row) => attendanceRow(row, authUser)) })
    }),
  )

  router.get(
    '/attendance/team',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUser.HOD) throw portalError('HOD access required', 403)
      const today = new Date().toISOString().slice(0, 10)
      if (!authUser.department) throw portalError('Your employee profile has no department', 422)
      const [ledgerResult, employeeResult] = await Promise.all([
        fetchOData('QyAttendanceLedger', { $filter: `Date eq ${today}` })
          .catch(() => [] as ODataRecord[]),
        fetchOData('QyHREmployee', {
          $filter: `GlobalDimension2Code eq '${odataString(authUser.department)}'`,
        }).catch(() =>
          fetchOData('QyHREmployee', {
            $filter: `DepartmentCode eq '${odataString(authUser.department)}'`,
          }).catch(() => [] as ODataRecord[]),
        ),
      ])
      const employees = Array.isArray(employeeResult) ? employeeResult : []
      const employeeNos = employees.map(normalizedEmployeeNo)
      const ledger = filterAttendanceRowsForEmployees(
        Array.isArray(ledgerResult) ? ledgerResult : [],
        employeeNos,
      )
      res.json({ rows: buildDepartmentAttendanceRows(employees, ledger, authUser, today) })
    }),
  )

  router.get(
    '/attendance/weekly-summary',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = (await fetchOData('QyAttendanceLedger', {
        $filter: `StaffNo eq '${odataString(authUser.employeeNo)}'`,
      }).catch(() => [])) as ODataRecord[] | null
      res.json(
        weeklyLateAttendanceSummary(
          Array.isArray(rows) ? rows : [],
          config.ATTENDANCE_WEEKLY_LATE_NOTIFY_COUNT,
        ),
      )
    }),
  )

  const attendanceAction = (type: 'checkin' | 'checkout') =>
    safe(async (req, res) => {
      const authUser = user(req)
      const today = new Date().toISOString().slice(0, 10)
      const macAddress = await resolveAttendanceMacForAction(req, authUser, req.body ?? {})
      const deviceId = String(req.body?.deviceId ?? '')
      if (macAddress) {
        rememberAttendanceMac(authUser.employeeNo, today, macAddress)
        persistEmployeeMac(authUser.employeeNo, macAddress)
        if (deviceId) persistDeviceMac(deviceId, macAddress)
      }
      // FnCheckinCheckout SOAP param was historically Code[10]; long BC user IDs
      // (e.g. ZERIHUN_SISAY) fail at binding. AL 1.0.3.107+ widens to Code[50].
      // Truncate for older published apps; myUserID is unused in the procedure body.
      const soapUserId = String(authUser.userID ?? '').slice(0, 50)
      const result = await callSoapMethod('FnCheckinCheckout', {
        employeeNo: authUser.employeeNo,
        myUserID: soapUserId.length > 10 ? soapUserId.slice(0, 10) : soapUserId,
        type,
        location: macAddress ? `MAC: ${macAddress}` : '',
      })
      const message = String(result.returnValue ?? '').trim()
      if (!message || message.toLowerCase() === 'false') {
        throw portalError(`Business Central ${type} failed`, 502)
      }
      res.json({
        id: `${authUser.employeeNo}-${Date.now()}`,
        date: today,
        staffName: authUser.displayName,
        employeeNo: authUser.employeeNo,
        timeIn: type === 'checkin' ? new Date().toISOString() : '',
        timeOut: type === 'checkout' ? new Date().toISOString() : '',
        hoursWorked: '',
        macAddress,
        location: macAddress,
        comments: String(result.returnValue),
      })
    })
  router.post('/attendance/sign-in', attendanceAction('checkin'))
  router.post('/attendance/sign-out', attendanceAction('checkout'))

  router.get(
    '/hr/employee-exit',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json({ rows: await listEmployeeExitRequests(authUser.employeeNo) })
    }),
  )

  router.post(
    '/hr/employee-exit',
    safe(async (req, res) => {
      const authUser = user(req)
      const requestType = String(req.body?.requestType ?? '') as EmployeeExitRequestType
      if (!EMPLOYEE_EXIT_REQUEST_TYPES.includes(requestType)) {
        throw portalError('Invalid employee exit request type', 422, 'INVALID_EXIT_TYPE')
      }
      res.json(
        await createEmployeeExitRequest({
          requestType,
          employeeNo: authUser.employeeNo,
          employeeName: authUser.displayName,
          departmentName: authUser.departmentName || authUser.department,
          requesterUserId: authUser.userID,
          details: (req.body?.details ?? {}) as Record<string, unknown>,
        }),
      )
    }),
  )

  router.post(
    '/hr/employee-exit/:id/request-cancellation',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(
        await requestEmployeeExitCancellation({
          id: String(req.params.id ?? ''),
          employeeNo: authUser.employeeNo,
          reason: String(req.body?.reason ?? ''),
        }),
      )
    }),
  )

  router.post(
    '/hr/employee-exit/:id/cancel',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(
        await withdrawEmployeeExitRequest({
          id: String(req.params.id ?? ''),
          employeeNo: authUser.employeeNo,
        }),
      )
    }),
  )

  // Employee profile changes (BC 1.0.3.609): the employee edits their profile, HR verifies it,
  // and BC writes the approved changes to the employee card and its lists.
  router.get(
    '/profile/edit-context',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(await getProfileEditContext(authUser.employeeNo, authUser.userID))
    }),
  )

  router.get(
    '/profile/changes',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ rows: await listProfileChanges(authUser.employeeNo) })
    }),
  )

  router.post(
    '/profile/changes',
    safe(async (req, res) => {
      const authUser = user(req)
      const submit = req.body?.submit === true || String(req.body?.submit).toLowerCase() === 'true'
      res.json(
        await saveProfileChanges({
          employeeNo: authUser.employeeNo,
          requesterUserId: authUser.userID,
          changes: validateProfileChanges(req.body?.changes),
          note: String(req.body?.note ?? ''),
          submit,
        }),
      )
    }),
  )

  router.post(
    '/profile/changes/attachments',
    safe(async (req, res) => {
      const authUser = user(req)
      // Check the file first, so an invalid file never creates an empty draft.
      validatePortalAttachment(req.body ?? {})
      const draft = await ensureProfileDraft(authUser.employeeNo, authUser.userID)
      await uploadPortalAttachment(PROFILE_CHANGE_TABLE_ID, draft.requestNo, req.body ?? {})
      res.status(201).json((await getProfileChangeByNo(draft.requestNo)) ?? draft)
    }),
  )

  router.delete(
    '/profile/changes/:no/attachments/:attachmentId',
    safe(async (req, res) => {
      const authUser = user(req)
      const no = String(req.params.no ?? '').trim()
      const attachmentId = String(req.params.attachmentId ?? '').trim()
      const request = await getProfileChangeByNo(no)
      if (!request || request.employeeNo.toUpperCase() !== authUser.employeeNo.toUpperCase()) {
        throw portalError('Profile change request was not found', 404)
      }
      if (request.status !== 'Draft') {
        throw portalError('Documents can only be removed while your changes are a draft.', 422)
      }
      if (!request.attachments.some((attachment) => attachment.id === attachmentId)) {
        throw portalError('Document was not found', 404)
      }
      const result = await callSoapMethod('DeleteDocumentAttachment', {
        docNo: request.requestNo,
        docID: attachmentId,
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the document', 502)
      }
      res.json((await getProfileChangeByNo(no)) ?? request)
    }),
  )

  router.get(
    '/profile/changes/:no/attachments/:attachmentId/download',
    safe(async (req, res) => {
      await sendProfileChangeAttachment(
        res,
        user(req),
        String(req.params.no ?? '').trim(),
        String(req.params.attachmentId ?? '').trim(),
      )
    }),
  )

  router.post(
    '/profile/changes/:no/withdraw',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(await withdrawProfileChange(authUser.employeeNo, String(req.params.no ?? '').trim()))
    }),
  )

  router.delete(
    '/profile/changes/:no',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(await discardProfileDraft(authUser.employeeNo, String(req.params.no ?? '').trim()))
    }),
  )

  // Stage 1 — Overtime Request / work authorization: Workflow User Group (BC 1.0.3.649); period + daily lines.
  router.get(
    '/hr/overtime/context',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(await getOvertimeContext(authUser.employeeNo, authUser.userID))
    }),
  )

  router.get(
    '/hr/overtime',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ rows: await listOvertimeRequests(authUser.employeeNo) })
    }),
  )

  router.post(
    '/hr/overtime',
    safe(async (req, res) => {
      const authUser = user(req)
      const submit = req.body?.submit === true || String(req.body?.submit).toLowerCase() === 'true'
      const requestNo = String(req.body?.requestNo ?? '').trim().toUpperCase().slice(0, 20)
      // BC 1.0.3.636: PortalOvertime* is Stage 1 work authorization (period + daily lines).
      // Optional legacy priorWorkRequestNo still accepted for older portal clients.
      let details = validateOvertimeDetails(req.body?.details, submit)
      if (details.priorWorkRequestNo) {
        const prior = await getOvertimeWorkRequest(details.priorWorkRequestNo, authUser.employeeNo)
        if (prior?.status === 'Approved') {
          const workLines = overtimeWorkLinesForPayment(prior)
          if (workLines.length) {
            details = validateOvertimeDetails(
              {
                ...details,
                lines: workLines,
                reason: details.reason || prior.reason,
              },
              submit,
            )
          }
        }
      }
      const saved = await saveOvertimeRequest({
        employeeNo: authUser.employeeNo,
        requesterUserId: authUser.userID,
        requestNo,
        details,
        submit,
      })
      if (details.priorWorkRequestNo) {
        await linkOvertimeWorkToPayment({
          workRequestNo: details.priorWorkRequestNo,
          paymentRequestNo: saved.requestNo,
          employeeNo: authUser.employeeNo,
        }).catch(() => undefined)
      }
      res.json(saved)
    }),
  )

  // Stage 2 — Overtime Payment Request (BC 1.0.3.636 PortalOTPayment*).
  router.get(
    '/hr/overtime-payments/context',
    safe(async (req, res) => {
      const authUser = user(req)
      const otRequestNo = String(req.query.otRequestNo ?? '').trim()
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(await getOtPaymentContext(authUser.employeeNo, authUser.userID, otRequestNo))
    }),
  )

  router.get(
    '/hr/overtime-payments',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ rows: await listOtPaymentRequests(authUser.employeeNo) })
    }),
  )

  router.get(
    '/hr/overtime-payments/:no',
    safe(async (req, res) => {
      const authUser = user(req)
      const row = await getOtPaymentByNo(String(req.params.no ?? '').trim())
      // Only the employee or the Superior/approvers may read a payment request.
      if (
        !row ||
        !otPaymentActingUserMayView(row, await approverIdCandidates(authUser), authUser.employeeNo)
      ) {
        throw portalError('Overtime payment request was not found', 404)
      }
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(row)
    }),
  )

  router.post(
    '/hr/overtime-payments',
    safe(async (req, res) => {
      const authUser = user(req)
      const submit = req.body?.submit === true || String(req.body?.submit).toLowerCase() === 'true'
      const paymentNo = String(req.body?.paymentNo ?? '').trim().toUpperCase().slice(0, 20)
      const details = {
        otRequestNo: String(req.body?.otRequestNo ?? req.body?.details?.otRequestNo ?? '').trim(),
        workCompletedOn: String(
          req.body?.workCompletedOn ?? req.body?.details?.workCompletedOn ?? '',
        ).trim(),
        employeeRemarks: String(
          req.body?.employeeRemarks ?? req.body?.details?.employeeRemarks ?? '',
        ).trim(),
      }
      res.json(
        await saveOtPaymentRequest({
          employeeNo: authUser.employeeNo,
          requesterUserId: authUser.userID,
          paymentNo,
          details,
          submit,
        }),
      )
    }),
  )

  router.post(
    '/hr/overtime-payments/:no/withdraw',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(await withdrawOtPaymentRequest(authUser.employeeNo, String(req.params.no ?? '').trim()))
    }),
  )

  router.delete(
    '/hr/overtime-payments/:no',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(await deleteOtPaymentRequest(authUser.employeeNo, String(req.params.no ?? '').trim()))
    }),
  )

  router.post(
    '/hr/overtime/:no/withdraw',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(await withdrawOvertimeRequest(authUser.employeeNo, String(req.params.no ?? '').trim()))
    }),
  )

  router.delete(
    '/hr/overtime/:no',
    safe(async (req, res) => {
      const authUser = user(req)
      const paymentNo = String(req.params.no ?? '').trim()
      const result = await deleteOvertimeRequest(authUser.employeeNo, paymentNo)
      await unlinkOvertimeWorkFromPayment(paymentNo, authUser.employeeNo)
      res.json(result)
    }),
  )

  // Overtime Work Request (prior permission). Payment requests require an approved work request.
  /** BC owns Stage 1 status, Workflow User Group steps and the Stage 2 link of BC-backed rows. */
  async function withBcStage1State(localRows: OvertimeWorkRequest[], employeeNo: string) {
    // BC drives the list: null = BC not readable (keep the rows); a request deleted in BC drops out
    // (UAT 16 Nov 2026), and one this server has no copy of is adopted from BC.
    const bcRows = await listOvertimeRequests(employeeNo).catch(() => null)
    let rows = localRows
    if (bcRows) {
      const localNos = new Set(localRows.map((row) => row.requestNo.trim().toUpperCase()))
      const adopted: OvertimeWorkRequest[] = []
      for (const bc of bcRows) {
        if (localNos.has(bc.requestNo.trim().toUpperCase())) continue
        const copy = await adoptBcStage1Request(bc, employeeNo).catch(() => null)
        if (copy) adopted.push(copy)
      }
      rows = [...adopted, ...localRows]
    }
    const merged = mergeBcStage1Rows(rows, bcRows)
    if (bcRows) {
      // BC 1.0.3.660 note ("ghost OTR", Clear Portal Test Docs): purge the portal copy of a request BC deleted,
      // but only after BC answers "not found" for that number itself (never on an empty or failed list).
      const kept = new Set(merged.map((row) => row.requestNo))
      const gone = rows.filter((row) => row.bcStage1 && !kept.has(row.requestNo))
      await Promise.all(
        gone.map(async (row) => {
          const bc = await getOvertimeRequestByNo(row.requestNo).catch(() => undefined)
          if (bc === null) await deleteOvertimeWorkRequest(employeeNo, row.requestNo, true).catch(() => undefined)
        }),
      )
    }
    return merged
  }

  /** The portal copy of the employee's overtime request, adopted from BC when this server has none. */
  async function overtimeWorkRowOrAdopt(requestNo: string, employeeNo: string) {
    const local = await getOvertimeWorkRequest(requestNo, employeeNo)
    if (local) return local
    const bc = await getOvertimeRequestByNo(requestNo).catch(() => null)
    if (!bc || bc.employeeNo.trim().toUpperCase() !== employeeNo.trim().toUpperCase()) return null
    return adoptBcStage1Request(bc, employeeNo)
  }

  router.get(
    '/hr/overtime-work',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        rows: await withBcStage1State(await listOvertimeWorkRequests(authUser.employeeNo), authUser.employeeNo),
      })
    }),
  )

  router.get(
    '/hr/overtime-work/approved',
    safe(async (req, res) => {
      const authUser = user(req)
      const keepRequestNo = String(req.query.keep ?? '').trim().toUpperCase()
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        rows: await listApprovedOvertimeWorkRequests(authUser.employeeNo, {
          keepRequestNo,
          // Always return linkage flags; unused filter keeps used docs out of the picker.
        }),
      })
    }),
  )

  router.get(
    '/hr/overtime-work/by-payment/:paymentNo',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      const row = await getOvertimeWorkByPayment(String(req.params.paymentNo ?? '').trim(), authUser.employeeNo)
      res.json({ row })
    }),
  )

  router.post(
    '/hr/overtime-work',
    safe(async (req, res) => {
      const authUser = user(req)
      const submit = req.body?.submit === true || String(req.body?.submit).toLowerCase() === 'true'
      const requestNo = String(req.body?.requestNo ?? '').trim().toUpperCase().slice(0, 20)
      const context = await getOvertimeContext(authUser.employeeNo, authUser.userID).catch(() => null)
      // BC 1.0.3.649 Stage 1 routing: the Workflow User Group on the BC overtime workflow (no forced Superior → FAD).
      const preview = context?.approvers ?? []
      const workDetails = validateOvertimeWorkDetails(
        {
          ...(req.body?.details ?? {}),
          employeeName: context?.employee.employeeName ?? authUser.displayName ?? authUser.name,
          designation: context?.employee.designation ?? '',
          departmentCode: context?.employee.departmentCode ?? '',
          departmentName: context?.employee.departmentName ?? '',
          lineManagerUserId: '',
          lineManagerName: '',
          hrUserId: '',
          hrName: '',
          managerUserId: '',
          managerName: '',
          previewApprovers: preview.map((step) => ({
            label: step.label,
            approverUserId: step.approverUserId,
            approverName: step.approverName,
          })),
        },
        submit,
      )
      const existing = requestNo ? await overtimeWorkRowOrAdopt(requestNo, authUser.employeeNo) : null
      if (requestNo && !existing) throw portalError(`Overtime request ${requestNo} was not found.`, 404)
      if (existing && !existing.bcStage1 && existing.status !== 'Draft' && existing.status !== 'Rejected') {
        throw portalError(`Overtime request ${existing.requestNo} can no longer be changed.`, 409)
      }
      // Stage 1 lives in BC (PortalOvertime*, Workflow User Group since 1.0.3.649). Send period + daily lines.
      const stage1Lines = workDetails.lines
        .map((line) => ({
          overtimeDate: line.overtimeDate,
          startTime: line.startTime,
          endTime: line.endTime,
          dayType: line.dayType,
          reason: line.reason || workDetails.reason,
        }))
        .toSorted((a, b) => `${a.overtimeDate} ${a.startTime}`.localeCompare(`${b.overtimeDate} ${b.startTime}`))
      const bodyDetails =
        req.body?.details && typeof req.body.details === 'object'
          ? (req.body.details as Record<string, unknown>)
          : {}
      const periodStartDate =
        String(bodyDetails.periodStartDate ?? bodyDetails.startDate ?? '').trim() ||
        stage1Lines[0]?.overtimeDate ||
        ''
      const periodEndDate =
        String(bodyDetails.periodEndDate ?? bodyDetails.endDate ?? '').trim() ||
        stage1Lines[stage1Lines.length - 1]?.overtimeDate ||
        ''
      let bc: OvertimeRequest | null = null
      try {
        const stage1 = validateOvertimeDetails(
          {
            reason: workDetails.reason,
            projectNo: '',
            periodStartDate,
            periodEndDate,
            lines: stage1Lines,
          },
          submit,
        )
        bc = await saveOvertimeRequest({
          employeeNo: authUser.employeeNo,
          requesterUserId: authUser.userID,
          // A portal-only draft (OTW-…) is created in BC now; a BC-backed one is updated.
          requestNo: existing?.bcStage1 ? existing.requestNo : '',
          details: stage1,
          submit,
        })
      } catch (error) {
        // Only a brand-new or portal-only draft may be kept locally while BC is unavailable.
        if (submit || existing?.bcStage1) throw error
      }
      const saved = await saveOvertimeWorkRequest({
        employeeNo: authUser.employeeNo,
        requesterUserId: authUser.userID,
        requestNo,
        details: workDetails,
        submit,
        bc: bc ? bcStage1Snapshot(bc) : undefined,
      })
      res.json(applyBcStage1(saved, bc))
    }),
  )

  router.post(
    '/hr/overtime-work/:no/withdraw',
    safe(async (req, res) => {
      const authUser = user(req)
      const no = String(req.params.no ?? '').trim()
      const row = await overtimeWorkRowOrAdopt(no, authUser.employeeNo)
      if (row?.bcStage1) {
        // Stop the BC Stage 1 workflow first; the local row mirrors BC's answer.
        const bc = await withdrawOvertimeRequest(authUser.employeeNo, row.requestNo)
        const local = await withdrawOvertimeWorkRequest(authUser.employeeNo, no, bcStage1Snapshot(bc))
        res.json(applyBcStage1(local, bc))
        return
      }
      res.json(await withdrawOvertimeWorkRequest(authUser.employeeNo, no))
    }),
  )

  router.delete(
    '/hr/overtime-work/:no',
    safe(async (req, res) => {
      const authUser = user(req)
      const no = String(req.params.no ?? '').trim()
      const row = await overtimeWorkRowOrAdopt(no, authUser.employeeNo)
      if (row?.bcStage1) {
        await deleteOvertimeRequest(authUser.employeeNo, row.requestNo)
        res.json(await deleteOvertimeWorkRequest(authUser.employeeNo, no, true))
        return
      }
      res.json(await deleteOvertimeWorkRequest(authUser.employeeNo, no))
    }),
  )

  router.post(
    '/hr/overtime-work/:no/decide',
    safe(async (req, res) => {
      const authUser = user(req)
      const isApprove = req.body?.isApprove === true || String(req.body?.isApprove).toLowerCase() === 'true'
      const comments = String(req.body?.comments ?? '').trim()
      res.json(
        await decideOvertimeWorkApproval({
          requestNo: String(req.params.no ?? '').trim(),
          actingUserIds: await approverIdCandidates(authUser),
          isApprove,
          comments,
        }),
      )
    }),
  )

  router.get(
    '/hr/service-letters',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json({ rows: await listHrServiceLetterRequests(authUser.employeeNo) })
    }),
  )

  router.get(
    '/hr/monthly-salary-base',
    safe(async (req, res) => {
      const authUser = user(req)
      let monthlySalaryBase = Number(authUser.monthlySalaryBase ?? 0)
      if (!(monthlySalaryBase > 0)) {
        monthlySalaryBase = await fetchEmployeeSalaryBaseFast(authUser.employeeNo, {
          customerNo: authUser.imprestNo || authUser.accountNumber,
        })
      }
      if (monthlySalaryBase > 0) {
        req.session.authUser = { ...authUser, monthlySalaryBase }
      }
      res.json({ monthlySalaryBase })
    }),
  )

  router.post(
    '/hr/service-letters',
    safe(async (req, res) => {
      const authUser = user(req)
      const letterType = String(req.body?.letterType ?? '') as RequestableHrServiceLetterType
      if (!REQUESTABLE_HR_SERVICE_LETTER_TYPES.includes(letterType)) {
        throw portalError('Invalid HR service letter type', 422, 'INVALID_LETTER_TYPE')
      }
      res.json(
        await createHrServiceLetterRequest({
          letterType,
          employeeNo: authUser.employeeNo,
          employeeName: authUser.displayName,
          departmentName: authUser.departmentName || authUser.department,
          monthlySalaryBase: authUser.monthlySalaryBase,
          customerNo: authUser.imprestNo || authUser.accountNumber,
          details: (req.body?.details ?? {}) as Record<string, unknown>,
        }),
      )
    }),
  )

  router.post(
    '/hr/service-letters/:id/cancel',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(
        await cancelHrServiceLetterRequest(
          String(req.params.id ?? ''),
          authUser.employeeNo,
        ),
      )
    }),
  )

  router.delete(
    '/hr/service-letters/:id',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(
        await deleteHrServiceLetterRequest(
          String(req.params.id ?? ''),
          authUser.employeeNo,
        ),
      )
    }),
  )

  router.get(
    '/service-facility-requests',
    safe(async (req, res) => {
      const authUser = user(req)
      const all = req.query.all === 'true' && Boolean(authUser.roles?.includes('hod') || authUser.roles?.includes('admin'))
      const type = req.query.type ? String(req.query.type) : undefined
      const rows = await listServiceFacilityRequests(authUser, { all, type })
      res.json({ rows })
    }),
  )

  router.get(
    '/service-facility-requests/:id',
    safe(async (req, res) => {
      const authUser = user(req)
      const doc = await getServiceFacilityRequest(String(req.params.id), authUser)
      if (!doc) throw portalError('Service or Facility request not found', 404)
      res.json(doc)
    }),
  )

  router.post(
    '/service-facility-requests',
    safe(async (req, res) => {
      const authUser = user(req)
      const parsed = serviceFacilityPayloadSchema.parse(req.body)
      const saved = await saveServiceFacilityRequest(parsed, authUser)
      res.json(saved)
    }),
  )

  router.post(
    '/service-facility-requests/:id/submit',
    safe(async (req, res) => {
      const authUser = user(req)
      const submitted = await submitServiceFacilityRequest(String(req.params.id), authUser)
      res.json(submitted)
    }),
  )

  router.post(
    '/service-facility-requests/:id/cancel',
    safe(async (req, res) => {
      const authUser = user(req)
      const cancelled = await cancelServiceFacilityRequest(String(req.params.id), authUser)
      res.json(cancelled)
    }),
  )

  router.delete(
    '/service-facility-requests/:id',
    safe(async (req, res) => {
      const authUser = user(req)
      const result = await deleteServiceFacilityRequest(String(req.params.id), authUser)
      res.json(result)
    }),
  )

  router.post(
    '/service-facility-requests/:id/approve',
    safe(async (req, res) => {
      const authUser = user(req)
      const comment = typeof req.body?.comment === 'string' ? req.body.comment : undefined
      const approved = await approveServiceFacilityRequest(String(req.params.id), authUser, comment)
      res.json(approved)
    }),
  )

  router.post(
    '/service-facility-requests/:id/reject',
    safe(async (req, res) => {
      const authUser = user(req)
      const comment = typeof req.body?.comment === 'string' ? req.body.comment : undefined
      const rejected = await rejectServiceFacilityRequest(String(req.params.id), authUser, comment)
      res.json(rejected)
    }),
  )

  router.get(
    '/profile/medical-balances',
    safe(async (req, res) => {
      const authUser = user(req)
      const soapResult = await callSoapMethod('FnGetEmployeeMedicalBalances', {
        employeeNo: authUser.employeeNo,
      })
      const balances = parseEmployeeMedicalBalancesReturn(soapResult.returnValue)
      if (!balances) {
        throw portalError('Business Central did not return the employee medical balances.', 502)
      }
      res.json(balances)
    }),
  )

  /** BC 1.0.3.642 — eligible medical claim dependants (Spouse / Father / Mother / Child under 18). */
  router.get(
    '/profile/medical-dependants',
    safe(async (req, res) => {
      const authUser = user(req)
      res.setHeader('Cache-Control', 'private, no-store')
      try {
        const soapResult = await callSoapMethod('FnGetMedicalClaimDependants', {
          employeeNo: authUser.employeeNo,
        })
        const dependants = parseMedicalClaimDependantsReturn(soapResult.returnValue)
        res.json({ employeeNo: authUser.employeeNo, dependants })
      } catch (error) {
        // Older BC without 642: fall back to HR Employee Kin OData (portal will still filter).
        if (/Method '?FnGetMedicalClaimDependants'? is invalid|not found|not published/i.test(String((error as Error)?.message ?? ''))) {
          const employeeNo = odataString(authUser.employeeNo)
          const rows = await fetchOData('QyHREmployeeKin', {
            $filter: `EmployeeCode eq '${employeeNo}'`,
          }).catch(() => [] as ODataRecord[])
          const mapped = mapEmployeeDependantLookupRows(Array.isArray(rows) ? rows : [])
          res.json({
            employeeNo: authUser.employeeNo,
            dependants: mapped.map((row) => {
              const item = row as { value: string; label: string; meta?: Record<string, string> }
              return {
                no: String(item.meta?.dependantNo ?? ''),
                systemId: item.value,
                memberId: String(item.meta?.dependantNo ?? ''),
                fullName: item.label.replace(/\s*\([^)]*\)\s*$/, ''),
                relationship: String(item.meta?.relationship ?? ''),
                dateOfBirth: String(item.meta?.dateOfBirth ?? ''),
                identificationType: '',
                cardNo: '',
                eligible: true,
                ineligibleReason: '',
              }
            }),
            fallback: true,
          })
          return
        }
        throw error
      }
    }),
  )

  router.get(
    '/profile/details',
    safe(async (req, res) => {
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(await fetchPortalProfileDetails(user(req).employeeNo))
    }),
  )

  router.get(
    '/debug/employee-salary',
    safe(async (req, res) => {
      const authUser = user(req)
      const employeeNo =
        typeof req.query.employeeNo === 'string' && req.query.employeeNo.trim()
          ? req.query.employeeNo.trim()
          : authUser.employeeNo
      const customerNo = typeof req.query.customerNo === 'string' ? req.query.customerNo.trim() : ''
      if (!employeeNo) throw portalError('employeeNo is required', 400)
      res.json(await probeEmployeeSalarySources(employeeNo, { customerNo }))
    }),
  )

  router.get(
    '/profile/attachments',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = await fetchOData('QyDocumentAttachments', {
        $filter:
          `No eq '${odataString(authUser.employeeNo)}'` +
          ' and TableID eq 50746',
      })
      res.json({ rows: mapAttachments(rows) })
    }),
  )

  router.get(
    '/profile/attachments/:attachmentId/download',
    safe(async (req, res) => {
      const authUser = user(req)
      const result = await callSoapMethod('GetDocumentAttachment', {
        docNo: authUser.employeeNo,
        attachmentID: req.params.attachmentId,
        tableID: 50746,
      })
      if (!result.returnValue) throw portalError('Employee attachment was not found', 404)
      const fileName = String(req.query.fileName ?? 'employee-attachment').replaceAll('"', '')
      res.setHeader('Content-Type', String(req.query.fileType ?? 'application/octet-stream'))
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get(
    '/documents',
    safe(async (req, res) => {
      const authUser = user(req)
      const canManage = authUserCanManageHrPolicies(authUser)
      res.json({ rows: await listHrPolicyDocuments(canManage), canManage })
    }),
  )

  router.post(
    '/documents',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUserCanManageHrPolicies(authUser)) {
        throw portalError('Only an authorized HR employee can upload HR documents', 403, 'HR_ACCESS_REQUIRED')
      }
      const upload = parseHrPolicyUpload(req.body)
      const result = await callSoapMethod('CreateHrPolicyDocument', {
        description: upload.title,
        category: upload.category,
        publish: upload.published,
        fileName: upload.fileName,
        file: upload.contentBase64,
      })
      const documentNo = String(result.returnValue ?? '').trim()
      if (!documentNo || documentNo.toLowerCase() === 'false') {
        throw portalError('Business Central did not store the HR document', 502, 'HR_DOCUMENT_UPLOAD_FAILED')
      }
      const documents = await listHrPolicyDocuments(true)
      const document = documents.find((row) => row.id === documentNo)
      res.status(201).json(document ?? { id: documentNo })
    }),
  )

  async function sendHrPolicyDocumentBytes(
    req: Request,
    res: Response,
    disposition: 'attachment' | 'inline',
  ) {
    const authUser = user(req)
    const document = (await listHrPolicyDocuments(authUserCanManageHrPolicies(authUser))).find(
      (row) => row.id === req.params.id,
    )
    if (!document) throw portalError('Document was not found or is not published', 404)
    const result = document.attachmentId
      ? await callSoapMethod('GetDocumentAttachment', {
          docNo: document.id,
          attachmentID: document.attachmentId,
          tableID: HR_POLICY_TABLE_ID,
        })
      : await callSoapMethod('FnGetDocumentAttachmentBase64', {
          docNo: document.id,
          tableID: HR_POLICY_TABLE_ID,
        })
    if (!result.returnValue) throw portalError('Document attachment was not found', 404)
    const bytes = Buffer.from(result.returnValue, 'base64')
    res.setHeader('Content-Type', document.mimeType || 'application/octet-stream')
    res.setHeader(
      'Content-Disposition',
      disposition === 'inline'
        ? contentDispositionInline(document.fileName)
        : contentDispositionFileName(document.fileName),
    )
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.send(bytes)
  }

  // Static paths before /documents/:id/* so "acknowledgment" is never treated as a document id.
  router.get(
    '/documents/acknowledgment',
    safe(async (req, res) => {
      const authUser = user(req)
      const current = await getPolicyAcknowledgment(authUser.employeeNo)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        commitments: POLICY_ACKNOWLEDGMENT_COMMITMENTS,
        status: current.status,
        acknowledgedAt: current.record?.acknowledgedAt ?? '',
      })
    }),
  )

  router.post(
    '/documents/acknowledgment',
    safe(async (req, res) => {
      const authUser = user(req)
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
      const raw = (body.commitments && typeof body.commitments === 'object' ? body.commitments : body) as Record<
        string,
        unknown
      >
      try {
        const saved = await submitPolicyAcknowledgment({
          employeeNo: authUser.employeeNo,
          userId: authUser.userID,
          commitments: {
            readUnderstood: raw.readUnderstood === true,
            comply: raw.comply === true,
            contactHr: raw.contactHr === true,
          },
        })
        res.json({
          commitments: POLICY_ACKNOWLEDGMENT_COMMITMENTS,
          status: saved.status,
          acknowledgedAt: saved.record?.acknowledgedAt ?? '',
        })
      } catch (error) {
        throw portalError(error instanceof Error ? error.message : 'Acknowledgment could not be saved.', 422)
      }
    }),
  )

  router.get(
    '/documents/:id/download',
    safe(async (req, res) => {
      await sendHrPolicyDocumentBytes(req, res, 'attachment')
    }),
  )

  /** Read in the browser without forcing a download (client: View policies). */
  router.get(
    '/documents/:id/view',
    safe(async (req, res) => {
      await sendHrPolicyDocumentBytes(req, res, 'inline')
    }),
  )

  router.delete(
    '/documents/:id',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUserCanManageHrPolicies(authUser)) {
        throw portalError('Only an authorized HR employee can delete HR documents', 403, 'HR_ACCESS_REQUIRED')
      }
      const document = (await listHrPolicyDocuments(true)).find((row) => row.id === req.params.id)
      if (!document) throw portalError('HR document was not found', 404)
      const result = await callSoapMethod('DeleteHrPolicyDocument', { docNo: document.id })
      if (!result.returnValue || String(result.returnValue).trim().toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the HR document', 502, 'HR_DOCUMENT_DELETE_FAILED')
      }
      res.status(204).send()
    }),
  )

  router.post(
    '/work-tickets',
    safe(async (req, res) => {
      const spec = findModuleSpec('work-tickets')
      if (!spec) throw portalError('Work tickets are not configured', 501)
      const ticketNo = await createPortalModuleRequest(spec, user(req), req.body ?? {})
      const [tickets] = await Promise.all([
        fetchOData('QyWorkTickets', {
          $filter: `TicketNo eq '${odataString(ticketNo)}'`,
          $top: 1,
        }) as Promise<ODataRecord[] | null>,
      ])
      const row = Array.isArray(tickets) ? tickets[0] : undefined
      res.status(201).json({
        id: ticketNo,
        ticketNo,
        previousTicketNo: text(row ?? {}, ['PreviousWTNo']),
        gkNo: text(row ?? {}, ['GKNo']),
        type: text(row ?? {}, ['Type']),
        department: text(row ?? {}, ['DepartmentName', 'Department']),
        status: text(row ?? {}, ['Status'], 'Open'),
        lines: [],
      })
    }),
  )

  router.post(
    '/work-tickets/:ticketNo/lines',
    safe(async (req, res) => {
      const spec = findModuleSpec('work-tickets')
      if (!spec) throw portalError('Work tickets are not configured', 501)
      const ticketNo = String(req.params.ticketNo)
      await savePortalModuleLine(spec, user(req), ticketNo, req.body ?? {})
      res.status(201).json({ ok: true })
    }),
  )

  router.get(
    '/work-tickets',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = (await fetchOData('QyWorkTickets')) as ODataRecord[] | null
      res.json({
        rows: (Array.isArray(rows) ? rows : []).map((row) => {
          const ticketNo = text(row, ['TicketNo', 'No'])
          return {
            id: ticketNo,
            ticketNo,
            previousTicketNo: text(row, ['PreviousWTNo']),
            gkNo: text(row, ['GKNo']),
            type: text(row, ['Type']),
            department: text(row, ['DepartmentName', 'Department']),
            status: text(row, ['Status'], 'Open'),
            employeeNo: text(row, ['EmployeeNo'], authUser.employeeNo),
          }
        }),
      })
    }),
  )

  router.get(
    '/work-tickets/:ticketNo',
    safe(async (req, res) => {
      const ticketNo = String(req.params.ticketNo)
      const [tickets, lines] = await Promise.all([
        fetchOData('QyWorkTickets', {
          $filter: `TicketNo eq '${odataString(ticketNo)}'`,
          $top: 1,
        }) as Promise<ODataRecord[] | null>,
        fetchOData('QyWorkTicketLines', {
          $filter: `TicketNo eq '${odataString(ticketNo)}'`,
        }).catch(() => [] as ODataRecord[]),
      ])
      const row = Array.isArray(tickets) ? tickets[0] : undefined
      if (!row) throw portalError('Work ticket was not found', 404)
      res.json({
        id: ticketNo,
        ticketNo,
        previousTicketNo: text(row, ['PreviousWTNo']),
        gkNo: text(row, ['GKNo']),
        type: text(row, ['Type']),
        department: text(row, ['DepartmentName', 'Department']),
        status: text(row, ['Status'], 'Open'),
        lines: (Array.isArray(lines) ? lines : []).map((line, index) => ({
          id: text(line, ['LineNo', 'Line_No', 'SystemId'], String(index + 1)),
          lineNo: text(line, ['LineNo', 'Line_No'], String(index + 1)),
          driverName: text(line, ['DriverName']),
          departureFrom: text(line, ['DepartureFrom']),
          destination: text(line, ['Destination']),
          workDate: text(line, ['WorkDate']),
          authorizingOfficerName: text(line, ['AuthorizingOfficerName']),
        })),
      })
    }),
  )

  router.delete(
    '/work-tickets/:ticketNo/lines/:lineNo',
    safe(async (req, res) => {
      const result = await callSoapMethod('DeleteWorkTicketLine', {
        lineNo: req.params.lineNo,
        ticketNo: req.params.ticketNo,
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the work-ticket line', 502)
      }
      res.status(204).send()
    }),
  )

  router.get(
    '/performance',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = await fetchOData('PgHRAppraisalHeaderList', {
        $filter:
          `EmployeeNo eq '${odataString(authUser.employeeNo)}'` +
          ` or Supervisor eq '${odataString(authUser.employeeNo)}'`,
      }).catch(() => [] as ODataRecord[])
      res.json({
        rows: (Array.isArray(rows) ? rows : []).map((row) => ({
          id: text(row, ['Appraisal_No', 'AppraisalNo', 'No', 'SystemId']),
          employeeNo: text(row, ['EmployeeNo', 'Employee_No']),
          employeeName: text(row, ['EmployeeName', 'Employee_Name', 'FullName']),
          period: text(row, ['AppraisalPeriod', 'Appraisal_Period', 'Period']),
          supervisorEmployeeNo: text(row, ['Supervisor', 'SupervisorNo', 'Supervisor_No']),
          supervisorName: text(row, ['SupervisorName', 'Supervisor_Name']),
          departmentCode: text(row, ['DepartmentCode', 'Department_Code', 'ShortcutDimension2Code']),
          departmentName: text(row, ['DepartmentName', 'Department_Name']),
          status: text(row, ['Status']),
        })),
      })
    }),
  )

  router.get(
    '/items',
    safe(async (_req, res) => {
      const rows = (await fetchOData('QyItem')) as ODataRecord[] | null
      res.json({ rows: (Array.isArray(rows) ? rows : []).map(mapItem) })
    }),
  )

  router.get('/payroll/payslip', (_req, res) => {
    res.status(501).json({
      message: 'Payslips are available as PDF downloads from Business Central.',
      code: 'PAYSLIP_JSON_NOT_AVAILABLE',
    })
  })

  router.get(
    '/payroll/periods',
    safe(async (_req, res) => {
      const rows = await fetchOData('QyPayrollPeriods', {
        $filter: 'Closed eq true',
      }).catch(() => [] as ODataRecord[])
      const periods = new Map<string, { year: number; month: string }>()
      for (const row of Array.isArray(rows) ? rows : []) {
        const year = number(row, ['PeriodYear', 'Year'])
        const month = text(row, ['PeriodMonth', 'Month', 'PeriodName'])
        if (year && month) periods.set(`${year}-${month}`, { year, month })
      }
      res.json({ rows: [...periods.values()] })
    }),
  )

  router.get(
    '/payroll/payslip/pdf',
    safe(async (req, res) => {
      const authUser = user(req)
      const year = String(req.query.year ?? '')
      const month = String(req.query.month ?? '')
      if (!year || !month) throw portalError('Payroll year and month are required', 422)
      const fileName = `${authUser.employeeNo.replaceAll('/', '_')}_ps.pdf`
      const result = await callSoapMethod('GeneratePayslip', {
        employeeNo: authUser.employeeNo,
        year,
        month,
        filenameFromApp: fileName,
      })
      if (!result.returnValue) throw portalError('Business Central did not generate the payslip', 502)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get(
    '/leave/statement',
    safe(async (req, res) => {
      const authUser = user(req)
      const leaveType = String(req.query.leaveType ?? '')
      if (!leaveType) throw portalError('Leave type is required', 422)
      const fileName = `${authUser.employeeNo.replaceAll('/', '_')}_leave.pdf`
      const result = await callSoapMethod('GenerateLeaveStatement', {
        employeeNo: authUser.employeeNo,
        leaveType,
        filenameFromApp: fileName,
      })
      if (!result.returnValue) throw portalError('Business Central did not generate the leave statement', 502)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get('/payroll/master-roll', (_req, res) => {
    res.status(501).json({
      message: 'The payroll master roll is available as a PDF download from Business Central.',
      code: 'MASTER_ROLL_JSON_NOT_AVAILABLE',
    })
  })

  router.get(
    '/payroll/master-roll/pdf',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUser.CEO) throw portalError('CEO access required', 403)
      const year = String(req.query.year ?? '')
      const month = String(req.query.month ?? '')
      const postingGroup = String(req.query.postingGroup ?? '')
      if (!year || !month) throw portalError('Payroll year and month are required', 422)
      const fileName = `${year}-${month}_masterroll.pdf`
      const result = await callSoapMethod('FnPayrollMasterRollReport', {
        year,
        month,
        postingGroup,
        filenameFromApp: fileName,
      })
      if (!result.returnValue) throw portalError('Business Central did not generate the master roll', 502)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get(
    '/hod/team-requests',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUser.HOD) throw portalError('HOD access required', 403)
      const rows = await fetchHodDepartmentStaff(authUser)
      res.json({ rows: await mapHodDepartmentStaffRows(authUser, rows) })
    }),
  )

  router.get(
    '/hod/department-staff',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUser.HOD) throw portalError('HOD access required', 403)
      const rows = await fetchHodDepartmentStaff(authUser)
      res.json({ rows: await mapHodDepartmentStaffRows(authUser, rows) })
    }),
  )

  router.get(
    '/hod/staff-on-leave',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUser.HOD) throw portalError('HOD access required', 403)
      const employees = await fetchHodDepartmentStaff(authUser)

      const rows = []
      for (const employee of Array.isArray(employees) ? employees : []) {
        const employeeNo = text(employee, ['No', 'EmployeeNo'])
        if (!employeeNo) continue
        const leave = await activeLeaveForEmployee(employeeNo)
        if (!leave) continue
        rows.push({
          id: employeeNo,
          employeeNo,
          employee: employeeDisplayName(employee) || text(leave, ['EmployeeName', 'StaffName']) || employeeNo,
          leaveType: text(leave, ['LeaveType', 'Leave_Type']),
          daysApplied: text(leave, ['DaysApplied', 'Days_Applied', 'NoofDays']),
          from: text(leave, ['StartDate', 'Start_Date']),
          to: text(leave, ['EndDate', 'End_Date']),
          returnDate: text(leave, ['ReturnDate', 'Return_Date']),
          status: text(leave, ['Status'], 'Posted'),
        })
      }
      res.json({ rows })
    }),
  )

  router.get(
    '/hod/employee/:employeeNo',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUser.HOD) throw portalError('HOD access required', 403)
      const employeeNo = String(req.params.employeeNo ?? '').trim()
      if (!employeeNo) throw portalError('Employee number is required', 422)
      const employee = await hodEmployeeInScope(authUser, employeeNo)
      if (!employee) throw portalError('Employee details not found', 404)
      res.json({
        employeeNo: text(employee, ['No', 'EmployeeNo']),
        firstName: text(employee, ['FirstName', 'First_Name']),
        middleName: text(employee, ['MiddleName', 'Middle_Name']),
        lastName: text(employee, ['LastName', 'Last_Name']),
        phoneNumber: text(employee, ['CellPhoneNumber', 'Home_Phone_Number', 'PhoneNo']),
        email: text(employee, ['EMail', 'E_Mail', 'Email']),
        idNumber: text(employee, ['IDNumber', 'ID_Number']),
        gender: text(employee, ['Gender']),
        contractType: text(employee, ['TypeofContract', 'Type_of_Contract']),
        jobTitle: await resolveEmployeeJobTitle(employee as never, text(employee, ['No', 'EmployeeNo'])),
        department: text(employee, ['DepartmentName', 'Department_Name'], authUser.departmentName),
        employmentDate: text(employee, ['EmploymentDate', 'DateOfJoin']),
      })
    }),
  )
  router.get(
    '/reports/store-usage',
    safe(async (_req, res) => {
      const rows = await fetchOData('QyStoreRequisitionLines').catch(() => [] as ODataRecord[])
      res.json((Array.isArray(rows) ? rows : []).map((row) => ({
        itemCode: text(row, ['No', 'ItemNo']),
        description: text(row, ['Description']),
        issuedQty: number(row, ['QuantityIssued', 'Quantity', 'QtyIssued']),
        department: text(row, ['Department', 'DepartmentName']),
        month: text(row, ['PostingDate', 'Date']),
      })))
    }),
  )
  router.get(
    '/reports/leave-balance',
    safe(async (_req, res) => {
      const [employees, leaveTypes, ledgerRows] = await Promise.all([
        fetchOData('QyHREmployee', {
          $filter: `Status eq 'Active'`,
        }).catch(() => [] as ODataRecord[]),
        fetchOData('QyHRLeaveType').catch(() => [] as ODataRecord[]),
        fetchOData('QyHRLeaveLedger').catch(() => [] as ODataRecord[]),
      ])

      const leaveTypeList = (Array.isArray(leaveTypes) ? leaveTypes : [])
        .map((row) => ({
          code: text(row, ['Code']),
          label: text(row, ['Description', 'Code']),
          days: number(row, ['Days', 'NoofDays']),
        }))
        .filter((row) => row.code)

      const ledgerByEmployeeAndType = new Map<string, { additions: number; deductions: number }>()
      for (const row of Array.isArray(ledgerRows) ? ledgerRows : []) {
        const employeeNo = text(row, ['EmployeeNo', 'Employee_No'])
        const leaveType = text(row, ['LeaveType', 'Leave_Type'])
        if (!employeeNo || !leaveType) continue
        const key = `${employeeNo}::${leaveType}`
        const totals = ledgerByEmployeeAndType.get(key) ?? { additions: 0, deductions: 0 }
        const days = number(row, ['NoofDays', 'No_of_Days'])
        if (days < 0) totals.deductions += Math.abs(days)
        else totals.additions += days
        ledgerByEmployeeAndType.set(key, totals)
      }

      res.json(
        (Array.isArray(employees) ? employees : []).map((employee) => {
          const employeeNo = text(employee, ['No', 'EmployeeNo'])
          const firstName = text(employee, ['FirstName'])
          const middleName = text(employee, ['MiddleName'])
          const lastName = text(employee, ['LastName'])
          const fullName = text(employee, ['FullName', 'Name'], [firstName, middleName, lastName].filter(Boolean).join(' '))
          return {
            employeeNo,
            name: fullName,
            department: text(employee, ['Department', 'DepartmentName', 'GlobalDimension2Code', 'ShortcutDimension2Code']),
            leaveTypes: leaveTypeList.map((leaveType) => {
              const totals = ledgerByEmployeeAndType.get(`${employeeNo}::${leaveType.code}`) ?? {
                additions: 0,
                deductions: 0,
              }
              const rawBalance =
                leaveType.code === '0001'
                  ? totals.additions - totals.deductions
                  : leaveType.days - (totals.deductions - totals.additions)
              return {
                code: leaveType.code,
                label: leaveType.label,
                balance: Math.max(0, Math.trunc(rawBalance)),
                used: Math.max(0, Math.trunc(totals.deductions - totals.additions)),
              }
            }),
          }
        }),
      )
    }),
  )
  router.get(
    '/reports/gate-pass-log',
    safe(async (_req, res) => {
      const rows = await fetchOData('QyGatePass').catch(() => [] as ODataRecord[])
      res.json((Array.isArray(rows) ? rows : []).map((row) => ({
        gatePassNo: text(row, ['GatePassNo']),
        type: text(row, ['Linkto', 'LinkTo', 'Link_To'], 'Store Issue'),
        assetTag: text(row, ['ItemNo', 'AssetTagNumber']),
        destination: text(row, ['ToLocation']),
        returnDate: text(row, ['ReturnDate'], '-'),
        status: text(row, ['Status']),
      })))
    }),
  )

  function sanitizeVoucherAttachments(v: ReturnType<typeof loadPaymentVouchers>[number]) {
    if (!v.attachments?.length) return v
    return {
      ...v,
      attachments: v.attachments.map(({ contentBase64: _drop, ...meta }) => meta),
    }
  }

  // --------------------------------------------------------------------------
  // Payment Vouchers & COO 4-Step Control Workflow
  // --------------------------------------------------------------------------
  router.get(
    '/finance/payment-vouchers/access',
    safe(async (req, res) => {
      const access = await paymentControlAccessFor(user(req))
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(access)
    }),
  )

  router.get(
    '/finance/payment-vouchers/next-ref',
    safe(async (_req, res) => {
      try {
        const result = await callSoapMethod('PortalPvNextReferenceNo', {})
        const bcRef = String(result.returnValue ?? '').trim()
        if (bcRef) {
          res.setHeader('Cache-Control', 'private, no-store')
          res.json({ nextPaymentReferenceNo: bcRef, source: 'bc' })
          return
        }
      } catch (error) {
        if (!soapMethodMissing(error, 'PortalPvNextReferenceNo')) {
          console.warn('[PV] PortalPvNextReferenceNo fallback:', error instanceof Error ? error.message : error)
        }
      }
      const vouchers = await fetchPaymentVouchersWithBc()
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ nextPaymentReferenceNo: generateNextPaymentRefNo(vouchers), source: 'portal' })
    }),
  )

  router.get(
    '/finance/payment-vouchers',
    safe(async (req, res) => {
      const vouchers = (await fetchPaymentVouchersWithBc()).map(sanitizeVoucherAttachments)
      const search = String(req.query.search ?? '').trim().toLowerCase()
      const status = String(req.query.status ?? '').trim().toLowerCase()
      const filtered = vouchers.filter((v) => {
        if (status && status !== 'all' && v.status.toLowerCase() !== status) return false
        if (search) {
          const matched =
            v.pvNo.toLowerCase().includes(search) ||
            (v.paymentReferenceNo || '').toLowerCase().includes(search) ||
            v.payeeName.toLowerCase().includes(search) ||
            v.chequeOrRefNo.toLowerCase().includes(search) ||
            v.description.toLowerCase().includes(search)
          if (!matched) return false
        }
        return true
      })
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ vouchers: filtered })
    }),
  )

  router.get(
    '/finance/payment-vouchers/:id',
    safe(async (req, res) => {
      const id = String(req.params.id ?? '')
      const voucher = findPaymentVoucherById(id)
      if (!voucher) throw portalError(`Payment Voucher ${id} not found`, 404)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  router.post(
    '/finance/payment-vouchers',
    safe(async (req, res) => {
      const authUser = user(req)
      const actorName = await resolvePortalActorFullName(authUser)
      const voucher = createOrUpdatePaymentVoucher(req.body, {
        name: actorName || authUser.displayName || authUser.name || 'Finance Staff',
        title: authUser.jobTitle || 'Finance Officer',
        employeeNo: authUser.employeeNo,
      })
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  router.post(
    '/finance/payment-vouchers/:id/submit',
    safe(async (req, res) => {
      const authUser = user(req)
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const voucher = submitPaymentVoucher(id, {
        name: actorName || authUser.displayName || authUser.name || 'Finance Staff',
        title: authUser.jobTitle || 'Finance Officer',
      })
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Step 1: Submit payment request to COO for Initial Acknowledgment before PV preparation. */
  router.post(
    '/finance/payment-vouchers/:id/submit-for-coo',
    safe(async (req, res) => {
      const authUser = user(req)
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const voucher = submitPaymentRequestForCooAck(id, {
        name: actorName || authUser.displayName || authUser.name || 'Requester',
        title: authUser.jobTitle || 'Staff',
        comments: String(req.body?.comments ?? '').trim(),
      })
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  async function syncPvExecSoapIfNeeded(
    method: string,
    pvNo: string,
    actorUserID: string,
    commentText: string,
  ) {
    const cleanNo = pvNo.trim()
    if (!cleanNo) return
    try {
      await callSoapMethod(method, {
        pvNo: cleanNo,
        actorUserID,
        commentText: commentText.slice(0, 250),
      })
    } catch (error) {
      if (soapMethodMissing(error, method)) return
      const localRecord = findPaymentVoucherById(cleanNo)
      const isSeedOrLocalOnly = Boolean(localRecord) && !localRecord?.pvNo.toUpperCase().startsWith('PV-BC') && !localRecord?.sourceDocumentNo
      const msg = error instanceof Error ? error.message : String(error)
      if (isSeedOrLocalOnly && /not found|does not exist/i.test(msg)) return
      throw error
    }
  }

  /** Step 1 -> Step 2: COO provides Initial Acknowledgment and forwards request to Liya (Payables). */
  router.post(
    '/finance/payment-vouchers/:id/coo-acknowledge',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsCoo) {
        throw portalError('Only the Chief Operating Officer (COO) can provide Initial COO Acknowledgment.', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = acknowledgePaymentByCoo(id, {
        name: actorName || authUser.displayName || authUser.name || 'COO',
        title: authUser.jobTitle || 'Chief Operating Officer',
        comments,
      })
      await syncPvExecSoapIfNeeded('PortalPvCooAcknowledge', voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Step 1 (Parallel): CEO provides Initial Acknowledgment on Payment Voucher. */
  router.post(
    '/finance/payment-vouchers/:id/ceo-acknowledge',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsCeo) {
        throw portalError('Only the Chief Executive Officer (CEO) can provide Initial CEO Acknowledgment.', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = acknowledgePaymentByExec(id, 'CEO', {
        name: actorName || authUser.displayName || authUser.name || 'CEO',
        title: authUser.jobTitle || 'Chief Executive Officer',
        comments,
      })
      await syncPvExecSoapIfNeeded('PortalPvCeoAcknowledge', voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Unified Parallel Step 1: COO or CEO Initial Acknowledgment. */
  router.post(
    '/finance/payment-vouchers/:id/exec-acknowledge',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsExec) {
        throw portalError('Only the COO or CEO can provide Initial Executive Acknowledgment.', 403)
      }
      const requestedRole = String(req.body?.role ?? '').toUpperCase()
      const role: 'COO' | 'CEO' =
        requestedRole === 'CEO' && access.canActAsCeo
          ? 'CEO'
          : requestedRole === 'COO' && access.canActAsCoo
            ? 'COO'
            : access.isCeo && !access.isCoo
              ? 'CEO'
              : 'COO'
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = acknowledgePaymentByExec(id, role, {
        name: actorName || authUser.displayName || authUser.name || role,
        title: authUser.jobTitle || (role === 'CEO' ? 'Chief Executive Officer' : 'Chief Operating Officer'),
        comments,
      })
      const method = role === 'CEO' ? 'PortalPvCeoAcknowledge' : 'PortalPvCooAcknowledge'
      await syncPvExecSoapIfNeeded(method, voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, role, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Step 2 -> Step 3: Liya / Payables prepares PV lines & submits to COO / CEO for Final Review & Approval. */
  router.post(
    '/finance/payment-vouchers/:id/prepare-pv',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canPreparePv) {
        throw portalError('Only Finance Payables (Liya) or an authorized Finance Officer can prepare and forward the PV for Final Approval.', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const voucher = preparePvAndSubmitToCoo(
        id,
        {
          name: actorName || authUser.displayName || authUser.name || 'Payables',
          title: authUser.jobTitle || 'Finance Payables Officer',
          comments: String(req.body?.comments ?? '').trim(),
        },
        req.body,
      )
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Step 3: COO performs second review of the prepared PV and grants Final Approval. */
  router.post(
    '/finance/payment-vouchers/:id/coo-final-approve',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsCoo) {
        throw portalError('Only the Chief Operating Officer (COO) can grant Final COO PV Approval.', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = finalApprovePvByCoo(id, {
        name: actorName || authUser.displayName || authUser.name || 'COO',
        title: authUser.jobTitle || 'Chief Operating Officer',
        comments,
      })
      await syncPvExecSoapIfNeeded('PortalPvCooFinalApprove', voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Step 3 (Parallel): CEO grants Final PV Approval (requires COO or CEO initial ack). */
  router.post(
    '/finance/payment-vouchers/:id/ceo-final-approve',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsCeo) {
        throw portalError('Only the Chief Executive Officer (CEO) can grant Final CEO PV Approval.', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = finalApprovePvByExec(id, 'CEO', {
        name: actorName || authUser.displayName || authUser.name || 'CEO',
        title: authUser.jobTitle || 'Chief Executive Officer',
        comments,
      })
      await syncPvExecSoapIfNeeded('PortalPvCeoFinalApprove', voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Unified Step 3 (Parallel): COO or CEO grants Final PV Approval. */
  router.post(
    '/finance/payment-vouchers/:id/exec-final-approve',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsExec) {
        throw portalError('Only the COO or CEO can grant Final Executive PV Approval.', 403)
      }
      const requestedRole = String(req.body?.role ?? '').toUpperCase()
      const role: 'COO' | 'CEO' =
        requestedRole === 'CEO' && access.canActAsCeo
          ? 'CEO'
          : requestedRole === 'COO' && access.canActAsCoo
            ? 'COO'
            : access.isCeo && !access.isCoo
              ? 'CEO'
              : 'COO'
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = finalApprovePvByExec(id, role, {
        name: actorName || authUser.displayName || authUser.name || role,
        title: authUser.jobTitle || (role === 'CEO' ? 'Chief Executive Officer' : 'Chief Operating Officer'),
        comments,
      })
      const method = role === 'CEO' ? 'PortalPvCeoFinalApprove' : 'PortalPvCooFinalApprove'
      await syncPvExecSoapIfNeeded(method, voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, role, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Step 4: COO authorizes final payment release (<= 5,000,000 ETB). */
  router.post(
    '/finance/payment-vouchers/:id/coo-authorize-release',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsCoo) {
        throw portalError('Only the Chief Operating Officer (COO) can authorize COO payment release.', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const paymentMode = req.body?.paymentMode
        ? (String(req.body.paymentMode) as 'Bank Transfer' | 'Cheque' | 'Cash')
        : undefined
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = authorizePaymentReleaseByCoo(id, {
        name: actorName || authUser.displayName || authUser.name || 'COO',
        title: authUser.jobTitle || 'Chief Operating Officer',
        paymentMode,
        releaseReference: String(req.body?.releaseReference ?? '').trim(),
        comments,
      })
      await syncPvExecSoapIfNeeded('PortalPvCooAuthorizeRelease', voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Step 4: CEO authorizes final payment release (> 5,000,000 ETB). */
  router.post(
    '/finance/payment-vouchers/:id/ceo-authorize-release',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsCeo) {
        throw portalError('Only the Chief Executive Officer (CEO) can authorize CEO payment release (> ETB 5,000,000).', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const paymentMode = req.body?.paymentMode
        ? (String(req.body.paymentMode) as 'Bank Transfer' | 'Cheque' | 'Cash')
        : undefined
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = authorizePaymentReleaseByExec(id, 'CEO', {
        name: actorName || authUser.displayName || authUser.name || 'CEO',
        title: authUser.jobTitle || 'Chief Executive Officer',
        paymentMode,
        releaseReference: String(req.body?.releaseReference ?? '').trim(),
        comments,
      })
      await syncPvExecSoapIfNeeded('PortalPvCeoAuthorizeRelease', voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Unified Step 4: routes <= 5M ETB to COO and > 5M ETB to CEO automatically (enforcing role). */
  router.post(
    '/finance/payment-vouchers/:id/exec-authorize-release',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsExec) {
        throw portalError('Only the COO or CEO can authorize final payment release.', 403)
      }
      const id = String(req.params.id ?? '')
      const existing = findPaymentVoucherById(id)
      const neededRole = existing
        ? requiredExecReleaseRole(existing.totalNet || existing.totalGross)
        : String(req.body?.role ?? '').toUpperCase() === 'CEO'
          ? 'CEO'
          : 'COO'
      if (neededRole === 'CEO' && !access.canActAsCeo) {
        throw portalError(
          `Payments over ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()} require CEO Release Authorization.`,
          403,
        )
      }
      if (neededRole === 'COO' && !access.canActAsCoo) {
        throw portalError(
          `Payments up to ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()} require COO Release Authorization.`,
          403,
        )
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const paymentMode = req.body?.paymentMode
        ? (String(req.body.paymentMode) as 'Bank Transfer' | 'Cheque' | 'Cash')
        : undefined
      const comments = String(req.body?.comments ?? '').trim()
      const voucher = authorizePaymentReleaseByExec(id, neededRole, {
        name: actorName || authUser.displayName || authUser.name || neededRole,
        title: authUser.jobTitle || (neededRole === 'CEO' ? 'Chief Executive Officer' : 'Chief Operating Officer'),
        paymentMode,
        releaseReference: String(req.body?.releaseReference ?? '').trim(),
        comments,
      })
      const method = neededRole === 'CEO' ? 'PortalPvCeoAuthorizeRelease' : 'PortalPvCooAuthorizeRelease'
      await syncPvExecSoapIfNeeded(method, voucher.pvNo, authUser.userID, comments)
      res.json({ ok: true, role: neededRole, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  /** Complete disbursement after COO Payment Release Authorization. */
  router.post(
    '/finance/payment-vouchers/:id/mark-paid',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canPreparePv && !access.canActAsExec) {
        throw portalError('Only Payables, COO, or CEO can complete payment disbursement.', 403)
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const voucher = completePaymentDisbursement(id, {
        name: actorName || authUser.displayName || authUser.name || 'Payables',
        title: authUser.jobTitle || 'Finance Officer',
        releaseReference: String(req.body?.releaseReference ?? '').trim(),
        comments: String(req.body?.comments ?? '').trim(),
      })
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  router.post(
    '/finance/payment-vouchers/:id/approve',
    safe(async (req, res) => {
      const authUser = user(req)
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const voucher = approvePaymentVoucher(id, {
        name: actorName || authUser.displayName || authUser.name || 'Finance Approver',
        title: authUser.jobTitle || 'Finance & Administration',
        comments: req.body?.comments,
        step: req.body?.step,
      })
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  router.post(
    '/finance/payment-vouchers/:id/reject',
    safe(async (req, res) => {
      const authUser = user(req)
      const actorName = await resolvePortalActorFullName(authUser)
      const id = String(req.params.id ?? '')
      const voucher = rejectPaymentVoucher(id, {
        name: actorName || authUser.displayName || authUser.name || 'Finance Approver',
        title: authUser.jobTitle || 'Finance & Administration',
        reason: String(req.body?.reason ?? '').trim(),
      })
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  router.post(
    '/finance/payment-vouchers/:id/attachments',
    safe(async (req, res) => {
      const authUser = user(req)
      const id = String(req.params.id ?? '')
      const validated = validatePortalAttachment(req.body ?? {})
      const rawBuf = Buffer.from(validated.contentBase64, 'base64')
      const actorName = await resolvePortalActorFullName(authUser)
      const voucher = addPaymentVoucherAttachment(id, {
        fileName: validated.fileName,
        fileType: String(req.body?.fileType ?? '').trim() || 'application/octet-stream',
        size: Number(req.body?.size ?? 0) || rawBuf.byteLength,
        description: validated.description,
        uploadedBy: actorName || authUser.userID,
        contentBase64: validated.contentBase64,
      })
      res.status(201).json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  router.get(
    '/finance/payment-vouchers/:id/attachments/:attachmentId/download',
    safe(async (req, res) => {
      const id = String(req.params.id ?? '')
      const attachmentId = String(req.params.attachmentId ?? '')
      const voucher = findPaymentVoucherById(id)
      const att = voucher?.attachments?.find((a) => a.id === attachmentId)
      if (!att || !att.contentBase64) throw portalError('Attachment not found', 404)
      const buf = Buffer.from(att.contentBase64, 'base64')
      res.setHeader('Content-Type', att.fileType || 'application/octet-stream')
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(att.fileName)}"`)
      res.send(buf)
    }),
  )

  router.delete(
    '/finance/payment-vouchers/:id/attachments/:attachmentId',
    safe(async (req, res) => {
      const id = String(req.params.id ?? '')
      const attachmentId = String(req.params.attachmentId ?? '')
      const voucher = deletePaymentVoucherAttachment(id, attachmentId)
      res.json({ ok: true, voucher: sanitizeVoucherAttachments(voucher) })
    }),
  )

  router.delete(
    '/finance/payment-vouchers/:id',
    safe(async (req, res) => {
      const id = String(req.params.id ?? '')
      const deleted = deletePaymentVoucher(id)
      if (!deleted) throw portalError(`Payment Voucher ${id} not found`, 404)
      res.json({ ok: true })
    }),
  )

  // --------------------------------------------------------------------------
  // Universal 2-Stage Parallel COO/CEO Exec Gate (Employee Advances, Salary Advances, Staff Claims)
  // --------------------------------------------------------------------------

  router.get(
    '/finance/exec-payment-gate',
    safe(async (req, res) => {
      const authUser = user(req)
      const moduleParam = String(req.query.moduleType ?? '').trim() as ExecPaymentModuleType | ''
      const moduleFilter =
        moduleParam === 'imprest' || moduleParam === 'salaryAdvance' || moduleParam === 'staffClaim'
          ? moduleParam
          : undefined
      const items = await listExecPaymentGateItems(moduleFilter)
      const access = await paymentControlAccessFor(authUser)
      const visible =
        access.isFinanceReviewer || access.canActAsExec
          ? items
          : items.filter((item) => item.employeeNo.toUpperCase() === String(authUser.employeeNo ?? '').trim().toUpperCase())
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        items: visible,
        execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB,
      })
    }),
  )

  router.get(
    '/finance/exec-payment-gate/:moduleType/:docNo',
    safe(async (req, res) => {
      const authUser = user(req)
      const moduleType = String(req.params.moduleType ?? '') as ExecPaymentModuleType
      const docNo = String(req.params.docNo ?? '').trim().toUpperCase()
      if (!['imprest', 'salaryAdvance', 'staffClaim'].includes(moduleType)) {
        throw portalError('Unsupported Exec Gate moduleType.', 400)
      }
      const item = await getExecPaymentGateItem(moduleType, docNo)
      const access = await paymentControlAccessFor(authUser)
      if (
        item &&
        !access.isFinanceReviewer &&
        !access.canActAsExec &&
        item.employeeNo.toUpperCase() !== String(authUser.employeeNo ?? '').trim().toUpperCase()
      ) {
        throw portalError('You do not have permission to view this payment gate item.', 403)
      }
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ item, execReleaseLimitEtb: EXEC_RELEASE_LIMIT_ETB })
    }),
  )

  router.post(
    '/finance/exec-payment-gate/acknowledge',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsExec) {
        throw portalError('Only the COO or CEO can record Stage 1 Executive Acknowledgment.', 403)
      }
      const requestedRole = String(req.body?.role ?? '').toUpperCase()
      const role: 'COO' | 'CEO' =
        requestedRole === 'CEO' && access.canActAsCeo
          ? 'CEO'
          : requestedRole === 'COO' && access.canActAsCoo
            ? 'COO'
            : access.isCeo && !access.isCoo
              ? 'CEO'
              : 'COO'
      const parsed = parseExecGateItemId(
        String(req.body?.id ?? req.body?.docNo ?? ''),
        req.body?.moduleType as ExecPaymentModuleType | undefined,
      )
      const actorName = await resolvePortalActorFullName(authUser)
      const result = await acknowledgeExecPaymentGateItem(parsed.moduleType, parsed.docNo, {
        role,
        actorUserId: authUser.userID,
        actorName: actorName || authUser.displayName || authUser.name || role,
        comments: String(req.body?.comments ?? '').trim(),
      })
      res.json({ ok: true, role, ...result })
    }),
  )

  router.post(
    '/finance/exec-payment-gate/authorize-release',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsExec) {
        throw portalError('Only the COO or CEO can authorize Stage 2 Payment Release.', 403)
      }
      const parsed = parseExecGateItemId(
        String(req.body?.id ?? req.body?.docNo ?? ''),
        req.body?.moduleType as ExecPaymentModuleType | undefined,
      )
      const existing = await getExecPaymentGateItem(parsed.moduleType, parsed.docNo)
      const requestedRole = String(req.body?.role ?? '').toUpperCase()
      const role: 'COO' | 'CEO' = existing
        ? existing.requiredReleaseRole
        : requestedRole === 'CEO'
          ? 'CEO'
          : access.isCeo && !access.isCoo
            ? 'CEO'
            : 'COO'
      if (role === 'CEO' && !access.canActAsCeo) {
        throw portalError(
          `Payments over ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()} require CEO Release Authorization.`,
          403,
        )
      }
      if (role === 'COO' && !access.canActAsCoo) {
        throw portalError(
          `Payments up to ETB ${EXEC_RELEASE_LIMIT_ETB.toLocaleString()} require COO Release Authorization.`,
          403,
        )
      }
      const actorName = await resolvePortalActorFullName(authUser)
      const result = await authorizeReleaseExecPaymentGateItem(parsed.moduleType, parsed.docNo, {
        role,
        actorUserId: authUser.userID,
        actorName: actorName || authUser.displayName || authUser.name || role,
        comments: String(req.body?.comments ?? '').trim(),
      })
      res.json({ ok: true, role, ...result })
    }),
  )

  // --------------------------------------------------------------------------
  // BC 1.0.3.735: Unified ESSP-Only Executive Inbox (CEO / COO / FAD)
  // --------------------------------------------------------------------------

  router.get(
    '/finance/exec-inbox',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      const fallbackRole: ExecActorRole = access.isCeo
        ? 'CEO'
        : access.isCoo
          ? 'COO'
          : access.isFad
            ? 'FAD'
            : 'USER'
      if (!access.isFinanceReviewer && !access.canActAsExec) {
        res.setHeader('Cache-Control', 'private, no-store')
        res.json(emptyExecPendingQueue(authUser.userID, fallbackRole, true))
        return
      }
      const queue = await fetchExecPendingQueue(authUser.userID, fallbackRole)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json(queue)
    }),
  )

  router.get(
    '/finance/exec-inbox/pv/:pvNo',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer && !access.canActAsExec) {
        throw portalError('You do not have permission to view full Payment Voucher details.', 403)
      }
      const pvNo = String(req.params.pvNo ?? '').trim().toUpperCase()
      const detail = await fetchBcPvDetail(pvNo)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ voucher: detail })
    }),
  )

  router.get(
    '/finance/exec-inbox/pv/:pvNo/pdf',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.isFinanceReviewer && !access.canActAsExec) {
        throw portalError('You do not have permission to preview this Payment Voucher PDF.', 403)
      }
      const pvNo = String(req.params.pvNo ?? '').trim().toUpperCase()
      const { fileName, buffer } = await generateBcPvPdf(pvNo, authUser.userID)
      const download = String(req.query.download ?? '') === '1'
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${fileName}"`)
      res.setHeader('Cache-Control', 'private, no-store')
      res.send(buffer)
    }),
  )

  router.post(
    '/finance/exec-inbox/pv/:pvNo/approve-and-release',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsExec) {
        throw portalError('Only the COO or CEO can approve and release a Payment Voucher.', 403)
      }
      const pvNo = String(req.params.pvNo ?? '').trim().toUpperCase()
      const detail = await fetchBcPvDetail(pvNo)
      if (detail.requiredRole === 'CEO' && !access.canActAsCeo) {
        throw portalError(
          `Payment Voucher ${pvNo} exceeds ETB ${detail.execLimitEtb.toLocaleString()} and requires CEO approval.`,
          403,
        )
      }
      if (detail.requiredRole === 'COO' && !access.canActAsCoo) {
        throw portalError(
          `Payment Voucher ${pvNo} is within ETB ${detail.execLimitEtb.toLocaleString()} and requires COO approval.`,
          403,
        )
      }
      const commentText = String(req.body?.commentText ?? req.body?.comments ?? '').trim()
      const result = await approveAndReleaseBcPv(pvNo, authUser.userID, commentText)
      res.json({ ...result, requiredRole: detail.requiredRole })
    }),
  )

  router.post(
    '/finance/exec-inbox/pv/:pvNo/return',
    safe(async (req, res) => {
      const authUser = user(req)
      const access = await paymentControlAccessFor(authUser)
      if (!access.canActAsExec) {
        throw portalError('Only the COO or CEO can return a Payment Voucher to Payables.', 403)
      }
      const pvNo = String(req.params.pvNo ?? '').trim().toUpperCase()
      const commentText = String(req.body?.commentText ?? req.body?.comments ?? '').trim()
      if (!commentText) {
        throw portalError(`Enter a reason before returning Payment Voucher ${pvNo} to Payables.`, 422)
      }
      const detail = await fetchBcPvDetail(pvNo)
      if (detail.requiredRole === 'CEO' && !access.canActAsCeo) {
        throw portalError(
          `Payment Voucher ${pvNo} exceeds ETB ${detail.execLimitEtb.toLocaleString()} and requires CEO action.`,
          403,
        )
      }
      if (detail.requiredRole === 'COO' && !access.canActAsCoo) {
        throw portalError(
          `Payment Voucher ${pvNo} is within ETB ${detail.execLimitEtb.toLocaleString()} and requires COO action.`,
          403,
        )
      }
      const result = await returnBcPvToPayables(pvNo, authUser.userID, commentText)
      res.json({ ...result, requiredRole: detail.requiredRole })
    }),
  )

  for (const [slug, action] of [
    ['acknowledge', 'acknowledge'],
    ['authorize-release', 'authorizeRelease'],
    ['approve-and-release', 'approveAndRelease'],
  ] as const) {
    router.post(
      `/finance/exec-inbox/payroll/${slug}`,
      safe(async (req, res) => {
        const authUser = user(req)
        const access = await paymentControlAccessFor(authUser)
        if (!access.canActAsExec) {
          throw portalError('Only the COO or CEO can approve Payroll Sent to Finance.', 403)
        }
        const key = {
          payrollKind: String(req.body?.payrollKind ?? '').trim(),
          periodCode: String(req.body?.periodCode ?? '').trim(),
          projectNo: String(req.body?.projectNo ?? '').trim(),
          region: String(req.body?.region ?? '').trim(),
        }
        const commentText = String(req.body?.commentText ?? req.body?.comments ?? '').trim()
        const result = await payrollExecAction(action, key, authUser.userID, commentText)
        res.json(result)
      }),
    )
  }

  return router
}
