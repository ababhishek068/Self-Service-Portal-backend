import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { AlertTriangle, Check, CornerUpLeft, RefreshCw, X } from 'lucide-react'
import { ApprovalTimeline } from '@/components/shared/ApprovalTimeline'
import { HistorySection } from '@/components/shared/HistorySection'
import { RequestAttachments } from '@/components/shared/RequestAttachments'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { RequestProgress } from '@/components/shared/RequestProgress'
import { MEDICAL_CLAIM_AFTER_APPROVAL, isMedicalClaimDocument } from '@/data/processStages'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { useApprovalDecision, useApprovalDetail } from '@/hooks/useApprovals'
import { useAuth } from '@/hooks/useAuth'
import { usePermissions } from '@/hooks/usePermissions'
import { extractApplicationReason } from '@/utils/applicationReason'
import { formatCurrency, formatDateTime } from '@/utils/formatters'
import { approvalHistorySteps, approvalStepsSummary } from '@/utils/requestStatus'
import { isMakerAllowedToApprove } from '@/utils/validators'
import { useToast } from '@/components/feedback/ToastProvider'
import type { ApprovalDecision } from '@/types/erp.types'

/**
 * Business Central 1.0.3.581 keeps a comment of up to 200 characters (several Approval Comment
 * lines); the server says so. Older BC keeps one line of 80, and Send Back is saved as
 * "[RETURNED] <comment>", which leaves 69.
 */
const COMMENT_LIMITS = { max: 80, sendBackMax: 69 }

const DECISION_COPY: Record<ApprovalDecision, { title: string; description: string; confirmLabel: string }> = {
  Approved: {
    title: 'Approve request',
    description: 'This action writes an approval decision against the source document and cannot be performed by the maker.',
    confirmLabel: 'Approve',
  },
  Rejected: {
    title: 'Reject request',
    description: 'The request is closed as rejected. The requester sees your reason.',
    confirmLabel: 'Reject',
  },
  Returned: {
    title: 'Send back for correction',
    description:
      'The requester sees your comment, corrects the request and sends it again. The approvals already given are kept, and the request comes back to you.',
    confirmLabel: 'Send Back',
  },
}

/** BC 1.0.3.654: Send Back on overtime cancels the workflow; the corrected request is approved again. */
const OVERTIME_SEND_BACK_TYPES = new Set(['overtime', 'overtimePayment'])

const hiddenLineFields = new Set([
  'id',
  'recid',
  'systemid',
  'systemcreatedat',
  'systemcreatedby',
  'systemmodifiedat',
  'systemmodifiedby',
  'odataetag',
  'lineno',
  'select',
])

/** BC uses 0001-01-01 as its "blank" date — treat it as empty. */
const ZERO_DATE = /^0001-01-01/

function isBlankLineValue(value: unknown) {
  if (value === undefined || value === null) return true
  if (typeof value === 'boolean') return value === false
  const text = String(value).trim()
  return !text || ZERO_DATE.test(text)
}

function visibleLineKeys(lines: Record<string, unknown>[]) {
  const first = lines[0] ?? {}
  return Object.keys(first).filter((key) => {
    const normalized = key.replace(/[^a-z0-9]/gi, '').toLowerCase()
    if (hiddenLineFields.has(normalized) || normalized.startsWith('system')) return false
    // Hide columns that carry no information on any line (blank, zero-date, false).
    return lines.some((line) => !isBlankLineValue(line[key]))
  })
}

function formatLineValue(value: unknown) {
  if (value === undefined || value === null) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  const text = String(value).trim()
  if (!text || ZERO_DATE.test(text)) return '—'
  if (/^\d{4}-\d{2}-\d{2}(T|$)/.test(text)) {
    const parsed = new Date(text)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    }
  }
  return text
}

function isNumericLineValue(value: unknown) {
  if (typeof value === 'number') return true
  return typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())
}

function lineFieldLabel(key: string) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

function numericValue(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function firstPayloadNumber(payload: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = payload[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return numericValue(value)
    }
  }
  return 0
}

function firstPayloadText(payload: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = payload[key]
    if (value === undefined || value === null) continue
    const text = String(value).trim()
    if (text && !ZERO_DATE.test(text) && text !== '-') return text
  }
  return ''
}

