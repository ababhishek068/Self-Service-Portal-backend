import { authDelete, authGet, authHttp, authPost } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'
import type { PortalRequest } from '@/types/erp.types'

export interface LeaveType {
  code: string
  description: string
  days: number
  isHourly: boolean
  isAnnual: boolean
  unlimitedDays: boolean
  maximumApplicationDays: number | null
  requiresMedicalAttachment?: boolean
  requiresFamilyMember?: boolean
  requiresDeliveryDate?: boolean
  requiresWeddingAttachment?: boolean
}

export interface LeaveBalance {
  balance: number
  entitlement?: number
  allocatedDays?: number | null
  /** Gross full-year entitlement plus carry forward; informational only. */
  totalAvailableLeaveBalance?: number | null
  /** Accrued To-Date minus Taken To-Date; the only annual application limit. */
  availableLeaveBalance?: number | null
  currentLeaveBalance?: number | null
  earnedLeaveDays?: number | null
  carryForwardBalance?: number | null
  totalLeaveTakenToDate?: number | null
  leaveAccruedToDate?: number | null
  balanceSource?:
    | 'employeeCardAvailable'
    | 'employeeCardAccruedLimit'
    | 'unavailable'
    | 'leaveLedger'
    | 'leaveTypeSetup'
  isAnnual?: boolean
  unlimitedDays?: boolean
  maximumApplicationDays?: number | null
  applicationLimit?: number | null
  pendingCount: number
  isHourly: boolean
}

function finiteLeaveNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Annual remain balance (what the employee may request):
 * Leave Accrued To-Date − Taken, where Accrued To-Date is already
 * Carry Forward + Accrued Days from the balance API.
 */
export function resolveApplicableLeaveBalance(data: LeaveBalance) {
  if (data.isAnnual) {
    const accruedToDate = finiteLeaveNumber(data.leaveAccruedToDate ?? data.earnedLeaveDays)
    const rawTaken = finiteLeaveNumber(data.totalLeaveTakenToDate)
    const taken = rawTaken === null ? null : Math.abs(rawTaken)
    if (accruedToDate !== null && taken !== null) {
      return Math.max(0, Math.round((accruedToDate - taken) * 100) / 100)
    }
    const explicit = finiteLeaveNumber(data.availableLeaveBalance)
    if (explicit !== null) return Math.max(0, explicit)
    // Fail closed for annual leave when Taken To-Date and an explicit Available
    // value are both missing. Accrued To-Date alone is never an application limit.
    return 0
  }

  const explicit = finiteLeaveNumber(data.availableLeaveBalance)
  if (explicit !== null) return explicit

  const applicationLimit = finiteLeaveNumber(data.applicationLimit)
  if (applicationLimit !== null) return applicationLimit
  const current = finiteLeaveNumber(data.currentLeaveBalance ?? data.balance)
  return current ?? 0
}

export interface AnnualLeaveFigures {
  entitlement: number | null
  carryForward: number | null
  totalAvailable: number | null
  accruedToDate: number | null
  takenToDate: number | null
  available: number
}

export function resolveAnnualLeaveFigures(data: LeaveBalance): AnnualLeaveFigures {
  const entitlement = finiteLeaveNumber(data.entitlement ?? data.allocatedDays)
  const carryForward = finiteLeaveNumber(data.carryForwardBalance)
  const rawTakenToDate = finiteLeaveNumber(data.totalLeaveTakenToDate)
  const takenToDate = rawTakenToDate === null ? null : Math.abs(rawTakenToDate)
  const explicitTotal = finiteLeaveNumber(data.totalAvailableLeaveBalance)
  const totalAvailable =
    explicitTotal ??
    (entitlement !== null
      ? Math.max(0, entitlement + (carryForward ?? 0))
      : null)

  return {
    entitlement,
    carryForward,
    totalAvailable,
    accruedToDate: finiteLeaveNumber(data.leaveAccruedToDate ?? data.earnedLeaveDays),
    takenToDate,
    available: resolveApplicableLeaveBalance(data),
  }
}

export async function getLeaveBalance(typeCode: string): Promise<LeaveBalance> {
  requireAuthApiUrl()
  return authGet<LeaveBalance>(`/api/leave/balance/${encodeURIComponent(typeCode)}`)
}

