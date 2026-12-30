import type { ODataRecord } from './bcClient.js'
import { fetchOData, odataString } from './bcClient.js'
import {
  currentLeaveApplicationApprovalEntries,
  latestLeaveApprovalCycleEntries,
  leaveDraftNotYetSubmitted,
  resolveLeaveStatus,
  statusFromBc,
} from './erpMappings.js'

function text(row: ODataRecord, keys: string[], fallback = '') {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') return String(value)
  }
  return fallback
}

function number(row: ODataRecord, keys: string[], fallback = 0) {
  const value = text(row, keys)
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function mapApprovalSteps(value: unknown) {
  const rows = Array.isArray(value) ? (value as ODataRecord[]) : []
  return rows
    .map((row, index) => {
      const rawStatus = text(row, ['Status'], 'Pending Approval')
      const approverId = text(row, ['ApproverID', 'ApproverEmployeeNo'])
      const explicitApproverName = text(row, ['ApproverName'])
      const status =
        rawStatus === 'Open'
          ? 'Pending Approval'
          : rawStatus === 'Created'
            ? 'Submitted'
            : rawStatus
      return {
        id: text(row, ['EntryNo', 'Entry_No'], `approval-${index}`),
        actorEmployeeNo: approverId,
        actorName:
          explicitApproverName ||
          approverId ||
          'No approver assigned in Business Central',
        role: text(
          row,
          ['Role', 'ApproverJobTitle', 'JobTitle', 'Job_Title', 'Designation'],
          approverId ? 'Approver' : 'Awaiting BC workflow approver',
        ),
        status,
        timestamp: text(row, ['DateTimeSentforApproval', 'DueDate', 'Date']),
        note: text(row, ['Comment', 'Comments']),
        sequenceNo: number(row, ['SequenceNo', 'Sequence_No'], index + 1),
      }
    })
    .sort((left, right) => left.sequenceNo - right.sequenceNo)
}

/**
 * BC sometimes returns a later sequence as Approved while an earlier step is still
 * pending. For sequential workflows, downstream steps must not appear complete
 * until all prior steps are approved.
 */
export function normalizeSequentialApprovalStatuses(
  steps: ReturnType<typeof mapApprovalSteps>,
) {
  const ordered = [...steps].sort((left, right) => left.sequenceNo - right.sequenceNo)
  // Steps sharing a sequence number are PARALLEL approvers (e.g. two seq-1
  // members of a workflow user group) — one approving must not be clamped
  // because its sibling is still pending. Only clamp a step when an EARLIER
  // sequence group is incomplete.
  let priorSequencesComplete = true
  let currentSequence: number | undefined
  let currentSequenceComplete = true
  return ordered.map((step) => {
    if (step.sequenceNo !== currentSequence) {
      priorSequencesComplete = priorSequencesComplete && currentSequenceComplete
      currentSequence = step.sequenceNo
      currentSequenceComplete = true
    }
    const completed = ['Approved', 'Submitted'].includes(step.status)
    if (!completed) currentSequenceComplete = false
    if (completed && !priorSequencesComplete) {
      return { ...step, status: 'Pending Approval' }
    }
    return step
  })
}

export function mapApprovalStepsWithSequence(value: unknown) {
  return normalizeSequentialApprovalStatuses(mapApprovalSteps(value))
}

export function fallbackApprovalStepsFromHeader(row: ODataRecord, mappedStatus: string) {
  if (!['Pending Approval', 'Approved', 'Rejected'].includes(mappedStatus)) return []

  const { approverId, approverName } = discoverApproverFromLeaveRow(row)
  if (approverId || approverName) {
    return mapApprovalSteps([
      {
        ApproverID: approverId,
        ApproverName: approverName,
        Status: mappedStatus,
        SequenceNo: 1,
      },
    ])
  }

  if (mappedStatus === 'Pending Approval') {
    return mapApprovalSteps([
      {
        Status: 'Pending Approval',
        SequenceNo: 1,
        Role: 'Approver',
        ApproverName: 'Awaiting approver assignment',
        Comment: 'Submitted for approval in Business Central',
      },
    ])
  }

  return []
}

export function discoverApproverFromLeaveRow(row: ODataRecord) {
  const approverId = text(row, [
    'ApproverID',
    'ApproverEmployeeNo',
    'Approver_Employee_No',
    'CurrentApproverID',
    'Current_Approver_ID',
    'ApproverUserID',
    'Approver_User_ID',
    'ApproverNo',
    'Approver_No',
    'ApproverCode',
    'Approver_Code',
  ])
  let approverName = text(row, [
    'ApproverName',
    'Approver_Name',
    'CurrentApproverName',
    'Current_Approver_Name',
    'ApproverEmployeeName',
    'Approver_Employee_Name',
  ])

  if (!approverId) {
    for (const [key, value] of Object.entries(row)) {
      if (value === undefined || value === null || String(value).trim() === '') continue
      const normalized = key.toLowerCase().replace(/[_\s]/g, '')
      if (normalized.includes('reliever')) continue
      if (
        normalized.includes('approverid') ||
        normalized === 'approverno' ||
        normalized === 'approvercode' ||
        normalized === 'currentapproverid'
      ) {
        return {
          approverId: String(value).trim(),
          approverName: approverName || String(value).trim(),
        }
      }
      if (normalized.includes('approvername')) {
        approverName = String(value).trim()
      }
    }
  }

  return { approverId, approverName: approverName || approverId }
}

/** A pending leave must not show its direct approver as already Approved. */
function stepsForLeaveDocument<T extends { status: string }>(row: ODataRecord, steps: T[]): T[] {
  const documentStatus = statusFromBc(text(row, ['Status', 'DocumentStatus']))
  if (documentStatus !== 'Pending Approval') return steps
  return steps.map((step) =>
    step.status === 'Approved' ? { ...step, status: 'Pending Approval' } : step,
  )
}

export function resolveLeaveApprovalSteps(
  row: ODataRecord,
  approvalEntries: ODataRecord[],
  _documentNo = '',
) {
  if (leaveDraftNotYetSubmitted(row)) return []

  const scopedEntries = latestLeaveApprovalCycleEntries(
    currentLeaveApplicationApprovalEntries(row, approvalEntries),
  )
  const resolvedStatus = resolveLeaveStatus(row, approvalEntries)
  const steps = mapApprovalStepsWithSequence(scopedEntries)
  if (steps.length > 0) return stepsForLeaveDocument(row, steps)

  if (['Pending Approval', 'Approved', 'Rejected'].includes(resolvedStatus)) {
    return stepsForLeaveDocument(row, fallbackApprovalStepsFromHeader(row, resolvedStatus))
  }

  return []
}

export interface LeaveApproverContext {
  employeeNo?: string
  userID?: string
  department?: string
}

async function resolveApproverEmployeeRecord(approverId: string): Promise<ODataRecord | null> {
  const trimmed = approverId.trim()
  if (!trimmed) return null

  // 1. Direct employee number match (HrEmployee.Query exposes `No`, not `EmployeeNo`).
  const byNo = (await fetchOData('QyHREmployee', {
    $filter: `No eq '${odataString(trimmed)}'`,
    $top: 1,
  }).catch(() => [])) as ODataRecord[] | null
  if (Array.isArray(byNo) && byNo.length > 0) return byNo[0]!

  // 2. Authoritative BC User Setup mapping: UserID -> EmployeeNo -> QyHREmployee.No.
  const userRows = (await fetchOData('QyUserSetup', {
    $filter: `UserID eq '${odataString(trimmed)}'`,
    $top: 1,
  }).catch(() => [])) as ODataRecord[] | null
  if (Array.isArray(userRows) && userRows.length > 0) {
    const employeeNo = text(userRows[0]!, ['EmployeeNo', 'Employee_No'])
    if (employeeNo) {
      const empRows = (await fetchOData('QyHREmployee', {
        $filter: `No eq '${odataString(employeeNo)}'`,
        $top: 1,
      }).catch(() => [])) as ODataRecord[] | null
      if (Array.isArray(empRows) && empRows.length > 0) return empRows[0]!
    }
  }

  // 3. Fallback: match HR-Employee.UserID directly when User Setup omits EmployeeNo.
  const byUserId = (await fetchOData('QyHREmployee', {
    $filter: `UserID eq '${odataString(trimmed)}'`,
    $top: 1,
  }).catch(() => [])) as ODataRecord[] | null
  if (Array.isArray(byUserId) && byUserId.length > 0) return byUserId[0]!

  return null
}

function employeeRecordDisplayName(employee: ODataRecord): string {
  return text(
    employee,
    ['FullName', 'Name', 'EmployeeName'],
    [text(employee, ['FirstName']), text(employee, ['MiddleName']), text(employee, ['LastName'])]
      .filter(Boolean)
      .join(' '),
  )
}

function employeeRecordRoleLabel(employee: ODataRecord): string {
  return text(employee, ['JobTitle', 'Job_Title', 'Designation', 'Position'])
}

export async function enrichMappedApprovalSteps(steps: ReturnType<typeof mapApprovalSteps>) {
  const enriched: ReturnType<typeof mapApprovalSteps> = []
  for (const step of steps) {
    const actorId = step.actorEmployeeNo.trim()
    const needsName =
      Boolean(actorId) &&
      (!step.actorName ||
        step.actorName === actorId ||
        step.actorName === step.actorEmployeeNo ||
        step.actorName === 'Awaiting approver assignment')
    const needsRole = step.role === 'Approver' || step.role === actorId
    let actorName = step.actorName
    let role = step.role
    if (actorId && (needsName || needsRole)) {
      const employee = await resolveApproverEmployeeRecord(actorId)
      if (employee) {
        if (needsName) actorName = employeeRecordDisplayName(employee) || actorName
        if (needsRole) role = employeeRecordRoleLabel(employee) || role
      }
    }
    enriched.push({ ...step, actorName, role })
  }
  return normalizeSequentialApprovalStatuses(enriched)
}

/**
 * The leave approver is whoever Business Central's approval workflow wrote on
 * the Approval Entry. A department HOD or User Setup chain is a different
 * person and must not replace that workflow.
 */
export async function resolveLeaveApprovalRouteAsync(
  approvalEntries: ODataRecord[],
  _context: LeaveApproverContext & { leaveRow?: ODataRecord } = {},
) {
  const mapped = await enrichMappedApprovalSteps(mapApprovalSteps(approvalEntries))
  const workflowSteps = mapped.filter((step) => step.actorEmployeeNo.trim())
  if (workflowSteps.length > 0) return normalizeSequentialApprovalStatuses(workflowSteps)
  return []
}

export async function resolveLeaveApprovalStepsAsync(
  row: ODataRecord,
  approvalEntries: ODataRecord[],
  documentNo = '',
  _context: LeaveApproverContext = {},
) {
  if (leaveDraftNotYetSubmitted(row)) return []

  const scopedEntries = latestLeaveApprovalCycleEntries(
    currentLeaveApplicationApprovalEntries(row, approvalEntries),
  )

  if (scopedEntries.length > 0) {
    const enriched = await enrichMappedApprovalSteps(mapApprovalSteps(scopedEntries))
    return enrichApprovalStepsWithCommentLines(stepsForLeaveDocument(row, enriched), documentNo, 50532)
  }

  return enrichApprovalStepsWithCommentLines(
    resolveLeaveApprovalSteps(row, [], documentNo),
    documentNo,
    50532,
  )
}

async function resolveApproverDisplayName(approverId: string): Promise<string> {
  const trimmed = approverId.trim()
  if (!trimmed) return ''

  const employee = await resolveApproverEmployeeRecord(trimmed)
  if (employee) {
    const display = employeeRecordDisplayName(employee)
    if (display) return display
  }

  return trimmed
}

export async function enrichLeaveApprovalEntries(entries: ODataRecord[]) {
  if (!entries.length) return entries

  const enriched: ODataRecord[] = []
  for (const entry of entries) {
    const approverId = text(entry, ['ApproverID', 'ApproverEmployeeNo'])
    const approverName = text(entry, ['ApproverName'])
    if (approverId && (!approverName || approverName === approverId)) {
      const resolvedName = await resolveApproverDisplayName(approverId)
      enriched.push({
        ...entry,
        ApproverName: resolvedName || approverName || approverId,
      })
      continue
    }
    enriched.push(entry)
  }
  return enriched
}

export function leaveDocumentNoCandidates(no: string) {
  const trimmed = no.trim()
  const values = [trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()]
  if (/^lv/i.test(trimmed)) {
    values.push(trimmed.replace(/^lv/i, ''))
  }
  return [...new Set(values.filter(Boolean))]
}

const APPROVAL_COMMENT_LINE_SERVICES = [
  'QyApprovalCommentLine',
  'QyApprovalCommentLines',
  'QyApprovalComments',
]

function approvalCommentDocumentNo(row: ODataRecord) {
  return text(row, [
    'DocumentNo',
    'Document_No',
    'RecordIDToApprove',
    'Record_ID_to_Approve',
  ])
}

function approvalCommentApprovalEntryNo(row: ODataRecord) {
  return text(row, ['ApprovalEntryNo', 'Approval_Entry_No'])
}

function approvalCommentLineEntryNo(row: ODataRecord) {
  const value = Number(text(row, ['EntryNo', 'Entry_No']))
  return Number.isFinite(value) ? value : 0
}

function approvalCommentText(row: ODataRecord) {
  return text(row, ['Comment', 'Comments', 'Description', 'Note'])
}

/** Load rejection / approval notes from BC Approval Comment Line when QyApprovalEntry.Comment is blank. */
export async function fetchApprovalCommentNotes(documentNo: string, tableId?: number) {
  const notesByEntry = new Map<string, string>()
  let latestNote = ''
  let latestNoteEntryNo = -1
  const trimmed = documentNo.trim()
  if (!trimmed) return notesByEntry

  const escaped = odataString(trimmed)
  // OData rejects the entire expression when one alias is not published. Try
  // the exact property names independently, preferring this project's
  // QyApprovalCommentLine names (DocumentNo/TableID).
  const filters =
    tableId && Number.isFinite(tableId)
      ? [
          `DocumentNo eq '${escaped}' and TableID eq ${tableId}`,
          `Document_No eq '${escaped}' and Table_ID eq ${tableId}`,
          `DocumentNo eq '${escaped}'`,
          `Document_No eq '${escaped}'`,
        ]
      : [`DocumentNo eq '${escaped}'`, `Document_No eq '${escaped}'`]

  for (const service of APPROVAL_COMMENT_LINE_SERVICES) {
    for (const filter of filters) {
      try {
        const rows = (await fetchOData(service, {
          $filter: filter,
          $top: 100,
        })) as ODataRecord[] | null
        if (!Array.isArray(rows) || rows.length === 0) continue
        for (const row of rows) {
          const note = approvalCommentText(row)
          if (!note) continue
          const approvalEntryNo = approvalCommentApprovalEntryNo(row)
          if (approvalEntryNo) notesByEntry.set(approvalEntryNo, note)
          const sequenceNo = text(row, ['SequenceNo', 'Sequence_No'])
          if (sequenceNo && sequenceNo !== '0' && !notesByEntry.has(sequenceNo)) {
            notesByEntry.set(sequenceNo, note)
          }
          const commentEntryNo = approvalCommentLineEntryNo(row)
          if (commentEntryNo >= latestNoteEntryNo) {
            latestNoteEntryNo = commentEntryNo
            latestNote = note
          }
        }
        if (notesByEntry.size > 0 || latestNote) break
      } catch {
        // Try the next property-name variant or published service.
      }
    }
    if (notesByEntry.size > 0 || latestNote) break
  }

  if (latestNote) notesByEntry.set('__latest__', latestNote)
  return notesByEntry
}

export async function enrichApprovalStepsWithCommentLines(
  steps: ReturnType<typeof mapApprovalSteps>,
  documentNo: string,
  tableId?: number,
) {
  if (!steps.length || !documentNo.trim()) return steps
  const notesByEntry = await fetchApprovalCommentNotes(documentNo, tableId)
  if (!notesByEntry.size) return steps

  return steps.map((step) => {
    if (step.note?.trim()) return step
    const byId = notesByEntry.get(String(step.id))
    if (byId) return { ...step, note: byId }
    const bySequence = notesByEntry.get(String(step.sequenceNo))
    if (bySequence) return { ...step, note: bySequence }
    const latest = notesByEntry.get('__latest__')
    if (latest && /reject|declin/i.test(step.status)) {
      return { ...step, note: latest }
    }
    return step
  })
}