function formatFlexibleDateLabel(isoOrText: string): string {
  const trimmed = isoOrText.trim()
  if (!trimmed) return ''
  try {
    const parsed = parseISO(trimmed)
    return Number.isNaN(parsed.getTime()) ? trimmed : format(parsed, 'd MMM yyyy')
  } catch {
    return trimmed
  }
}

function formatFlexiblePeriodLabel(period: string): string {
  const normalized = period.trim().toUpperCase()
  if (normalized === 'FULL' || normalized === 'FULL DAY') return 'Full Day'
  if (normalized === 'AM' || normalized === 'MORNING') return 'Morning'
  if (normalized === 'PM' || normalized === 'AFTERNOON') return 'Afternoon'
  return period.trim()
}

function parseFlexibleScheduleDisplay(
  applicationReason: string,
  payload: Record<string, unknown>,
): { items: string[]; note: string } | null {
  const rawReason = String(payload.fullReason || payload.reason || applicationReason || '').trim()
  const flexMatch = rawReason.match(/^\[?Flexible Schedule:\s*([^\]]+?)\](?:\s*[—-]\s*(.*))?$/is)
    ?? rawReason.match(/^Flexible Schedule:\s*(.+?)(?:\s*[—-]\s*(.*))?$/is)
  const note = flexMatch
    ? String(flexMatch[2] ?? '').trim()
    : rawReason.replace(/^\[?Flexible Schedule:\s*[^\]]+\]?(?:\s*[—-]\s*)?/is, '').trim()

  const structured = payload.flexibleSchedule
  if (Array.isArray(structured) && structured.length > 0) {
    const items = (structured as Array<{ date?: unknown; period?: unknown }>)
      .filter((day) => {
        const p = String(day.period ?? '').trim().toUpperCase()
        return Boolean(day.date) && p !== 'DUTY' && p !== 'WORK'
      })
      .map((day) => {
        const dateLabel = formatFlexibleDateLabel(String(day.date ?? ''))
        const periodLabel = formatFlexiblePeriodLabel(String(day.period ?? ''))
        return periodLabel ? `${dateLabel} – ${periodLabel}` : dateLabel
      })
      .filter(Boolean)
    if (items.length > 0) return { items, note }
  }

  if (flexMatch && flexMatch[1]) {
    const items = flexMatch[1]
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const entryMatch = part.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
        if (entryMatch) {
          return `${entryMatch[1].trim()} – ${formatFlexiblePeriodLabel(entryMatch[2])}`
        }
        return part
      })
    if (items.length > 0) return { items, note }
  }

  return null
}

function approvalHeaderFacts(
  requestType: string | undefined,
  payload: Record<string, unknown>,
): Array<{ label: string; value: string }> {
  if (requestType === 'leave') {
    const facts: Array<{ label: string; value: string }> = []
    const push = (label: string, keys: string[], transform?: (v: string) => string) => {
      const value = firstPayloadText(payload, keys)
      if (value) facts.push({ label, value: transform ? transform(value) : value })
    }
    push('Leave type', ['LeaveType', 'Leave_Type'])
    push('Start date', ['StartDate', 'Start_Date'])
    push('End date', ['EndDate', 'End_Date'])
    push('Return date', ['ReturnDate', 'Return_Date'])
    push('Reliever', ['RelieverName', 'Reliever_Name', 'Reliever'])
    push('Application reason', ['fullReason', 'reason', 'Reasonforleave', 'Reason_for_leave'], (v) =>
      v.replace(/^\[Flexible Schedule:\s*([^\]]+)\]/i, 'Flexible Schedule: $1'),
    )
    push('Current leave balance', ['CurrentLeaveBalance', 'Current_Leave_Balance'])
    push('Earned leave days', ['EarnedLeaveDays', 'Earned_Leave_Days'])
    return facts
  }
  if (
    requestType === 'employeeExit' ||
    requestType === 'hrServiceLetter' ||
    requestType === 'overtime' ||
    requestType === 'overtimeWork' ||
    requestType === 'overtimePayment' ||
    requestType === 'profileChange'
  ) {
    const facts = Array.isArray(payload.detailFacts)
      ? (payload.detailFacts as Array<{ label?: unknown; value?: unknown }>)
      : []
    return facts
      .map((fact) => ({ label: String(fact.label ?? '').trim(), value: String(fact.value ?? '').trim() }))
      .filter((fact) => fact.label && fact.value)
  }
  if (requestType !== 'purchaseRequisition' && requestType !== 'storeRequisition') return []
  const facts: Array<{ label: string; value: string }> = []
  const push = (label: string, keys: string[]) => {
    const value = firstPayloadText(payload, keys)
    if (value) facts.push({ label, value })
  }
  if (requestType === 'purchaseRequisition') {
    push('Required date', ['RequestedReceiptDate', 'Requested_Receipt_Date', 'OrderDate', 'Order_Date'])
    push('Department', ['Department', 'RequestingDepartment', 'ShortcutDimension2Code'])
    push('Cost center / project', ['ProjectCode', 'Project_Code'])
    push('Purchase type', ['PurchaseRequestType', 'Purchase_Request_Type'])
    push('Priority', ['Priority', 'priority'])
    push('Currency', ['CurrencyCode', 'Currency_Code'])
    push('Justification', ['Justification', 'PostingDescription', 'Posting_Description'])
  } else {
    push('Required date', ['RequiredDate', 'Required_Date', 'RequestDate'])
    push('Request type', ['StoreRequisitionType', 'Store_Requisition_Type'])
    push('Priority', ['Priority', 'priority'])
    push('Issuing store', ['IssuingStore', 'Issuing_Store'])
    push('Justification', ['Justification', 'justification', 'RequestDescription'])
  }
  return facts
}