export async function fetchLeaveTypes(): Promise<LeaveType[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{
    rows: Array<{
      Code: string
      Description: string
      Days: number
      Hourly?: boolean
      Annual?: boolean
      UnlimitedDays?: boolean
      MaximumApplicationDays?: number | null
      RequiresMedicalAttachment?: boolean
      RequiresFamilyMember?: boolean
      RequiresDeliveryDate?: boolean
      RequiresWeddingAttachment?: boolean
    }>
  }>('/api/leave/types')
  return rows.map((row) => ({
    code: row.Code,
    description: row.Description,
    days: row.Days,
    isHourly: Boolean(row.Hourly),
    isAnnual: Boolean(row.Annual),
    unlimitedDays: Boolean(row.UnlimitedDays),
    maximumApplicationDays:
      row.MaximumApplicationDays !== null &&
      row.MaximumApplicationDays !== undefined &&
      Number.isFinite(Number(row.MaximumApplicationDays))
        ? Number(row.MaximumApplicationDays)
        : null,
    requiresMedicalAttachment: Boolean(row.RequiresMedicalAttachment),
    requiresFamilyMember: Boolean(row.RequiresFamilyMember),
    requiresDeliveryDate: Boolean(row.RequiresDeliveryDate),
    requiresWeddingAttachment: Boolean(row.RequiresWeddingAttachment),
  }))
}

export async function fetchRelievers(): Promise<Array<{ value: string; label: string }>> {
  requireAuthApiUrl()
  const { rows } = await authGet<{
    rows: Array<{
      No: string
      EmployeeNo?: string
      Employee_No?: string
      FirstName?: string
      First_Name?: string
      MiddleName?: string
      Middle_Name?: string
      LastName?: string
      Last_Name?: string
      Name?: string
      EmployeeName?: string
      JobTitle?: string
      Job_Title?: string
    }>
  }>('/api/leave/relievers')
  return rows
    .map((r) => {
      const value = r.No || r.EmployeeNo || r.Employee_No || ''
      const name =
        r.Name ||
        r.EmployeeName ||
        [r.FirstName ?? r.First_Name, r.MiddleName ?? r.Middle_Name, r.LastName ?? r.Last_Name]
          .filter(Boolean)
          .join(' ')
      const jobTitle = r.JobTitle || r.Job_Title || ''
      const titleSuffix = jobTitle ? ` · ${jobTitle}` : ''
      return {
        value,
        label: `${value}${name ? ` - ${name}` : ''}${titleSuffix}`.trim(),
      }
    })
    .filter((row) => row.value)
}

export interface LeaveDates {
  endDate: string
  returnDate: string
  /** True when the start date is not a working day (a Sunday; Saturday is half a working day). */
  isWeekend: boolean
  message?: string
}

export async function getLeaveDates(
  typeCode: string,
  appliedDays: number,
  startISO: string,
  whetherIsHalfDay: '0' | '1' | '2' = '0',
): Promise<LeaveDates> {
  requireAuthApiUrl()
  const path =
    `/api/leave/dates/${encodeURIComponent(typeCode)}/${encodeURIComponent(
      String(appliedDays),
    )}/${encodeURIComponent(startISO)}/${encodeURIComponent(whetherIsHalfDay)}`
  return authGet<LeaveDates>(path)
}

export interface LeaveListRow {
  ApplicationCode: string
  LeaveType: string
  LeaveTypeCode?: string
  ApplicationDate?: string
  DaysApplied?: number
  StartDate?: string
  EndDate?: string
  ReturnDate?: string
  ExpectedReturnDate?: string
  DeliveryDate?: string
  FamilyMember?: string
  RelieverName?: string
  Status: string
}

export async function listLeaveRequests(): Promise<LeaveListRow[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows: LeaveListRow[] }>('/api/leave')
  return rows
}

export async function listLeaveRequestsSilently(): Promise<LeaveListRow[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows: LeaveListRow[] }>(
    '/api/leave',
    { silent: true } as Parameters<typeof authGet>[1],
  )
  return rows
}

export async function fetchLeaveRequestDetail(
  requestNo: string,
  opts?: { silent?: boolean },
): Promise<PortalRequest> {
  requireAuthApiUrl()
  return authGet<PortalRequest>(
    `/api/leave/request/${encodeURIComponent(requestNo)}`,
    // `silent` opts this call out of the global loading indicator (used by the
    // background status reconcile so it doesn't flash the loader every poll).
    opts?.silent ? ({ silent: true } as Parameters<typeof authGet>[1]) : undefined,
  )
}

export interface SubmitLeaveInput {
  leaveType: string
  appliedDays: number
  startDate: string
  isHalfDayLeave: '0' | '1' | '2'
  reliever?: string
  reason: string
  fullReason?: string
  flexibleSchedule?: unknown[]
  endDate?: string
  returnDate?: string
  /** Mourning Leave only — ERP "Family Member" option (e.g. "Father"). Drives BC's mourning-days calc. */
  familyMember?: string
  /** Maternity/prenatal leave — expected delivery date; BC derives start/end/return. */
  deliveryDate?: string
  /** When false, leave stays Open so attachments can be uploaded before approval. */
  requestApproval?: boolean
}

/**
 * ERP "Family Member" options for Mourning Leave (HR Leave Application field 56). The value must
 * match the ERP option exactly; BC maps it to the Mourning Leave Setup number-of-days.
 */