/** Prefer stable columns for purchase/store lines instead of dumping every OData key. */
function preferredLineKeys(requestType: string | undefined, lines: Record<string, unknown>[]) {
  if (requestType === 'purchaseRequisition') {
    const preferred = [
      'type',
      'itemName',
      'description',
      'specification',
      'category',
      'quantity',
      'unitOfMeasure',
      'directUnitCost',
      'amount',
      'preferredBrandModel',
      'suggestedSupplier',
      'remarks',
      'requiredDate',
    ]
    const alwaysShow = new Set([
      'type',
      'itemName',
      'description',
      'specification',
      'quantity',
      'unitOfMeasure',
      'preferredBrandModel',
      'suggestedSupplier',
      'remarks',
    ])
    const present = preferred.filter(
      (key) => alwaysShow.has(key) || lines.some((line) => !isBlankLineValue(line[key])),
    )
    if (present.length) return present
  }
  if (requestType === 'storeRequisition') {
    const preferred = [
      'type',
      'description',
      'itemName',
      'preferredBrandModel',
      'unitOfMeasure',
      'quantity',
      'lineAmount',
      'fulfillmentStatus',
    ]
    const present = preferred.filter((key) => lines.some((line) => !isBlankLineValue(line[key])))
    if (present.length) return present
  }
  if (requestType === 'overtime' || requestType === 'overtimeWork') {
    const preferred = ['date', 'startTime', 'endTime', 'overtimeHours', 'category', 'hoursByRate', 'estimatedAmount', 'reason']
    const present = preferred.filter((key) => lines.some((line) => !isBlankLineValue(line[key])))
    if (present.length) return present
  }
  return visibleLineKeys(lines)
}

function sumLineNumbers(lines: Record<string, unknown>[], keys: string[]) {
  return lines.reduce((total, line) => {
    for (const key of keys) {
      const value = line[key]
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        return total + numericValue(value)
      }
    }
    return total
  }, 0)
}

function approvalMetric(
  requestType: string | undefined,
  amount: number,
  payload: Record<string, unknown>,
  lines: Record<string, unknown>[],
) {
  if (requestType === 'storeRequisition' || requestType === 'purchaseRequisition') {
    const quantity = sumLineNumbers(lines, [
      'quantityRequested',
      'quantity',
      'QuantityRequested',
      'Quantity_Requested',
      'Quantity',
    ])
    return { label: 'Quantity requested', value: String(quantity || amount || 0) }
  }
  if (requestType === 'leave') {
    const days = firstPayloadNumber(payload, ['daysApplied', 'DaysApplied', 'NoofDays', 'No_of_Days', 'NoOfDays'])
    return { label: 'Days requested', value: String(days || amount || 0) }
  }
  if (requestType === 'transport') {
    return { label: 'Passengers', value: String(lines.length || amount || 0) }
  }
  if (requestType === 'fuelRequest') {
    return { label: 'Quantity', value: String(amount || 0) }
  }
  if (requestType === 'employeeExit') {
    return { label: 'Stage', value: String(payload.pendingStageLabel || 'Approval') }
  }
  if (requestType === 'profileChange') {
    const count = firstPayloadNumber(payload, ['changeCount'])
    return { label: 'Changes', value: `${count} change${count === 1 ? '' : 's'} to verify` }
  }
  if (requestType === 'overtime') {
    const hours = firstPayloadNumber(payload, ['totalHours'])
    return { label: 'Overtime hours', value: `${Number(hours.toFixed(2))} hrs · est. ${formatCurrency(amount)}` }
  }
  if (requestType === 'overtimeWork') {
    const hours = firstPayloadNumber(payload, ['totalHours'])
    return { label: 'Overtime hours', value: `${Number(hours.toFixed(2))} hrs` }
  }
  if (requestType === 'hrServiceLetter') {
    const loan = firstPayloadNumber(payload, ['loanAmount'])
    if (loan > 0) return { label: 'Amount', value: formatCurrency(loan) }
    return { label: 'Letter', value: String(payload.letterTypeLabel || 'HR letter') }
  }
  return { label: 'Amount', value: formatCurrency(amount) }
}

interface ProfileChangeRow {
  lineNo?: number
  area?: string
  areaName?: string
  action?: string
  rowRef?: string
  rowLabel?: string
  fieldCaption?: string
  oldValue?: string
  newValue?: string
}

const PROFILE_ACTION_STYLES: Record<string, string> = {
  add: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  remove: 'bg-red-50 text-red-700 ring-red-200',
  change: 'bg-amber-50 text-amber-800 ring-amber-200',
}

/** HR sees every profile change grouped by section: the current value and the new value. */
function ProfileChangesTable({ changes }: { changes: ProfileChangeRow[] }) {
  return (
    <div className="border-t border-slate-200 pt-4">
      <p className="mb-2 text-sm font-semibold text-slate-900">Profile changes</p>
      <div className="overflow-x-auto rounded-lg border border-slate-200 shadow-sm">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/90 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="whitespace-nowrap px-3 py-2 font-semibold">Section</th>
              <th className="whitespace-nowrap px-3 py-2 font-semibold">Field</th>
              <th className="whitespace-nowrap px-3 py-2 font-semibold">Current value</th>
              <th className="whitespace-nowrap px-3 py-2 font-semibold">New value</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((change, index) => {
              const action = String(change.action ?? 'change')
              const verb = action === 'add' ? 'New' : action === 'remove' ? 'Remove' : 'Change'
              return (
                <tr key={String(change.lineNo ?? index)} className="border-b border-slate-100 align-top last:border-0">
                  <td className="px-3 py-2">
                    <p className="font-medium text-slate-900">{change.areaName || change.area}</p>
                    {change.rowLabel ? <p className="text-xs text-slate-500">{change.rowLabel}</p> : null}
                    {change.area !== 'identity' && change.area !== 'contact' ? (
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                          PROFILE_ACTION_STYLES[action] ?? PROFILE_ACTION_STYLES.change
                        }`}
                      >
                        {verb}
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{change.fieldCaption}</td>
                  <td
                    className={`min-w-[10rem] px-3 py-2 text-slate-500 ${
                      change.oldValue && change.action !== 'remove' ? 'line-through decoration-slate-300' : ''
                    }`}
                  >
                    {change.oldValue || '—'}
                  </td>
                  <td className="min-w-[10rem] px-3 py-2 font-semibold text-slate-900">{change.newValue || '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Line fields that hold the requester's description / specification: wrapped, never cut off. */
const LONG_TEXT_LINE_KEYS = new Set(['description', 'specification', 'remarks', 'lineDescription', 'requestSummary'])

export function ApprovalDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { employee } = useAuth()
  const { canApprove: hasApproverRole } = usePermissions()
  const [comment, setComment] = useState('')
  const [decision, setDecision] = useState<ApprovalDecision | null>(null)
  const detail = useApprovalDetail(id ?? '')
  const approval = useApprovalDecision(id ?? '')
  const toast = useToast()
  const request = detail.data
  const commentLimits = request?.approvalComment ?? COMMENT_LIMITS
  const applicationReason = request
    ? request.requestType === 'hrServiceLetter'
      ? ''
      : extractApplicationReason(request.payload, request.title)
    : ''
  const queueType = searchParams.get('queue')
  // Prefer the document outcome from BC. Do not force "Approved" from the queue
  // query when a later step rejected the same document.
  const displayStatus =
    request?.status === 'Rejected' || request?.status === 'Returned'
      ? request.status
      : request?.status === 'Approved'
        ? 'Approved'
        : queueType === 'approved'
          ? 'Approved'
          : queueType === 'rejected'
            ? 'Rejected'
            : request?.status
  const isReadOnly =
    displayStatus === 'Approved' ||
    displayStatus === 'Rejected' ||
    displayStatus === 'Returned' ||
    displayStatus === 'Cancelled'
  const isNotMaker = request && employee ? isMakerAllowedToApprove(request.makerEmployeeNo, employee.employeeNo) : false
  const assignedPendingApprover = Boolean(
    request &&
      employee &&
      (request.approvalSteps ?? []).some((step) => {
        if (step.status !== 'Pending Approval') return false
        const identities = [employee.userID, employee.employeeNo, employee.displayName]
          .map((value) => String(value ?? '').trim().toLowerCase())
          .filter(Boolean)
        const actor = [step.actorEmployeeNo, step.actorName]
          .map((value) => String(value ?? '').trim().toLowerCase())
          .filter(Boolean)
        return actor.some((id) => identities.includes(id))
      }),
  )
  const canApprove = (hasApproverRole || assignedPendingApprover) && isNotMaker && !isReadOnly
  const canSendBack = request?.payload?.sendBackSupported === true
  const payload = request?.payload ?? {}
  const lines = Array.isArray(payload.lines)
    ? (payload.lines as Record<string, unknown>[])
    : []
  const lineKeys = preferredLineKeys(request?.requestType, lines)
  const metric = request ? approvalMetric(request.requestType, request.amount, payload, lines) : null
  const profileChanges = Array.isArray(payload.profileChanges) ? (payload.profileChanges as ProfileChangeRow[]) : []
  const headerFacts = request ? approvalHeaderFacts(request.requestType, payload) : []
  const flexibleScheduleDisplay = request ? parseFlexibleScheduleDisplay(applicationReason, payload) : null

  useEffect(() => {
    // The requester's application reason is source-document context, not an
    // approver decision note. Starting blank prevents a rejection from being
    // recorded with the requester's own reason instead of a new explanation.
    setComment('')
  }, [request?.id])

  if (!id) return <Navigate to="/approvals" replace />

  if (detail.isError) {
    return (
      <PageWrapper title="Document unavailable" description="The approval entry exists, but its source document could not be loaded from Business Central.">
        <Card className="mx-auto max-w-2xl">
          <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <div>
              <p className="font-semibold text-slate-900">Could not load this document</p>
              <p className="mt-1 text-sm text-slate-600">{detail.error instanceof Error ? detail.error.message : 'Business Central did not return the source document.'}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" onClick={() => void detail.refetch()}>
                <RefreshCw className="h-4 w-4" />
                Retry
              </Button>
              <Button asChild variant="outline"><Link to="/approvals">Back to queue</Link></Button>
            </div>
          </CardContent>
        </Card>
      </PageWrapper>
    )
  }

  const backLink =
    queueType === 'approved' || request?.status === 'Approved'
      ? '/approvals/approved'
      : queueType === 'rejected' || request?.status === 'Rejected'
        ? '/approvals/rejected'
        : '/approvals'

  return (
    <PageWrapper
      title={isReadOnly ? 'Document View' : 'Approval Detail'}
      description={
        isReadOnly
          ? 'Review the submitted document and its approval workflow.'
          : 'Review source document, maker/checker audit trail, and approve or reject according to ERP workflow.'
      }
      actions={
        <Button asChild variant="outline">
          <Link to={backLink}>Back to queue</Link>
        </Button>
      }
    >
      {detail.isLoading || !request ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid items-start gap-5">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="border-b border-slate-200/80 bg-gradient-to-r from-slate-50 to-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>{request.title}</CardTitle>
                  <CardDescription>{request.requestNo}</CardDescription>
                </div>
                <StatusBadge status={displayStatus ?? request.status} />
              </div>
            </CardHeader>
            <CardContent className="portal-rise-children space-y-6 p-5 sm:p-6">
              <RequestProgress
                status={request.status}
                approvalSteps={approvalHistorySteps(request)}
                afterApproval={isMedicalClaimDocument(request) ? MEDICAL_CLAIM_AFTER_APPROVAL : undefined}
              />
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Maker</p>
                  <p className="mt-1 font-semibold text-slate-900">{request.makerName}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{metric?.label ?? 'Amount'}</p>
                  <p className="mt-1 font-semibold text-slate-900">{metric?.value ?? formatCurrency(request.amount)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Submitted</p>
                  <p className="mt-1 font-semibold text-slate-900">{formatDateTime(request.submittedAt)}</p>
                </div>
              </div>

              {request.requestType === 'overtime' || request.requestType === 'overtimeWork' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm text-emerald-900">
                  {`Stage 1 — Overtime Request (work authorization): approved by the Workflow User Group in Business Central (BC 1.0.3.649). Approved means work is authorized; hours are not on the overtime sheet yet.${
                    payload.pendingStageLabel && request.status === 'Pending Approval'
                      ? ` This request is waiting on ${String(payload.pendingStageLabel)}.`
                      : ''
                  }`}
                </div>
              ) : null}

              {request.requestType === 'overtimePayment' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm text-emerald-900">
                  Stage 2 — Overtime Payment Request: approved by the Workflow User Group (BC 1.0.3.649). Remarks are
                  optional when approving. Hours are added to the overtime sheet only after this approval.
                </div>
              ) : null}

              {request.requestType === 'profileChange' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm text-emerald-900">
                  The employee changed their own profile. Check each change and the supporting documents. Approve
                  writes all of them to the employee in Business Central; Reject needs a reason, which the employee sees.
                </div>
              ) : null}

              {request.requestType === 'employeeExit' || request.requestType === 'hrServiceLetter' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm text-emerald-900">
                  {request.requestType === 'employeeExit'
                    ? `Hijra-style routing: Immediate Supervisor, then HR.${
                        payload.pendingStageLabel
                          ? ` This document is waiting on ${String(payload.pendingStageLabel)}.`
                          : ''
                      }`
                    : 'Hijra-style routing: submitted directly to HR. There is no supervisor step — record remarks and approve or reject.'}
                </div>
              ) : null}

              {applicationReason || flexibleScheduleDisplay ? (
                <div className="rounded-lg border border-[var(--portal-navy)]/15 bg-[var(--portal-navy)]/[0.035] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--portal-navy-dark)]">Application reason</p>
                  {flexibleScheduleDisplay ? (
                    <div className="mt-1.5 space-y-1.5 text-sm text-slate-900">
                      <p className="font-medium text-slate-800">Flexible Schedule:</p>
                      <ul className="space-y-1 pl-2">
                        {flexibleScheduleDisplay.items.map((item, idx) => (
                          <li
                            key={idx}
                            className="relative pl-4 text-slate-800 before:absolute before:left-0 before:top-[0.55rem] before:h-1.5 before:w-1.5 before:rounded-full before:bg-[var(--portal-navy)]"
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                      {flexibleScheduleDisplay.note ? (
                        <p className="pt-1 whitespace-pre-wrap text-slate-700">{flexibleScheduleDisplay.note}</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">{applicationReason}</p>
                  )}
                </div>
              ) : null}

              {headerFacts.length ? (
                <div className="border-t border-slate-200 pt-4">
                  <p className="mb-2 text-sm font-semibold text-slate-900">Request details</p>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    {headerFacts.map((fact, index) => (
                      <div key={`${fact.label}-${index}`} className="rounded-md bg-slate-50 p-3">
                        <dt className="text-xs uppercase text-slate-500">{fact.label}</dt>
                        <dd className="mt-1 whitespace-pre-wrap text-sm font-medium text-slate-900">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}

              {profileChanges.length ? <ProfileChangesTable changes={profileChanges} /> : null}

              {displayStatus === 'Rejected' &&
              (request.approvalSteps ?? []).some((step) => step.status === 'Approved') ? (
                <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                  This document was <strong>Rejected</strong> after one or more earlier approvals. Check the
                  Maker/checker timeline for the rejecting step and comment.
                </div>
              ) : null}

              {queueType && displayStatus !== request.status ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  The approval entry is <strong>{displayStatus}</strong>; the current Business Central source document is <strong>{request.status}</strong>.
                </div>
              ) : null}

              {payload.sourceDocumentAvailable === false &&
              request.requestType !== 'leave' &&
              payload.hideDocumentLines !== true ? (
                <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-semibold">Petty cash / source header could not be read from Business Central</p>
                    <p className="mt-1 text-amber-800">
                      {isReadOnly
                        ? 'The approval itself is valid. This screen is showing the approval entry because the published Payments Header query did not return this document number after it was approved.'
                        : 'The approval entry is still valid. You can Approve or Reject. Header and lines will appear once Business Central returns the source document.'}
                    </p>
                  </div>
                </div>
              ) : null}

              {lines.length && lineKeys.length ? (
                <div className="border-t border-slate-200 pt-4">
                  <p className="mb-2 text-sm font-semibold text-slate-900">Document lines</p>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 shadow-sm">
                    <table className="min-w-full border-collapse text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50/90 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          {lineKeys.map((key) => (
                            <th
                              key={key}
                              className={`whitespace-nowrap px-3 py-2 font-semibold align-middle ${
                                lines.every((line) => isBlankLineValue(line[key]) || isNumericLineValue(line[key])) ? 'text-right' : 'text-left'
                              }`}
                            >
                              {lineFieldLabel(key)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line, index) => (
                          <tr key={String(line.id ?? line.lineNo ?? index)} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                            {lineKeys.map((key) => (
                              <td
                                key={key}
                                className={`px-3 py-2 align-middle tabular-nums ${
                                  LONG_TEXT_LINE_KEYS.has(key) ? 'min-w-[16rem] max-w-[28rem] whitespace-pre-wrap' : 'whitespace-nowrap'
                                } ${
                                  lines.every((row) => isBlankLineValue(row[key]) || isNumericLineValue(row[key])) ? 'text-right' : 'text-left'
                                }`}
                              >
                                {formatLineValue(line[key])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : request.requestType === 'leave' ||
                payload.sourceDocumentAvailable === false ||
                payload.hideDocumentLines === true ? null : (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                  No document lines were returned from Business Central for this request.
                </div>
              )}

              <RequestAttachments
                requestId={request.id}
                attachments={request.attachments}
                attachmentHistory={request.attachmentHistory}
                canUpload={false}
                canDelete={false}
                onUpdated={() => {}}
              />

              {isReadOnly ? (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                  This document is {(displayStatus ?? request.status).toLowerCase()}. Use the workflow timeline on the right to review
                  maker/checker steps and any approval comments.
                </div>
              ) : (
                <>
                  <div className="border-t border-slate-200 pt-5">
                    <p className="mb-2 text-sm font-semibold text-slate-900">
                      {request.requestType === 'hrServiceLetter' ? 'HR remarks (required)' : 'Approval comment'}
                    </p>
                    <Textarea
                      value={comment}
                      maxLength={commentLimits.max}
                      onChange={(event) => setComment(event.target.value)}
                      placeholder={
                        request.requestType === 'hrServiceLetter'
                          ? 'Enter HR remarks (shown to the employee)'
                          : request.requestType === 'employeeExit' ||
                                request.requestType === 'overtimePayment' ||
                                request.requestType === 'overtime' ||
                                request.requestType === 'overtimeWork' ||
                                request.requestType === 'profileChange'
                              ? 'Add a note. A reason is required to reject.'
                              : canSendBack
                                ? 'Add an approval note. A comment is required to send back or reject.'
                                : 'Add an approval note. A new reason is required to reject.'
                      }
                    />
                    <p className="mt-1 text-right text-xs tabular-nums text-slate-500">
                      {comment.length}/{commentLimits.max}
                    </p>
                    {request.requestType === 'hrServiceLetter' ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Remarks are required for both approve and reject, the same as Hijra letter processing.
                      </p>
                    ) : request.requestType === 'employeeExit' ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Transfer and resignation go to the Immediate Supervisor first, then HR. Exit forms do not
                        appear here.
                      </p>
                    ) : request.requestType === 'profileChange' ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Approve writes every change above to the employee card, next of kin, dependants, qualifications and
                        employment history, and copies the documents to the employee. A rejection reason is required and is
                        shown to the employee.
                      </p>
                    ) : request.requestType === 'overtimePayment' ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Approval remarks are optional. Hours go to the overtime sheet only after Stage 2 approval. A
                        rejection reason (at least 3 characters) is required and is shown to the employee.
                      </p>
                    ) : request.requestType === 'overtime' || request.requestType === 'overtimeWork' ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Stage 1 work authorization (Workflow User Group). Approved means the employee may work; they still need
                        Stage 2 Overtime Payment Request before hours hit the sheet. A rejection reason is required.
                      </p>
                    ) : canSendBack ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Send Back for Correction returns the request to the requester with your comment (up to{' '}
                        {commentLimits.sendBackMax} characters). After the correction it comes back to you, and the approvals
                        already given are kept. Reject closes the request.
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">
                        A rejection reason is required and will be visible to the requester in Approval and Comment History.
                      </p>
                    )}
                  </div>

                  {!canApprove ? (
                    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      {!hasApproverRole && !assignedPendingApprover
                        ? 'Your role does not have approval authority for this document.'
                        : 'Maker cannot approve own request.'}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-5">
                    <Button disabled={!canApprove || approval.isPending} onClick={() => setDecision('Approved')}>
                      <Check className="h-4 w-4" />
                      Approve
                    </Button>
                    {canSendBack ? (
                      <Button
                        type="button"
                        className="bg-amber-500 text-white shadow-sm hover:bg-amber-600 focus-visible:ring-amber-500"
                        disabled={!canApprove || approval.isPending}
                        onClick={() => setDecision('Returned')}
                      >
                        <CornerUpLeft className="h-4 w-4" />
                        Sent Back for Correction
                      </Button>
                    ) : null}
                    <Button
                      variant="destructive"
                      disabled={!canApprove || approval.isPending}
                      onClick={() => setDecision('Rejected')}
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* History is the last section of the page, closed until View more. */}
          {approvalHistorySteps(request).length > 0 ? (
            <HistorySection
              count={approvalHistorySteps(request).length}
              summary={approvalStepsSummary(approvalHistorySteps(request))}
            >
              <ApprovalTimeline steps={approvalHistorySteps(request)} />
            </HistorySection>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(decision)}
        title={decision ? DECISION_COPY[decision].title : 'Submit request'}
        description={
          decision === 'Returned' && OVERTIME_SEND_BACK_TYPES.has(String(request?.requestType ?? ''))
            ? 'The request goes back to the employee as a draft with your comment. When they correct it and submit it again, the Workflow User Group approves it again.'
            : decision
              ? DECISION_COPY[decision].description
              : ''
        }
        confirmLabel={decision ? DECISION_COPY[decision].confirmLabel : 'Submit'}
        onCancel={() => setDecision(null)}
        onConfirm={() => {
          const chosen = decision
          if (!chosen) {
            setDecision(null)
            return
          }
          if ((chosen === 'Rejected' || chosen === 'Returned') && comment.trim().length < 3) {
            toast.error(
              chosen === 'Returned'
                ? 'Enter a comment of at least 3 characters that tells the requester what to correct.'
                : 'Enter a reason of at least 3 characters to reject this request.',
            )
            return
          }
          if (chosen === 'Returned' && comment.trim().length > commentLimits.sendBackMax) {
            toast.error(`Keep the send-back comment to ${commentLimits.sendBackMax} characters.`)
            return
          }
          const note = comment.trim()
          if (request?.requestType === 'hrServiceLetter' && note.length < 3) {
            toast.error('Enter HR remarks of at least 3 characters before recording the decision.')
            return
          }
          approval.mutate(
            { decision: chosen, comment: note },
            {
              // Leave the detail page once BC has recorded the decision: the
              // document drops out of the pending-approval query straight
              // away, so staying here renders an unloadable blank screen.
              onSuccess: () => {
                navigate(
                  chosen === 'Approved' ? '/approvals/approved' : chosen === 'Rejected' ? '/approvals/rejected' : '/approvals',
                  { replace: true },
                )
              },
            },
          )
          setDecision(null)
        }}
      >
        {decision === 'Rejected' || decision === 'Returned' || request?.requestType === 'hrServiceLetter' ? (
          <div className="space-y-1.5">
            <label htmlFor="approval-modal-comment" className="block text-xs font-medium text-slate-700">
              {decision === 'Returned'
                ? 'Comment for requester (required)'
                : decision === 'Rejected'
                  ? 'Rejection reason (required)'
                  : 'HR remarks (required)'}
            </label>
            <Textarea
              id="approval-modal-comment"
              autoFocus
              rows={3}
              value={comment}
              maxLength={decision === 'Returned' ? commentLimits.sendBackMax : commentLimits.max}
              onChange={(event) => setComment(event.target.value)}
              placeholder={
                decision === 'Returned'
                  ? 'Tell the requester what to correct…'
                  : 'Enter the reason for rejecting this request…'
              }
            />
            <p className="flex justify-between text-xs text-slate-500">
              <span>Minimum 3 characters required.</span>
              <span className="tabular-nums">
                {comment.length}/{decision === 'Returned' ? commentLimits.sendBackMax : commentLimits.max}
              </span>
            </p>
          </div>
        ) : null}
      </ConfirmDialog>
    </PageWrapper>
  )
}