export const LEAVE_FAMILY_MEMBER_OPTIONS = [
  'Aunt',
  'Brother',
  'Child',
  'Father',
  'Father-in-law',
  'Grand-Parents',
  'Mother',
  'Mother-in-Law',
  'Sister',
  'Step-Dad',
  'Step-Mom',
  'Inlaw',
  'Uncle',
] as const

export interface SubmitLeaveResult {
  ok: boolean
  message: string
  returnValue?: string
  documentNo?: string
  request?: PortalRequest
}

export async function submitLeaveRequest(input: SubmitLeaveInput): Promise<SubmitLeaveResult> {
  requireAuthApiUrl()
  return authPost<SubmitLeaveResult>('/api/leave', input)
}

export async function cancelLeaveRequest(no: string): Promise<{
  ok: boolean
  message: string
  status?: string
  confirmedInBc?: boolean
  approvalSteps?: PortalRequest['approvalSteps']
}> {
  requireAuthApiUrl()
  return authPost<{
    ok: boolean
    message: string
    status?: string
    confirmedInBc?: boolean
    approvalSteps?: PortalRequest['approvalSteps']
  }>('/api/leave/cancel', { no })
}

export async function postLeaveRequest(no: string): Promise<{
  ok: boolean
  message: string
  status?: string
}> {
  requireAuthApiUrl()
  return authPost<{ ok: boolean; message: string; status?: string }>(
    `/api/leave/${encodeURIComponent(no)}/post`,
    {},
  )
}

export async function deleteLeaveRequest(no: string): Promise<{
  ok: boolean
  message: string
}> {
  requireAuthApiUrl()
  return authDelete<{ ok: boolean; message: string }>(
    `/api/leave/${encodeURIComponent(no)}`,
  )
}

export interface LeaveApprovalDiagnostic {
  soapReturnValue: string
  byDoc: number
  senderAll: number
  senderMatches: number
  headerStatus: string
  headerApprovalStatus: string
  senderDocs: Array<{
    no: string
    status: string
    tableId: number | string | null
    sender: string
    approver: string
  }>
}

export async function requestLeaveApproval(no: string): Promise<{
  ok: boolean
  message: string
  status?: string
  confirmedInBc?: boolean
  requestId?: string
  approvalSteps?: PortalRequest['approvalSteps']
  diagnostic?: LeaveApprovalDiagnostic
}> {
  requireAuthApiUrl()
  return authPost<{
    ok: boolean
    message: string
    status?: string
    confirmedInBc?: boolean
    requestId?: string
    approvalSteps?: PortalRequest['approvalSteps']
    diagnostic?: LeaveApprovalDiagnostic
  }>(
    '/api/leave/approval',
    { no },
  )
}

export async function uploadLeaveDocumentAttachment(
  documentNo: string,
  attachment: {
    fileName: string
    fileType: string
    size: number
    contentBase64: string
    description?: string
  },
): Promise<{ ok: boolean }> {
  requireAuthApiUrl()
  return authPost<{ ok: boolean }>(
    `/api/leave/${encodeURIComponent(documentNo)}/attachments`,
    {
      ...attachment,
      description: attachment.description || attachment.fileName.replace(/\.[^.]+$/, '') || 'Leave Attachment',
    },
  )
}

export interface LeaveScheduleRow {
  id: string
  applicationCode: string
  employeeNo: string
  employeeName: string
  jobTitle: string
  leaveType: string
  daysApplied: number | null
  startDate: string
  endDate: string
  returnDate: string
  status: string
  isSelf: boolean
}

export async function fetchLeaveSchedule(scope: 'self' | 'department' = 'department'): Promise<LeaveScheduleRow[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows: LeaveScheduleRow[] }>('/api/leave/schedule', {
    params: { scope },
  })
  return rows
}

export async function fetchLeaveApprovalRoute(): Promise<PortalRequest['approvalSteps']> {
  requireAuthApiUrl()
  const { steps } = await authGet<{ steps: PortalRequest['approvalSteps'] }>('/api/leave/approval-route')
  return steps
}

export async function downloadLeaveStatement(
  leaveType: string,
  onProgress?: (progress: number) => void,
  viewer?: Window | null,
): Promise<void> {
  requireAuthApiUrl()
  const response = await authHttp.get<Blob>('/api/leave/statement', {
    params: { leaveType },
    responseType: 'blob',
    onDownloadProgress: (event) => {
      if (event.total) onProgress?.(Math.min(95, Math.round((event.loaded / event.total) * 95)))
      else if (event.loaded > 0) onProgress?.(72)
    },
  })
  onProgress?.(100)
  const url = URL.createObjectURL(response.data)
  // Show the statement right away: navigate the tab the caller reserved during the click
  // (popup-safe), or fall back to opening a new one.
  if (viewer && !viewer.closed) viewer.location.href = url
  else window.open(url, '_blank', 'noopener')
  // Still save a copy to the user's Downloads folder.
  const link = document.createElement('a')
  link.href = url
  link.download = `leave-statement-${leaveType}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoke later so the opened viewer tab has time to load the blob.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
