import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { Eye, Trash2, CalendarDays, Plus, Calendar } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { RequestAttachments } from '@/components/shared/RequestAttachments'
import { PortalNewButton } from '@/components/shared/PortalNewButton'
import { useToast } from '@/components/feedback/ToastProvider'
import { useConfirm } from '@/components/feedback/ConfirmProvider'
import { useProgress } from '@/components/feedback/ProgressProvider'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { ApprovalTimeline } from '@/components/shared/ApprovalTimeline'
import { HistorySection } from '@/components/shared/HistorySection'
import { RequestProgress } from '@/components/shared/RequestProgress'
import { SentBackNotice } from '@/components/shared/SentBackNotice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  fetchLeaveTypes,
  fetchRelievers,
  cancelLeaveRequest,
  deleteLeaveRequest,
  postLeaveRequest,
  fetchLeaveRequestDetail,
  fetchLeaveApprovalRoute,
  getLeaveBalance,
  getLeaveDates,
  listLeaveRequests,
  listLeaveRequestsSilently,
  resolveAnnualLeaveFigures,
  resolveApplicableLeaveBalance,
  requestLeaveApproval,
  submitLeaveRequest,
  LEAVE_FAMILY_MEMBER_OPTIONS,
  type LeaveListRow,
  type LeaveType,
} from '@/api/endpoints/leave'
import { AuthApiError } from '@/api/client/authClient'
import {
  getModuleRequest,
} from '@/api/endpoints/requestEndpoint'
import type { ApprovalStep, PortalRequest } from '@/types/erp.types'
import { env } from '@/config/env'
import {
  approvalStepsSummary,
  canModifyRequestAttachments,
  sentBackInfo,
} from '@/utils/requestStatus'

const DASH = '—'

export type LeaveSchedulePeriod = 'FULL' | 'AM' | 'PM' | 'DUTY'

export interface FlexibleLeaveDay {
  date: string
  dayOfWeek: string
  period: LeaveSchedulePeriod
  units: number
}

function generateDatesBetween(startIso: string, endIso: string): FlexibleLeaveDay[] {
  if (!startIso || !endIso) return []
  try {
    const start = parseISO(startIso)
    const end = parseISO(endIso)
    if (end < start) return []
    const days: FlexibleLeaveDay[] = []
    let curr = start
    let guard = 0
    while (curr <= end && guard < 100) {
      guard++
      const iso = format(curr, 'yyyy-MM-dd')
      const dayNum = curr.getDay()
      const dayOfWeek = format(curr, 'EEEE')
      if (dayNum !== 0) {
        days.push({
          date: iso,
          dayOfWeek,
          period: 'FULL',
          units: 1.0,
        })
      }
      curr = addDays(curr, 1)
    }
    return days
  } catch {
    return []
  }
}

function computeNextWorkingDay(isoDate: string): string {
  try {
    let next = addDays(parseISO(isoDate), 1)
    if (next.getDay() === 0) {
      next = addDays(next, 1)
    }
    return format(next, 'yyyy-MM-dd')
  } catch {
    return isoDate
  }
}

const halfDayOptions = [
  { value: '0', label: 'Normal' },
  { value: '1', label: 'Half Day (Morning)' },
  { value: '2', label: 'Half Day (Evening)' },
] as const

type HalfDayValue = (typeof halfDayOptions)[number]['value']

function formatPretty(iso: string): string {
  if (!iso) return ''
  try {
    return format(parseISO(iso), 'd MMM yyyy')
  } catch {
    return iso
  }
}

/**
 * Saturday is half a working day at ABH. True when the dates Business Central calculated used a
 * Saturday as half a leave day: the working days from start to end (Monday–Friday 1, Saturday 0.5,
 * a midday end 0.5 less) add up to the applied days. It stays false when a Saturday was skipped or
 * counted in full (leave types with their own weekend rule, or BC before 1.0.3.647).
 */
function saturdayCountedAsHalfDay(startIso: string, endIso: string, returnIso: string, appliedDays: number) {
  if (!startIso || !endIso || !Number.isFinite(appliedDays) || appliedDays <= 0) return false
  try {
    const start = parseISO(startIso.slice(0, 10))
    const end = parseISO(endIso.slice(0, 10))
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return false
    let total = 0
    let saturdays = 0
    for (let day = start, guard = 0; day <= end && guard < 400; day = addDays(day, 1), guard += 1) {
      const weekday = day.getDay()
      if (weekday === 6) {
        saturdays += 1
        total += 0.5
      } else if (weekday !== 0) {
        total += 1
      }
    }
    // Return on the End Date itself means the leave ends at midday of a full working day.
    if (returnIso && returnIso.slice(0, 10) === endIso.slice(0, 10) && end.getDay() !== 6 && end.getDay() !== 0) {
      total -= 0.5
    }
    return saturdays > 0 && Math.abs(total - appliedDays) < 1e-9
  } catch {
    return false
  }
}

function formatDays(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '')
}

function LeaveMetric({
  label,
  value,
  loading = false,
  emphasized = false,
  text,
}: {
  label: string
  value: number | null
  loading?: boolean
  emphasized?: boolean
  /** Shown instead of the day count (e.g. "Unlimited"). */
  text?: string
}) {
  return (
    <div
      className={`min-w-0 rounded-lg border px-3 py-3 ${
        emphasized
          ? 'border-emerald-300 bg-emerald-50'
          : 'border-slate-200 bg-slate-50'
      }`}
    >
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      {loading ? (
        <Skeleton className="mt-2 h-6 w-16" />
      ) : (
        <p
          className={`mt-1 text-lg font-bold ${
            emphasized ? 'text-emerald-800' : 'text-slate-800'
          }`}
        >
          {text ?? (value !== null ? `${formatDays(value)} days` : DASH)}
        </p>
      )}
    </div>
  )
}

function payloadValue(payload: Record<string, unknown>, keys: string[], fallback = DASH) {
  for (const key of keys) {
    const value = payload[key]
    if (value === undefined || value === null || String(value).trim() === '') continue
    // BC unset dates arrive as 0001-01-01 — keep searching fallbacks.
    if (String(value).trim().startsWith('0001-01-01')) continue
    // Days Applied = 0 with no real date usually means the field was never saved.
    if (keys.some((k) => /days/i.test(k)) && Number(value) === 0) continue
    return String(value)
  }
  return fallback
}

function formatPayloadDate(value: string) {
  if (!value || value.startsWith('0001-01-01') || value === DASH) return DASH
  return formatPretty(value) || value
}

function formatReturnDate(returnValue: string, endValue: string) {
  const formatted = formatPayloadDate(returnValue)
  if (formatted === DASH) return DASH
  const sameDate = returnValue.slice(0, 10) === endValue.slice(0, 10)
  return `${formatted}${sameDate ? ' (Afternoon)' : ''}`
}

function normalizeLeaveTypeCode(value: unknown) {
  return String(value ?? '').trim().toUpperCase()
}

/**
 * Business Central can briefly leave the leave header in Open/Pending even
 * after the current approval cycle has reached a terminal state.  Use the
 * approval timeline as a second source for action locking so an already
 * approved/cancelled request never exposes a destructive action.
 */
function effectiveLeaveStatus(request: PortalRequest | undefined): string {
  if (!request) return ''
  if (request.status === 'Posted') return 'Posted'
  if (['Approved', 'Rejected', 'Cancelled', 'Returned'].includes(request.status)) return request.status

  const approvalStatuses = request.approvalSteps.map((step) => step.status)
  if (approvalStatuses.some((status) => status === 'Rejected')) return 'Rejected'
  if (
    approvalStatuses.length > 0 &&
    approvalStatuses.every((status) => status === 'Approved')
  ) {
    return 'Approved'
  }

  return request.status
}

function resolveCreatedLeaveRequestId(result: {
  request?: { id?: string; requestNo?: string }
  documentNo?: string
  returnValue?: string
}) {
  if (result.request?.id) return result.request.id
  if (result.documentNo) return `leave-${result.documentNo}`
  if (result.request?.requestNo) return `leave-${result.request.requestNo}`
  const raw = String(result.returnValue ?? '').trim()
  if (raw && !['true', 'false', '1', '0', 'yes', 'no'].includes(raw.toLowerCase())) {
    return `leave-${raw}`
  }
  return ''
}

function resolveCreatedLeaveDocumentNo(result: {
  request?: { requestNo?: string }
  documentNo?: string
  returnValue?: string
}) {
  if (result.documentNo) return result.documentNo
  if (result.request?.requestNo) return result.request.requestNo
  const raw = String(result.returnValue ?? '').trim()
  if (raw && !['true', 'false', '1', '0', 'yes', 'no'].includes(raw.toLowerCase())) {
    return raw
  }
  return ''
}

function upsertCreatedLeaveListRow(rows: LeaveListRow[] | undefined, created: LeaveListRow) {
  return [created, ...(rows ?? []).filter((row) => row.ApplicationCode !== created.ApplicationCode)]
}

async function reconcileCreatedLeaveListRowFromBc(
  created: LeaveListRow,
  queryClient: ReturnType<typeof useQueryClient>,
) {
  // SOAP confirms the record before ABH's OData endpoint always exposes it. Keep the
  // confirmed draft visible while quietly retrying the authoritative BC list.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 750 + attempt * 750))
    try {
      const rows = await listLeaveRequestsSilently()
      if (rows.some((row) => row.ApplicationCode === created.ApplicationCode)) {
        queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], rows)
        return
      }
    } catch {
      // Preserve the confirmed SOAP result and retry until OData catches up.
    }
    queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
      upsertCreatedLeaveListRow(rows, created),
    )
  }
}

export function LeaveRequest() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const confirm = useConfirm()
  const progress = useProgress()
  const [searchParams, setSearchParams] = useSearchParams()
  const leaveListQuery = useQuery({
    queryKey: ['hr', 'leave-list'],
    queryFn: () => listLeaveRequests(),
  })
  const approvalRouteQuery = useQuery({
    queryKey: ['hr', 'leave-approval-route'],
    queryFn: fetchLeaveApprovalRoute,
  })
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null)
  const [pendingScrollToDetail, setPendingScrollToDetail] = useState(false)
  const [detailAction, setDetailAction] = useState<string | null>(null)
  const [postingLeaveNo, setPostingLeaveNo] = useState<string | null>(null)
  const detailQuery = useQuery({
    queryKey: ['hr', 'leave-detail', selectedRequestId],
    queryFn: async (): Promise<PortalRequest> => {
      const requestNo = selectedRequestId!.replace(/^leave-/i, '')
      try {
        return await fetchLeaveRequestDetail(requestNo)
      } catch {
        return getModuleRequest({ module: 'leave', entity: 'leave' }, selectedRequestId!)
      }
    },
    enabled: Boolean(selectedRequestId),
  })
  const [leaveType, setLeaveType] = useState('')
  const [balance, setBalance] = useState<number | null>(null)
  const [leaveEntitlement, setLeaveEntitlement] = useState<number | null>(null)
  const [carryForwardBalance, setCarryForwardBalance] = useState<number | null>(null)
  const [totalAvailableLeaveBalance, setTotalAvailableLeaveBalance] = useState<number | null>(null)
  const [totalLeaveTakenToDate, setTotalLeaveTakenToDate] = useState<number | null>(null)
  const [leaveAccruedToDate, setLeaveAccruedToDate] = useState<number | null>(null)
  const [balanceUnlimitedDays, setBalanceUnlimitedDays] = useState<boolean | null>(null)
  const [balanceMaximumApplicationDays, setBalanceMaximumApplicationDays] = useState<number | null>(null)
  const [isHourly, setIsHourly] = useState(false)
  const [pendingDuplicate, setPendingDuplicate] = useState(false)
  const [balanceLoading, setBalanceLoading] = useState(false)
  const [types, setTypes] = useState<LeaveType[]>([])
  const [relievers, setRelievers] = useState<Array<{ value: string; label: string }>>([])
  const [submittingForm, setSubmittingForm] = useState(false)
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'creating'>('idle')
  const availableTypes = types
  const leaveTypeNameByCode = useMemo(
    () => new Map(
      types.map((type) => [normalizeLeaveTypeCode(type.code), type.description]),
    ),
    [types],
  )

  useEffect(() => {
    const application = searchParams.get('application')?.trim()
    if (!application) return
    setSelectedRequestId(`leave-${application}`)
    setPendingScrollToDetail(true)
    const next = new URLSearchParams(searchParams)
    next.delete('application')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    fetchLeaveTypes()
      .then(setTypes)
      .catch(() => setTypes([]))
    fetchRelievers()
      .then(setRelievers)
      .catch(() => setRelievers([]))
  }, [])

  const [appliedDays, setAppliedDays] = useState('')
  const [appliedHours, setAppliedHours] = useState('')
  const [halfDay, setHalfDay] = useState<HalfDayValue>('0')
  const [startDate, setStartDate] = useState('')
  const [startDateTime, setStartDateTime] = useState('')
  const [endDate, setEndDate] = useState('')
  const [returnDate, setReturnDate] = useState('')
  const [datesLoading, setDatesLoading] = useState(false)
  const [reliever, setReliever] = useState('')
  const [reason, setReason] = useState('')
  const [familyMember, setFamilyMember] = useState('')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [leavePatternMode, setLeavePatternMode] = useState<'consecutive' | 'flexible'>('consecutive')
  const [flexibleDays, setFlexibleDays] = useState<FlexibleLeaveDay[]>([])
  const [rangeStart, setRangeStart] = useState('')
  const [rangeEnd, setRangeEnd] = useState('')
  const [singleDateInput, setSingleDateInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const duplicatePendingBlocked = env.BLOCK_DUPLICATE_PENDING_LEAVE && pendingDuplicate
  const selectedLeaveType = types.find((type) => type.code === leaveType)
  const isMourningLeave =
    selectedLeaveType?.requiresFamilyMember === true ||
    /mourn|bereav|funeral|compassionate/i.test(
      `${selectedLeaveType?.description ?? ''} ${selectedLeaveType?.code ?? ''}`,
    )
  const isMaternityLeave =
    selectedLeaveType?.requiresDeliveryDate === true ||
    /matern|prenatal|pre-natal|pre natal/i.test(
      `${selectedLeaveType?.description ?? ''} ${selectedLeaveType?.code ?? ''}`,
    )
  const requiresMedicalAttachment =
    selectedLeaveType?.requiresMedicalAttachment === true ||
    /sick|medical|illness|hospital/i.test(
      `${selectedLeaveType?.description ?? ''} ${selectedLeaveType?.code ?? ''}`,
    )
  const requiresWeddingAttachment =
    selectedLeaveType?.requiresWeddingAttachment === true ||
    /wedding|marriage/i.test(
      `${selectedLeaveType?.description ?? ''} ${selectedLeaveType?.code ?? ''}`,
    )
  const todayIso = format(new Date(), 'yyyy-MM-dd')
  const tomorrowIso = format(addDays(new Date(), 1), 'yyyy-MM-dd')
  const familyMemberOptions = LEAVE_FAMILY_MEMBER_OPTIONS.map((value) => ({ value, label: value }))
  const unlimitedDays = balanceUnlimitedDays ?? selectedLeaveType?.unlimitedDays === true
  const maximumApplicationDays =
    balanceMaximumApplicationDays ?? selectedLeaveType?.maximumApplicationDays ?? null
  const showSecondary = leaveType !== '' && balance !== null && !duplicatePendingBlocked && !balanceLoading
  const canSubmit =
    showSecondary &&
    (unlimitedDays || balance > 0 || isMaternityLeave) &&
    (!isMaternityLeave || Boolean(deliveryDate))

  const loadLeaveBalanceForType = useCallback(async (code: string) => {
    setBalanceUnlimitedDays(null)
    setBalanceMaximumApplicationDays(null)
    if (!code) {
      setBalance(null)
      setLeaveEntitlement(null)
      setCarryForwardBalance(null)
      setTotalAvailableLeaveBalance(null)
      setTotalLeaveTakenToDate(null)
      setLeaveAccruedToDate(null)
      return
    }
    setBalanceLoading(true)
    try {
      const res = await getLeaveBalance(code)
      const annualFigures = resolveAnnualLeaveFigures(res)
      // All application validation below uses this live Available Leave Balance.
      // Total Available Leave Balance is displayed separately and never used as a limit.
      setBalance(resolveApplicableLeaveBalance(res))
      setLeaveEntitlement(annualFigures.entitlement)
      setCarryForwardBalance(annualFigures.carryForward)
      setTotalAvailableLeaveBalance(annualFigures.totalAvailable)
      setTotalLeaveTakenToDate(annualFigures.takenToDate)
      setLeaveAccruedToDate(annualFigures.accruedToDate)
      setBalanceUnlimitedDays(res.unlimitedDays ?? null)
      setBalanceMaximumApplicationDays(res.maximumApplicationDays ?? null)
      setIsHourly(res.isHourly)
      setPendingDuplicate(res.pendingCount > 0)
      if (env.BLOCK_DUPLICATE_PENDING_LEAVE && res.pendingCount > 0) {
        setError(
          'You cannot apply a new leave while there is another one of the same type that is pending approval.',
        )
      }
    } catch (err: unknown) {
      setBalance(null)
      setLeaveEntitlement(null)
      setCarryForwardBalance(null)
      setTotalAvailableLeaveBalance(null)
      setTotalLeaveTakenToDate(null)
      setLeaveAccruedToDate(null)
      setBalanceUnlimitedDays(null)
      setBalanceMaximumApplicationDays(null)
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load the selected leave balance from Business Central.',
      )
    } finally {
      setBalanceLoading(false)
    }
  }, [])

  useEffect(() => {
    setEndDate('')
    setReturnDate('')
    setAppliedDays('')
    setAppliedHours('')
    setStartDate('')
    setStartDateTime('')
    setHalfDay('0')
    setError(null)
    setSuccess(null)
    setDeliveryDate('')
    void loadLeaveBalanceForType(leaveType)
  }, [leaveType, loadLeaveBalanceForType])

  // After BC approves leave, refresh the form balance for the same type.
  useEffect(() => {
    const selected = detailQuery.data
    if (!selected || effectiveLeaveStatus(selected) !== 'Approved') return
    const approvedType = payloadValue(selected.payload ?? {}, [
      'LeaveType',
      'Leave_Type',
      'LeaveTypeCode',
      'Leave_Type_Code',
    ])
    if (!approvedType || approvedType === DASH) return
    void queryClient.invalidateQueries({ queryKey: ['hr', 'leave-balance', approvedType] })
    if (approvedType === leaveType) {
      void loadLeaveBalanceForType(leaveType)
    }
  }, [detailQuery.data, leaveType, loadLeaveBalanceForType, queryClient])

  const leaveDatesRequestId = useRef(0)

  // After a draft is created the Request Approval step lives in the detail card further down
  // the page. Scroll the user straight to it so the next action is in front of them instead
  // of leaving them on the form wondering whether anything happened.
  const detailCardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pendingScrollToDetail || !selectedRequestId) return
    const frame = requestAnimationFrame(() => {
      detailCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setPendingScrollToDetail(false)
    })
    return () => cancelAnimationFrame(frame)
  }, [pendingScrollToDetail, selectedRequestId])

  useEffect(() => {
    if (leavePatternMode === 'flexible') return
    setEndDate('')
    setReturnDate('')

    if (isMaternityLeave) return

    const duration = isHourly
      ? Number(appliedHours)
      : halfDay !== '0'
        ? 0.5
        : Number(appliedDays)
    const starting = isHourly ? startDateTime : startDate
    if (!duration || !starting || !leaveType) return

    if (!unlimitedDays && balance !== null && duration > balance) {
      setError(`Insufficient leave balance. Available: ${formatDays(balance)} day(s).`)
      return
    }
    if (unlimitedDays && maximumApplicationDays !== null && maximumApplicationDays > 0 && duration > maximumApplicationDays) {
      setError(`The maximum number of days you can apply for is ${formatDays(maximumApplicationDays)}.`)
      return
    }
    if (isHourly && duration > 4) {
      setError('Oops! you cannot apply more than 4 hours on half-day leave.')
      return
    }

    const dateOnly = isHourly ? starting.slice(0, 10) : starting
    const requestId = ++leaveDatesRequestId.current
    setError(null)
    setDatesLoading(true)
    getLeaveDates(leaveType, duration, dateOnly, halfDay)
      .then((res) => {
        if (requestId !== leaveDatesRequestId.current) return
        if (res.isWeekend) {
          // Saturday is half a working day at ABH, so leave may start on it; Sunday is not a working day.
          setError(res.message || 'Leave cannot start on a Sunday.')
          if (isHourly) setStartDateTime('')
          else setStartDate('')
          return
        }
        setEndDate(res.endDate)
        setReturnDate(res.returnDate)
      })
      .catch((err: unknown) => {
        if (requestId !== leaveDatesRequestId.current) return
        const message =
          err instanceof AuthApiError
            ? err.message
            : 'Could not calculate leave dates. Check start date and applied days.'
        setError(message)
      })
      .finally(() => {
        if (requestId === leaveDatesRequestId.current) setDatesLoading(false)
      })
  }, [appliedDays, appliedHours, startDate, startDateTime, halfDay, leaveType, isHourly, balance, unlimitedDays, maximumApplicationDays, isMaternityLeave])

  useEffect(() => {
    if (halfDay === '1' || halfDay === '2') {
      setAppliedDays('0.5')
    }
  }, [halfDay])

  useEffect(() => {
    if (leavePatternMode !== 'flexible') return
    const activeDays = flexibleDays.filter((d) => d.period !== 'DUTY')
    if (activeDays.length === 0) {
      setAppliedDays('')
      setStartDate('')
      setEndDate('')
      setReturnDate('')
      return
    }
    const total = activeDays.reduce((sum, d) => sum + d.units, 0)
    const sortedDates = [...activeDays].map((d) => d.date).sort()
    const earliest = sortedDates[0] || ''
    const latest = sortedDates[sortedDates.length - 1] || ''
    const nextReturn = latest ? computeNextWorkingDay(latest) : ''

    setAppliedDays(total > 0 ? String(total) : '')
    setStartDate(earliest)
    setEndDate(latest)
    setReturnDate(nextReturn)
    setHalfDay('0')
  }, [flexibleDays, leavePatternMode])

  const updateFlexibleDayPeriod = (date: string, newPeriod: LeaveSchedulePeriod) => {
    let units = 1.0
    if (newPeriod === 'AM' || newPeriod === 'PM') units = 0.5
    else if (newPeriod === 'DUTY') units = 0.0

    setFlexibleDays((prev) =>
      prev.map((item) => (item.date === date ? { ...item, period: newPeriod, units } : item)),
    )
  }

  const removeFlexibleDay = (date: string) => {
    setFlexibleDays((prev) => prev.filter((item) => item.date !== date))
  }

  const addSingleFlexibleDay = (date: string) => {
    if (!date) return
    if (flexibleDays.some((d) => d.date === date)) {
      toast.error('Date already added to schedule')
      return
    }
    const dayOfWeek = format(parseISO(date), 'EEEE')
    setFlexibleDays((prev) =>
      [...prev, { date, dayOfWeek, period: 'FULL' as LeaveSchedulePeriod, units: 1.0 }].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
    )
    setSingleDateInput('')
  }

  const handleGenerateRange = () => {
    if (!rangeStart || !rangeEnd) {
      toast.error('Please enter both Period Start and Period End dates')
      return
    }
    const generated = generateDatesBetween(rangeStart, rangeEnd)
    if (generated.length === 0) {
      toast.error('Period End date must be on or after Period Start date')
      return
    }
    setFlexibleDays(generated)
    toast.success(`Generated schedule with ${generated.length} working days. You can adjust each day below.`)
  }

  const clearLeaveInputs = () => {
    setLeaveType('')
    setAppliedDays('')
    setAppliedHours('')
    setHalfDay('0')
    setStartDate('')
    setStartDateTime('')
    setEndDate('')
    setReturnDate('')
    setReliever('')
    setFamilyMember('')
    setDeliveryDate('')
    setReason('')
    setLeavePatternMode('consecutive')
    setFlexibleDays([])
    setRangeStart('')
    setRangeEnd('')
    setSingleDateInput('')
  }

  const resetForm = () => {
    clearLeaveInputs()
    setError(null)
    setSuccess(null)
    setSelectedRequestId(null)
    // "New Request" starts a genuinely fresh form at the top of the page.
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const deleteLeaveDraft = async (requestNo: string) => {
    const confirmed = await confirm({
      title: 'Permanently delete leave draft',
      message: `Delete leave draft ${requestNo}? This cannot be undone.`,
      confirmLabel: 'Delete draft',
      tone: 'danger',
    })
    if (!confirmed) return

    setDetailAction(`delete:${requestNo}`)
    const progressId = progress.show({
      title: 'Deleting leave draft…',
      message: 'Removing the draft from Business Central — please wait.',
      blocking: true,
    })
    try {
      const result = await deleteLeaveRequest(requestNo)
      if (!result.ok) throw new Error(result.message || 'Leave draft deletion failed')
      queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
        (rows ?? []).filter((row) => row.ApplicationCode !== requestNo),
      )
      if (selectedRequestId === `leave-${requestNo}`) {
        queryClient.removeQueries({ queryKey: ['hr', 'leave-detail', selectedRequestId] })
        setSelectedRequestId(null)
      }
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-schedule'] })
      toast.success(result.message || 'Leave draft permanently deleted')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Leave draft deletion failed', 'Delete failed')
    } finally {
      progress.hide(progressId)
      setDetailAction(null)
    }
  }

  const postApprovedLeave = async (requestNo: string) => {
    setPostingLeaveNo(requestNo)
    const progressId = progress.show({
      title: 'Posting leave…',
      message: 'Writing the approved leave to the balance.',
      blocking: true,
    })
    try {
      const result = await postLeaveRequest(requestNo)
      if (!result.ok) throw new Error(result.message || 'Leave posting failed')
      await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-list'] })
      await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-balance'] })
      await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-detail'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(result.message || 'Leave posted. The balance has been reduced.')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Leave posting failed', 'Post failed')
    } finally {
      progress.hide(progressId)
      setPostingLeaveNo(null)
    }
  }

  const leaveColumns: DataTableColumn<LeaveListRow>[] = [
    { id: 'code', header: 'Application No.', cell: (row) => row.ApplicationCode },
    {
      id: 'type',
      header: 'Leave Type',
      cell: (row) => {
        const typeCode = normalizeLeaveTypeCode(row.LeaveTypeCode || row.LeaveType)
        return leaveTypeNameByCode.get(typeCode) || row.LeaveType || DASH
      },
    },
    { id: 'days', header: 'Days', cell: (row) => row.DaysApplied ?? '—' },
    { id: 'start', header: 'Start', cell: (row) => formatPayloadDate(row.StartDate ?? '') },
    {
      id: 'return',
      header: 'Return',
      cell: (row) =>
        formatPayloadDate(row.ReturnDate || row.ExpectedReturnDate || ''),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={row.Status} />
          {row.Status === 'Approved' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={postingLeaveNo === row.ApplicationCode}
              onClick={(event) => {
                event.stopPropagation()
                void postApprovedLeave(row.ApplicationCode)
              }}
            >
              Post
            </Button>
          ) : null}
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(event) => {
              event.stopPropagation()
              setSelectedRequestId(`leave-${row.ApplicationCode}`)
              setPendingScrollToDetail(true)
            }}
          >
            <Eye className="h-4 w-4" />
            View
          </Button>
          {['Open', 'Draft'].includes(row.Status) ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-red-700 hover:bg-red-50 hover:text-red-800"
              disabled={detailAction === `delete:${row.ApplicationCode}`}
              onClick={(event) => {
                event.stopPropagation()
                void deleteLeaveDraft(row.ApplicationCode)
              }}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const submittedStartDate = isHourly ? startDateTime.slice(0, 10) : startDate
    const submittedDays = isHourly
      ? Number(appliedHours || 0)
      : halfDay !== '0'
        ? 0.5
        : Number(appliedDays || 0)
    if (isMaternityLeave) {
      if (!deliveryDate) {
        setError('Please enter the expected delivery date for maternity leave.')
        return
      }
    } else if (!leaveType || !reason.trim() || !endDate || !submittedStartDate || !submittedDays) {
      setError('Please complete all required fields.')
      return
    }
    if (isMourningLeave && !familyMember) {
      setError('Please select the family member for mourning leave.')
      return
    }
    if (
      requiresMedicalAttachment &&
      (submittedStartDate < todayIso || submittedStartDate > tomorrowIso)
    ) {
      setError('Sick leave can only start today or tomorrow.')
      return
    }
    if (!isMaternityLeave && !unlimitedDays && balance !== null && submittedDays > balance) {
      setError(`Insufficient leave balance. Available: ${formatDays(balance)} day(s).`)
      return
    }
    if (
      !isMaternityLeave &&
      unlimitedDays &&
      maximumApplicationDays !== null &&
      maximumApplicationDays > 0 &&
      submittedDays > maximumApplicationDays
    ) {
      setError(`The maximum number of days you can apply for is ${formatDays(maximumApplicationDays)}.`)
      return
    }
    const isFlexible = leavePatternMode === 'flexible' && flexibleDays.length > 0
    const activeDays = isFlexible ? flexibleDays.filter((d) => d.period !== 'DUTY') : []
    let finalReason = reason.trim()
    if (isFlexible) {
      if (activeDays.length === 0) {
        setError('Please select at least one leave day (Full Day, Morning, or Afternoon) in your flexible schedule.')
        return
      }
      const scheduleSummary = activeDays
        .map((d) => `${formatPretty(d.date)} (${d.period === 'FULL' ? 'Full Day' : d.period === 'AM' ? 'Morning' : 'Afternoon'})`)
        .join(', ')
      finalReason = `[Flexible Schedule: ${scheduleSummary}] — ${reason.trim()}`
    }

    // Business Central "HR Leave Application"."Reason for leave" field has a strict Text[50] limit.
    const userReason = reason.trim()
    const bcReason = isFlexible
      ? (userReason ? `Flexible: ${userReason}` : 'Flexible schedule leave').slice(0, 50)
      : userReason.slice(0, 50)

    const confirmed = await confirm({
      title: 'Create leave application',
      message:
        requiresMedicalAttachment || requiresWeddingAttachment
          ? 'Create this leave as a draft? After it is created, upload the required attachment below, then click Request Approval.'
          : 'Create this leave application as a draft? You can then request approval below.',
      confirmLabel: 'Create application',
    })
    if (!confirmed) return
    setSubmittingForm(true)
    setSubmitPhase('creating')
    const progressId = progress.show({
      title: 'Creating leave application…',
      message: 'Saving your request — please wait.',
      blocking: true,
    })
    try {
      // Always create the draft first. Attachment + approval checks happen later.
      const result = await submitLeaveRequest({
        leaveType,
        appliedDays: isMaternityLeave ? 1 : submittedDays,
        startDate: isMaternityLeave ? deliveryDate : submittedStartDate,
        isHalfDayLeave: halfDay,
        reliever,
        reason: bcReason,
        fullReason: finalReason,
        flexibleSchedule: isFlexible ? activeDays : undefined,
        endDate: isMaternityLeave ? '' : endDate,
        returnDate: isMaternityLeave ? '' : returnDate,
        familyMember: isMourningLeave ? familyMember : '',
        deliveryDate: isMaternityLeave ? deliveryDate : '',
        requestApproval: false,
      })
      if (result.ok || resolveCreatedLeaveDocumentNo(result)) {
        const documentNo = resolveCreatedLeaveDocumentNo(result)
        const createdRequestId = documentNo
          ? `leave-${documentNo}`
          : resolveCreatedLeaveRequestId(result)
        const finalStatus = result.request?.status ?? 'Open'
        const createdListRow: LeaveListRow | null = documentNo
          ? {
              ApplicationCode: documentNo,
              LeaveType: selectedLeaveType?.description || leaveType,
              LeaveTypeCode: leaveType,
              ApplicationDate: format(new Date(), 'yyyy-MM-dd'),
              DaysApplied: isMaternityLeave ? 1 : submittedDays,
              StartDate: isMaternityLeave ? deliveryDate : submittedStartDate,
              EndDate: isMaternityLeave ? '' : endDate,
              ReturnDate: isMaternityLeave ? '' : returnDate,
              Status: finalStatus,
            }
          : null

        if (createdListRow) {
          queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
            upsertCreatedLeaveListRow(rows, createdListRow),
          )
        }

        await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
        await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-schedule'] })
        if (leaveType) {
          await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-balance', leaveType] })
        }
        if (createdListRow) {
          queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
            upsertCreatedLeaveListRow(rows, createdListRow),
          )
          void reconcileCreatedLeaveListRowFromBc(createdListRow, queryClient)
        } else {
          await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-list'] })
        }

        if (createdRequestId && documentNo) {
          setSelectedRequestId(createdRequestId)
          let detail: PortalRequest | null = null
          for (let attempt = 0; attempt < 4; attempt += 1) {
            try {
              detail = await fetchLeaveRequestDetail(documentNo)
              break
            } catch {
              if (attempt < 3) {
                await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
              }
            }
          }
          if (detail) {
            queryClient.setQueryData(['hr', 'leave-detail', createdRequestId], {
              ...detail,
              status: finalStatus,
              approvalSteps:
                finalStatus === 'Open' || finalStatus === 'Draft' ? [] : detail.approvalSteps,
            })
          }
          clearLeaveInputs()
          setPendingScrollToDetail(true)
        }

        setSuccess(
          documentNo
            ? requiresMedicalAttachment || requiresWeddingAttachment
              ? 'Leave draft created. Upload the required attachment below, then click Request Approval.'
              : 'Leave application created as a draft. Review it below, then click Request Approval.'
            : result.message,
        )
        setError(null)
        toast.success(
          documentNo
            ? 'Leave application created. Continue below.'
            : result.message ?? 'Leave application processed.',
        )
      } else {
        setError(result.message ?? 'Submission failed.')
        toast.error(result.message ?? 'Submission failed.', 'Leave not submitted')
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Submission failed.')
      toast.error(err instanceof Error ? err.message : 'Submission failed.', 'Leave not submitted')
    } finally {
      progress.hide(progressId)
      setSubmittingForm(false)
      setSubmitPhase('idle')
    }
  }

  const refreshLeave = async () => {
    await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-list'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    if (selectedRequestId) await detailQuery.refetch()
  }

  const cancelSelectedLeave = async () => {
    const selected = detailQuery.data
    if (!selected) return
    const effectiveStatus = effectiveLeaveStatus(selected)
    const sentBack = sentBackInfo(selected)
    const canReopen =
      effectiveStatus === 'Pending Approval' ||
      (effectiveStatus === 'Returned' && Boolean(sentBack?.reopenRequired))
    if (!canReopen) {
      toast.error(
        effectiveStatus === 'Approved'
          ? 'Approved leave applications cannot be cancelled.'
          : ['Open', 'Draft', 'Returned'].includes(effectiveStatus)
            ? 'This application is already a draft. Use Delete Draft to remove it permanently.'
            : 'This leave application can no longer be cancelled.',
        'Cancellation blocked',
      )
      return
    }

    const confirmed = await confirm({
      title: 'Cancel pending approval',
      message: `Cancel approval for ${selected.requestNo} and reopen it as a draft?`,
      confirmLabel: 'Cancel approval',
      tone: 'danger',
    })
    if (!confirmed) return
    setDetailAction('cancel')
    const progressId = progress.show({
      title: 'Cancelling leave…',
      message: 'Updating your request — please wait.',
      blocking: true,
    })
    try {
      const result = await cancelLeaveRequest(selected.requestNo)
      if (!result.ok) throw new Error(result.message || 'Leave cancellation failed')
      await refreshLeave()
      const nextStatus = ['Open', 'Draft'].includes(result.status ?? '')
        ? result.status!
        : 'Open'
      const nextApprovalSteps: ApprovalStep[] = []
      queryClient.setQueryData(['hr', 'leave-detail', selected.id], {
        ...selected,
        status: nextStatus,
        approvalSteps: nextApprovalSteps,
      })
      queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
        (rows ?? []).map((row) =>
          row.ApplicationCode === selected.requestNo ? { ...row, Status: nextStatus } : row,
        ),
      )
      const cancelledType = payloadValue(selected.payload ?? {}, [
        'LeaveType',
        'Leave_Type',
        'LeaveTypeCode',
        'Leave_Type_Code',
      ])
      if (cancelledType && cancelledType !== DASH) {
        await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-balance', cancelledType] })
      }
      toast.success(result.message || 'Approval cancelled; draft reopened')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Leave cancellation failed', 'Cancel failed')
    } finally {
      progress.hide(progressId)
      setDetailAction(null)
    }
  }

  const requestSelectedLeaveApproval = async () => {
    const selected = detailQuery.data
    if (!selected) return
    const effectiveStatus = effectiveLeaveStatus(selected)
    const sentBack = sentBackInfo(selected)
    const isReopenedSentBack = effectiveStatus === 'Returned' && !sentBack?.reopenRequired
    if (!['Open', 'Draft'].includes(effectiveStatus) && !isReopenedSentBack) {
      toast.error(
        effectiveStatus === 'Cancelled'
          ? 'Cancelled leave applications cannot be sent for approval.'
          : effectiveStatus === 'Approved'
            ? 'This leave application is already approved.'
            : effectiveStatus === 'Returned'
              ? 'Press Reopen to Correct first before sending this leave application for approval.'
              : 'This leave application cannot be sent for approval in its current state.',
        'Approval blocked',
      )
      return
    }

    const leaveTypeText = [
      payloadValue(selected.payload ?? {}, [
        'LeaveType',
        'Leave_Type',
        'LeaveTypeCode',
        'Leave_Type_Code',
      ]),
      payloadValue(selected.payload ?? {}, [
        'LeaveTypeDescription',
        'Leave_Type_Description',
        'Description',
      ]),
    ]
      .filter((value) => value && value !== DASH)
      .join(' ')
    const needsMedicalAttachment = /sick|medical|illness|hospital/i.test(leaveTypeText)
    const needsWeddingAttachment = /wedding|marriage/i.test(leaveTypeText)
    if (
      (needsMedicalAttachment || needsWeddingAttachment) &&
      (selected.attachments?.length ?? 0) === 0
    ) {
      toast.error(
        needsMedicalAttachment
          ? 'Upload a supporting medical attachment before requesting approval for sick leave.'
          : 'Upload a wedding / marriage certificate before requesting approval for marriage leave.',
        'Attachment required',
      )
      return
    }

    const confirmed = await confirm({
      title: 'Request leave approval',
      message: `Send leave application ${selected.requestNo} for approval?`,
      confirmLabel: 'Request approval',
    })
    if (!confirmed) return
    setDetailAction('approval')
    const progressId = progress.show({
      title: 'Sending for approval…',
      message: 'Submitting your request — please wait.',
      blocking: true,
    })
    try {
      const result = await requestLeaveApproval(selected.requestNo)
      const confirmed =
        result.confirmedInBc ?? ['Pending Approval', 'Approved'].includes(result.status ?? '')
      if (!confirmed && result.diagnostic) {
        // Ground-truth from BC so we can tell a workflow issue (senderAll=0)
        // apart from a detection issue (senderAll>0 but no match for this leave).
        console.warn(
          `[leave-approval] ${selected.requestNo}: BC returned "${result.diagnostic.soapReturnValue}" ` +
            `but no pending entry detected. senderAll=${result.diagnostic.senderAll} ` +
            `byDoc=${result.diagnostic.byDoc} senderMatches=${result.diagnostic.senderMatches} ` +
            `headerStatus="${result.diagnostic.headerStatus}"`,
          result.diagnostic.senderDocs,
        )
      }
      if (!result.ok || !confirmed) {
        void queryClient.invalidateQueries({ queryKey: ['hr', 'leave-detail', selected.id] })
        void queryClient.invalidateQueries({ queryKey: ['hr', 'leave-list'] })
        throw new Error(
          result.message ||
            'Business Central did not move this leave application to Pending Approval (still Open). Verify workflow setup and try again.',
        )
      }
      const nextStatus =
        result.status && result.status !== 'Open' ? result.status : 'Pending Approval'
      const nextApprovalSteps =
        result.approvalSteps && result.approvalSteps.length > 0
          ? result.approvalSteps
          : selected.approvalSteps
      queryClient.setQueryData(['hr', 'leave-detail', selected.id], {
        ...selected,
        status: nextStatus,
        approvalSteps: nextApprovalSteps,
      })
      queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
        (rows ?? []).map((row) =>
          row.ApplicationCode === selected.requestNo ? { ...row, Status: nextStatus } : row,
        ),
      )
      toast.success(result.message || 'Leave application sent for approval')
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      const approvedLeaveType = payloadValue(selected.payload ?? {}, [
        'LeaveType',
        'Leave_Type',
        'LeaveTypeCode',
        'Leave_Type_Code',
      ])
      if (approvedLeaveType && approvedLeaveType !== '—') {
        await queryClient.invalidateQueries({ queryKey: ['hr', 'leave-balance', approvedLeaveType] })
      }
      try {
        const detail = await fetchLeaveRequestDetail(selected.requestNo)
        const mergedApprovalSteps =
          detail.approvalSteps.length > 0
            ? detail.approvalSteps.map((step, index) => {
                const previous = nextApprovalSteps[index]
                if (
                  previous &&
                  previous.actorName &&
                  previous.actorName !== 'Awaiting approver assignment' &&
                  (!step.actorName ||
                    step.actorName === 'Awaiting approver assignment' ||
                    step.actorName === step.actorEmployeeNo)
                ) {
                  return {
                    ...step,
                    actorName: previous.actorName,
                    actorEmployeeNo: step.actorEmployeeNo || ('actorEmployeeNo' in previous ? previous.actorEmployeeNo : undefined),
                  }
                }
                return step
              })
            : nextApprovalSteps
        const detailStatus = ['Pending Approval', 'Approved'].includes(detail.status)
          ? detail.status
          : nextStatus
        queryClient.setQueryData(['hr', 'leave-detail', selected.id], {
          ...detail,
          status: detailStatus,
          approvalSteps: mergedApprovalSteps,
          approverName:
            detail.approverName ||
            mergedApprovalSteps[0]?.actorName ||
            selected.approverName ||
            '',
        })
        if (['Pending Approval', 'Approved'].includes(detail.status)) {
          queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
            (rows ?? []).map((row) =>
              row.ApplicationCode === selected.requestNo ? { ...row, Status: detail.status } : row,
            ),
          )
        }
      } catch {
        // keep cached state when detail refresh fails
      }
      void queryClient.invalidateQueries({ queryKey: ['hr', 'leave-list'] })
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Approval request failed', 'Approval not requested')
    } finally {
      progress.hide(progressId)
      setDetailAction(null)
    }
  }

  const selected = detailQuery.data
  const selectedEffectiveStatus = effectiveLeaveStatus(selected)
  const selectedPayload = selected?.payload ?? {}

  // Keep the list badge in sync with detail (e.g. Rejected while header still says Pending).
  useEffect(() => {
    if (!selected?.requestNo || !selectedEffectiveStatus) return
    queryClient.setQueryData<LeaveListRow[]>(['hr', 'leave-list'], (rows) =>
      (rows ?? []).map((row) =>
        row.ApplicationCode === selected.requestNo && row.Status !== selectedEffectiveStatus
          ? { ...row, Status: selectedEffectiveStatus }
          : row,
      ),
    )
  }, [queryClient, selected?.requestNo, selectedEffectiveStatus])

  const detailApprovalSteps = useMemo(() => {
    if (!selected) return []
    // An Open/Draft application has not entered the approval workflow.  Do not
    // display a configured manager/HOD route as though it were an active BC
    // Approval Entry before the employee clicks Request Approval.
    if (['Open', 'Draft'].includes(selectedEffectiveStatus)) return []
    // Do not hide BC's fallback "Awaiting approver assignment" step. When a
    // leave header is already Pending Approval but BC has not exposed its
    // Approval Entry yet, filtering that step made the entire workflow section
    // disappear (observed with Paternity Leave).
    if (selected.approvalSteps.length > 0) return selected.approvalSteps
    const route = approvalRouteQuery.data ?? []
    if (
      route.length > 0 &&
      ['Pending Approval', 'Approved', 'Rejected'].includes(selectedEffectiveStatus)
    ) {
      return route
    }
    if (selectedEffectiveStatus === 'Pending Approval') {
      const pendingStep: ApprovalStep = {
        id: `leave-${selected.requestNo}-pending`,
        actorEmployeeNo: selected.approverEmployeeNo ?? '',
        actorName:
          selected.approverName ||
          selected.approverEmployeeNo ||
          'Awaiting approver assignment',
        role: 'Checker',
        status: 'Pending Approval',
        timestamp: selected.submittedAt || selected.createdAt || '',
        sequenceNo: 1,
        note:
          'Business Central has marked this application as pending. The assigned approver will appear when the Approval Entry is available.',
      }
      return [pendingStep]
    }
    return []
  }, [selected, selectedEffectiveStatus, approvalRouteQuery.data])
  const selectedSentBack = sentBackInfo(selected)
  const selectedReopenedSentBack = selectedEffectiveStatus === 'Returned' && !selectedSentBack?.reopenRequired
  const selectedIsMutable = selected
    ? ['Open', 'Draft', 'Pending Approval', 'Returned'].includes(selectedEffectiveStatus)
    : false
  const selectedCanRequestApproval = selected
    ? ['Open', 'Draft'].includes(selectedEffectiveStatus) || selectedReopenedSentBack
    : false
  const selectedCanDelete = selectedCanRequestApproval
  const selectedCanCancel =
    selectedEffectiveStatus === 'Pending Approval' ||
    (selectedEffectiveStatus === 'Returned' && Boolean(selectedSentBack?.reopenRequired))

  return (
    <PageWrapper
      title="Leave Requisition"
      showPageHeading={false}
      actions={<PortalNewButton label="New Leave Request" onClick={resetForm} />}
    >
      <form
        onSubmit={handleSubmit}
        className="portal-form-card portal-leave-request-form animate-page-in relative z-20 w-full"
      >
        <div className="portal-form-card-header relative px-4 py-3.5 text-left text-sm font-semibold tracking-tight text-slate-900 sm:px-6 sm:text-base">
          New Leave Request
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          {error ? (
            <div className="rounded border-l-4 border-red-500 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          ) : null}
          {success ? (
            <div className="rounded border-l-4 border-emerald-500 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {success}
            </div>
          ) : null}

          <div className="relative z-30 max-w-md space-y-1.5">
            <Label htmlFor="leaveType">Leave Type</Label>
            <Select
              id="leaveType"
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              placeholder="--select--"
              options={availableTypes.map((t) => ({
                value: t.code,
                label: t.description,
              }))}
            />
          </div>

          {/* Annual leave is shown in Getachew's exact two-row, six-figure order. */}
          {selectedLeaveType?.isAnnual ? (
            <div className="space-y-2">
              <div className="grid gap-3 sm:grid-cols-3">
                <LeaveMetric
                  label="Leave Entitlement"
                  value={leaveEntitlement}
                  loading={balanceLoading}
                />
                <LeaveMetric
                  label="Carry Forward"
                  value={carryForwardBalance}
                  loading={balanceLoading}
                />
                <LeaveMetric
                  label="Total Available Leave Balance"
                  value={totalAvailableLeaveBalance}
                  loading={balanceLoading}
                />
                <LeaveMetric
                  label="Leave Accrued To-Date"
                  value={leaveAccruedToDate}
                  loading={balanceLoading}
                />
                <LeaveMetric
                  label="Total Leave Taken To-Date"
                  value={totalLeaveTakenToDate}
                  loading={balanceLoading}
                />
                <LeaveMetric
                  label="Available Leave Balance"
                  value={balance}
                  loading={balanceLoading}
                  emphasized
                />
              </div>
              <p className="text-xs text-slate-500">
                You can apply only against Available Leave Balance.
              </p>
            </div>
          ) : leaveType ? (
            <div className="max-w-sm">
              <LeaveMetric
                label="Available Leave Balance"
                value={balance}
                loading={balanceLoading}
                emphasized
                text={
                  unlimitedDays && !isMaternityLeave
                    ? maximumApplicationDays !== null && maximumApplicationDays > 0
                      ? `Unlimited (max ${formatDays(maximumApplicationDays)} days per application)`
                      : 'Unlimited'
                    : undefined
                }
              />
            </div>
          ) : null}

          {showSecondary ? (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              {!unlimitedDays && !isMaternityLeave && balance <= 0 ? (
                <div className="rounded border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  You have no available leave balance for this type. Contact HR if you believe this is incorrect.
                </div>
              ) : null}

              {!isMaternityLeave && !isHourly ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <Label className="text-xs font-semibold text-slate-800">Application Schedule Pattern</Label>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Choose whether you are applying for consecutive calendar days or a custom flexible schedule with alternate days &amp; morning/afternoon shifts.
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setLeavePatternMode('consecutive')}
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-all ${
                        leavePatternMode === 'consecutive'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-sm ring-1 ring-emerald-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Calendar className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                      <div>
                        <div>Consecutive Days (Standard)</div>
                        <div className="text-[10px] font-normal text-slate-500">Continuous single date range</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLeavePatternMode('flexible')}
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-all ${
                        leavePatternMode === 'flexible'
                          ? 'border-teal-600 bg-teal-50 text-teal-900 shadow-sm ring-1 ring-teal-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <CalendarDays className="h-4 w-4 text-teal-600 flex-shrink-0" />
                      <div>
                        <div>Flexible / Alternate Days &amp; Shifts</div>
                        <div className="text-[10px] font-normal text-slate-500">Alternate days, Morning / Afternoon shifts</div>
                      </div>
                    </button>
                  </div>
                </div>
              ) : null}

              {leavePatternMode === 'flexible' && !isMaternityLeave && !isHourly ? (
                <div className="rounded-xl border border-teal-200 bg-white p-4 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4 text-teal-600" />
                        Flexible Leave Dates &amp; Shift Breakdown
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Select specific dates, alternate days (on duty vs on leave), and morning or afternoon half days.
                      </p>
                    </div>
                    {flexibleDays.length > 0 ? (
                      <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                        Total: {appliedDays || '0'} day(s) selected
                      </span>
                    ) : null}
                  </div>

                  {/* Range generator & single date adder */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                    <div className="sm:col-span-3">
                      <Label className="text-[11px] font-semibold text-slate-600">Period Start Date</Label>
                      <Input
                        type="date"
                        value={rangeStart}
                        onChange={(e) => setRangeStart(e.target.value)}
                        className="mt-1 h-8 text-xs bg-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Label className="text-[11px] font-semibold text-slate-600">Period End Date</Label>
                      <Input
                        type="date"
                        value={rangeEnd}
                        onChange={(e) => setRangeEnd(e.target.value)}
                        className="mt-1 h-8 text-xs bg-white"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleGenerateRange}
                        className="h-8 w-full border-teal-300 text-teal-800 hover:bg-teal-50"
                      >
                        Generate Date Range
                      </Button>
                    </div>
                    <div className="sm:col-span-3 flex items-end gap-1">
                      <div className="flex-1">
                        <Label className="text-[11px] font-semibold text-slate-600">Add Individual Date</Label>
                        <Input
                          type="date"
                          value={singleDateInput}
                          onChange={(e) => setSingleDateInput(e.target.value)}
                          className="mt-1 h-8 text-xs bg-white"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => addSingleFlexibleDay(singleDateInput)}
                        className="h-8 bg-teal-600 text-white hover:bg-teal-700 px-2.5"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Schedule table */}
                  {flexibleDays.length > 0 ? (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100/80 font-semibold text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Day of Week</th>
                            <th className="py-2 px-3">Leave Shift / Period</th>
                            <th className="py-2 px-3">Units (Days)</th>
                            <th className="py-2 px-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {flexibleDays.map((item) => (
                            <tr
                              key={item.date}
                              className={`transition-colors ${
                                item.period === 'DUTY' ? 'bg-slate-50/50 text-slate-400' : 'bg-white hover:bg-teal-50/20'
                              }`}
                            >
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                {formatPretty(item.date)}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{item.dayOfWeek}</td>
                              <td className="py-2 px-3">
                                <select
                                  value={item.period}
                                  onChange={(e) =>
                                    updateFlexibleDayPeriod(item.date, e.target.value as LeaveSchedulePeriod)
                                  }
                                  className={`rounded border px-2 py-1 text-xs font-medium ${
                                    item.period === 'FULL'
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      : item.period === 'AM' || item.period === 'PM'
                                        ? 'border-teal-300 bg-teal-50 text-teal-900'
                                        : 'border-slate-200 bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  <option value="FULL">Full Day Leave (1.0)</option>
                                  <option value="AM">Morning Leave (0.5 AM)</option>
                                  <option value="PM">Afternoon Leave (0.5 PM)</option>
                                  <option value="DUTY">Working Day / On Duty (0.0)</option>
                                </select>
                              </td>
                              <td className="py-2 px-3 font-bold">
                                {item.period === 'DUTY' ? (
                                  <span className="text-slate-400">0.0 (Duty)</span>
                                ) : (
                                  <span className="text-emerald-700">+{item.units.toFixed(1)} day</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => removeFlexibleDay(item.date)}
                                  className="text-slate-400 hover:text-red-600 p-1"
                                  title="Remove date"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-500 bg-slate-50/50 rounded-lg border border-dashed border-slate-200">
                      Use the date range generator above or add individual dates to build your alternate leave schedule.
                    </div>
                  )}

                  {/* Summary of flexible schedule */}
                  {flexibleDays.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-emerald-50/60 p-3 rounded-lg border border-emerald-200 text-xs text-emerald-950">
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold">Total Applied</span>
                        <span className="font-bold text-sm text-emerald-800">{appliedDays || '0'} day(s)</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold">First Leave Date</span>
                        <span className="font-semibold">{startDate ? formatPretty(startDate) : DASH}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold">Last Leave Date</span>
                        <span className="font-semibold">{endDate ? formatPretty(endDate) : DASH}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold">Return to Duty</span>
                        <span className="font-semibold">{returnDate ? formatPretty(returnDate) : DASH}</span>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                /* Consecutive Standard Mode */
                <>
                  <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
                    {!isHourly ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="appliedDays">Applied Days</Label>
                        <Input
                          id="appliedDays"
                          type="number"
                          step="0.5"
                          min="0.5"
                          value={appliedDays}
                          onChange={(e) => setAppliedDays(e.target.value)}
                          disabled={halfDay !== '0'}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <Label htmlFor="appliedHours">Applied Hours</Label>
                        <Input
                          id="appliedHours"
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="4"
                          value={appliedHours}
                          onChange={(e) => setAppliedHours(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="halfDay">Select Whether Half Day</Label>
                      <Select
                        id="halfDay"
                        value={halfDay}
                        onChange={(e) => setHalfDay(e.target.value as HalfDayValue)}
                        options={halfDayOptions.map((o) => ({ value: o.value, label: o.label }))}
                      />
                    </div>

                    {!isMaternityLeave && !isHourly ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="startDate">Start Date</Label>
                        <Input
                          id="startDate"
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          min={requiresMedicalAttachment ? todayIso : undefined}
                          max={requiresMedicalAttachment ? tomorrowIso : undefined}
                        />
                        {requiresMedicalAttachment ? (
                          <p className="text-xs text-slate-500">
                            Sick leave may start today or tomorrow only.
                          </p>
                        ) : null}
                      </div>
                    ) : !isMaternityLeave ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="startDateTime">Start Date Time</Label>
                        <Input
                          id="startDateTime"
                          type="datetime-local"
                          value={startDateTime}
                          onChange={(e) => setStartDateTime(e.target.value)}
                          min={requiresMedicalAttachment ? `${todayIso}T00:00` : undefined}
                          max={requiresMedicalAttachment ? `${tomorrowIso}T23:59` : undefined}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <Label htmlFor="deliveryDate">
                          Expected Delivery Date <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          id="deliveryDate"
                          type="date"
                          value={deliveryDate}
                          onChange={(e) => setDeliveryDate(e.target.value)}
                          required
                        />
                        <p className="text-xs text-slate-500">
                          Business Central calculates maternity start, end, and return dates from this delivery date.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
                    {!isMaternityLeave ? (
                      <>
                        <div className="space-y-1.5">
                          <Label>Duration</Label>
                          <p className="flex h-10 items-center text-sm font-semibold text-slate-700">
                            {appliedDays || appliedHours || DASH}
                          </p>
                        </div>
                        <div className="space-y-1.5">
                          <Label>End Date</Label>
                          <p className="flex h-10 items-center text-sm font-semibold text-slate-700">
                            {datesLoading ? <Skeleton className="h-5 w-32" /> : endDate ? formatPretty(endDate) : DASH}
                          </p>
                        </div>
                        <div className="space-y-1.5">
                          <Label>Return Date</Label>
                          <p className="flex h-10 items-center text-sm font-semibold text-slate-700">
                            {datesLoading ? (
                              <Skeleton className="h-5 w-32" />
                            ) : returnDate ? (
                              `${formatPretty(returnDate)}${returnDate === endDate ? ' (Afternoon)' : ''}`
                            ) : DASH}
                          </p>
                        </div>
                        {!isHourly &&
                        halfDay === '0' &&
                        !datesLoading &&
                        saturdayCountedAsHalfDay(startDate, endDate, returnDate, Number(appliedDays)) ? (
                          <p className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-900 sm:col-span-3">
                            Saturday is half a working day at ABH, so each Saturday in this period uses 0.5 leave day
                            {returnDate === endDate
                              ? ' — the leave ends at midday on the End Date and you return that afternoon. Add 0.5 day to be off the whole End Date.'
                              : '.'}
                          </p>
                        ) : null}
                      </>
                    ) : (
                      <div className="sm:col-span-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-sm text-sky-900">
                        Start, end, and return dates are calculated automatically after you save the application.
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reliever">Reliever</Label>
                  <Select
                    id="reliever"
                    value={reliever}
                    onChange={(e) => setReliever(e.target.value)}
                    placeholder="select"
                    options={relievers}
                  />
                </div>
                {isMourningLeave && (
                  <div className="space-y-1.5">
                    <Label htmlFor="familyMember">
                      Family Member <span className="text-red-500">*</span>
                    </Label>
                    <Select
                      id="familyMember"
                      value={familyMember}
                      onChange={(e) => setFamilyMember(e.target.value)}
                      placeholder="select"
                      options={familyMemberOptions}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reason">Leave Reason</Label>
                <Textarea
                  id="reason"
                  rows={5}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </div>

              {(requiresMedicalAttachment || requiresWeddingAttachment) ? (
                <div className="space-y-2 rounded-xl border-l-4 border-orange-500 bg-orange-50 p-4 text-sm text-orange-900">
                  <p className="font-bold">
                    {requiresMedicalAttachment
                      ? 'Sick leave attachment'
                      : 'Marriage leave attachment'}
                  </p>
                  <p className="text-xs text-orange-800/90">
                    Create the draft first. Then upload the required
                    {requiresMedicalAttachment ? ' medical supporting document' : ' wedding / marriage certificate'}
                    {' '}on the application below, and click <strong>Request Approval</strong>. Attachment checks run only at that step.
                  </p>
                </div>
              ) : null}

              <div className="flex justify-center pt-2">
                <Button
                  type="submit"
                  variant="accent"
                  className="min-w-[180px] rounded-full"
                  disabled={submittingForm || !canSubmit}
                >
                  {submitPhase === 'creating' || submittingForm
                    ? 'Creating draft…'
                    : 'Create Leave Application'}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </form>

      <div className="relative z-0 mt-6">
        <h2 className="portal-page-title mb-3 text-base font-semibold">My Leave Applications</h2>
        <DataTable
          rows={leaveListQuery.data ?? []}
          columns={leaveColumns}
          getRowId={(row) => row.ApplicationCode}
          selectedRowId={selected?.requestNo}
          onRowClick={(row) => {
            setSelectedRequestId(`leave-${row.ApplicationCode}`)
            setPendingScrollToDetail(true)
          }}
          compact
          emptyTitle="No leave applications yet."
        />
      </div>

      {selectedRequestId ? (
        <div ref={detailCardRef} className="portal-form-card mt-6 scroll-mt-24 overflow-hidden">
          <div className="portal-form-card-header flex items-center justify-between gap-3 px-4 py-3.5 text-slate-900 sm:px-6">
            <h2 className="font-semibold">Leave Application Details</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedRequestId(null)
              }}
            >
              Close
            </Button>
          </div>
          <div className="portal-rise-children space-y-5 p-4 sm:p-6">
            {success ? (
              <div className="rounded border-l-4 border-emerald-500 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {success}
              </div>
            ) : null}
            {detailQuery.isLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : detailQuery.isError || !selected ? (
              <p className="rounded border-l-4 border-red-500 bg-red-50 p-3 text-sm text-red-700">
                Could not load this leave application.
              </p>
            ) : (
              <>
                <RequestProgress status={selectedEffectiveStatus} approvalSteps={selected.approvalSteps} />
                {selectedSentBack ? (
                  <SentBackNotice
                    sentBack={selectedSentBack}
                    busy={detailAction === 'cancel'}
                    onReopen={() => void cancelSelectedLeave()}
                  />
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">Application No.</p>
                    <p className="font-semibold text-slate-900">{selected.requestNo}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selectedEffectiveStatus} />
                    {selectedEffectiveStatus === 'Approved' && selected.requestNo ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={postingLeaveNo === selected.requestNo}
                        onClick={() => void postApprovedLeave(selected.requestNo)}
                      >
                        Post
                      </Button>
                    ) : null}
                  </div>
                </div>

                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <dt className="text-xs text-slate-500">Leave Type</dt>
                    <dd className="text-sm font-medium">
                      {(() => {
                        const description = payloadValue(
                          selectedPayload,
                          [
                            'LeaveTypeDescription',
                            'Leave_Type_Description',
                            'leaveTypeDescription',
                          ],
                          '',
                        )
                        const code = payloadValue(
                          selectedPayload,
                          ['LeaveTypeCode', 'Leave_Type_Code', 'LeaveType', 'Leave_Type', 'leaveType'],
                          '',
                        )
                        return (
                          description ||
                          leaveTypeNameByCode.get(normalizeLeaveTypeCode(code)) ||
                          code ||
                          DASH
                        )
                      })()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Days Applied</dt>
                    <dd className="text-sm font-medium">
                      {payloadValue(selectedPayload, [
                        'DaysApplied',
                        'Days_Applied',
                        'NoofDays',
                        'No_of_Days',
                        'NoOfDays',
                        'Days',
                        'appliedDays',
                      ])}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Start Date</dt>
                    <dd className="text-sm font-medium">
                      {formatPayloadDate(
                        payloadValue(selectedPayload, ['StartDate', 'Start_Date', 'startDate']),
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">End Date</dt>
                    <dd className="text-sm font-medium">
                      {formatPayloadDate(
                        payloadValue(selectedPayload, ['EndDate', 'End_Date', 'endDate']),
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Return Date</dt>
                    <dd className="text-sm font-medium">
                      {formatReturnDate(
                        payloadValue(selectedPayload, [
                          'ReturnDate',
                          'Return_Date',
                          'ExpectedReturnDate',
                          'Expected_Return_Date',
                          'returnDate',
                        ]),
                        payloadValue(selectedPayload, ['EndDate', 'End_Date', 'endDate']),
                      )}
                    </dd>
                  </div>
                  {payloadValue(selectedPayload, ['DeliveryDate', 'Delivery_Date']) !== DASH ? (
                    <div>
                      <dt className="text-xs text-slate-500">Delivery Date</dt>
                      <dd className="text-sm font-medium">
                        {formatPayloadDate(
                          payloadValue(selectedPayload, ['DeliveryDate', 'Delivery_Date']),
                        )}
                      </dd>
                    </div>
                  ) : null}
                  {payloadValue(selectedPayload, ['FamilyMember', 'Family_Member']) !== DASH ? (
                    <div>
                      <dt className="text-xs text-slate-500">Family Member</dt>
                      <dd className="text-sm font-medium">
                        {payloadValue(selectedPayload, ['FamilyMember', 'Family_Member'])}
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="text-xs text-slate-500">Reliever</dt>
                    <dd className="text-sm font-medium">
                      {payloadValue(selectedPayload, ['RelieverName', 'Reliever_Name', 'Reliever'])}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500">Reason</dt>
                    <dd className="text-sm font-medium">
                      {(() => {
                        const rawReason = String(
                          payloadValue(selectedPayload, ['fullReason', 'full_reason', 'Reason', 'reason']) || '',
                        )
                        const flexSchedule = (selectedPayload as any)?.flexibleSchedule as
                          | Array<{ date: string; period: string }>
                          | undefined
                        if (flexSchedule && Array.isArray(flexSchedule) && flexSchedule.length > 0) {
                          const cleanReason = rawReason.replace(/^\[Flexible Schedule: [^\]]+\](?:\s*—\s*)?/s, '')
                          return (
                            <div className="mt-1 space-y-2">
                              {cleanReason ? <p className="text-slate-800">{cleanReason}</p> : null}
                              <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs">
                                <div className="flex items-center gap-1.5 font-semibold text-teal-800 mb-1.5">
                                  <CalendarDays className="h-4 w-4" />
                                  Flexible Schedule Breakdown:
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {flexSchedule.map((dayItem, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center rounded-md bg-white px-2 py-1 font-medium text-teal-700 shadow-sm border border-teal-200"
                                    >
                                      {formatPretty(dayItem.date)} ({dayItem.period === 'FULL' ? 'Full Day' : dayItem.period === 'AM' ? 'Morning' : 'Afternoon'})
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )
                        }
                        const match = rawReason.match(/^\[Flexible Schedule: ([^\]]+)\](?:\s*—\s*(.*))?$/s)
                        if (match) {
                          const scheduleText = match[1]
                          const userText = match[2] || 'Flexible schedule leave application'
                          const daysList = scheduleText.split(',').map((s) => s.trim()).filter(Boolean)
                          return (
                            <div className="mt-1 space-y-2">
                              <p className="text-slate-800">{userText}</p>
                              <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs">
                                <div className="flex items-center gap-1.5 font-semibold text-teal-800 mb-1.5">
                                  <CalendarDays className="h-4 w-4" />
                                  Flexible Schedule Breakdown:
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {daysList.map((dayItem, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center rounded-md bg-white px-2 py-1 font-medium text-teal-700 shadow-sm border border-teal-200"
                                    >
                                      {dayItem}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )
                        }
                        return rawReason
                      })()}
                    </dd>
                  </div>
                </dl>

                {(() => {
                  if (!selectedCanRequestApproval) return null
                  const attachmentCount = selected.attachments?.length ?? 0
                  const leaveTypeText = [
                    payloadValue(selectedPayload, [
                      'LeaveType',
                      'Leave_Type',
                      'LeaveTypeCode',
                      'Leave_Type_Code',
                    ]),
                    payloadValue(selectedPayload, [
                      'LeaveTypeDescription',
                      'Leave_Type_Description',
                      'Description',
                    ]),
                  ]
                    .filter((value) => value && value !== DASH)
                    .join(' ')
                  if (/sick|medical|illness|hospital/i.test(leaveTypeText)) {
                    if (attachmentCount > 0) {
                      return (
                        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                          Supporting medical document attached ({attachmentCount} file{attachmentCount === 1 ? '' : 's'}). Click Request Approval below to send for approval.
                        </p>
                      )
                    }
                    return (
                      <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                        Sick leave: upload a supporting document here, then click Request Approval. Attachment is checked only when you request approval.
                      </p>
                    )
                  }
                  if (/wedding|marriage/i.test(leaveTypeText)) {
                    if (attachmentCount > 0) {
                      return (
                        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                          Marriage certificate attached ({attachmentCount} file{attachmentCount === 1 ? '' : 's'}). Click Request Approval below to send for approval.
                        </p>
                      )
                    }
                    return (
                      <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                        Marriage leave: upload the wedding / marriage certificate here, then click Request Approval. Attachment is checked only when you request approval.
                      </p>
                    )
                  }
                  return null
                })()}

                <RequestAttachments
                  requestId={selected.id}
                  attachments={selected.attachments}
                  attachmentHistory={selected.attachmentHistory}
                  canUpload={canModifyRequestAttachments({ ...selected, status: selectedEffectiveStatus }, 'leave')}
                  canDelete={canModifyRequestAttachments({ ...selected, status: selectedEffectiveStatus }, 'leave')}
                  canReplace={canModifyRequestAttachments({ ...selected, status: selectedEffectiveStatus }, 'leave')}
                  onUpdated={async (request) => {
                    queryClient.setQueryData(['hr', 'leave-detail', selected.id], request)
                    try {
                      const detail = await fetchLeaveRequestDetail(selected.requestNo)
                      queryClient.setQueryData(['hr', 'leave-detail', selected.id], detail)
                    } catch {
                      // keep portal request payload when staff detail refresh fails
                    }
                    void refreshLeave()
                  }}
                />

                {selectedIsMutable ? (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
                    {selectedCanRequestApproval ? (
                      <Button
                        type="button"
                        disabled={detailAction === 'approval'}
                        onClick={() => void requestSelectedLeaveApproval()}
                      >
                        {detailAction === 'approval' ? 'Requesting…' : 'Request Approval'}
                      </Button>
                    ) : null}
                    {selectedCanDelete ? (
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={detailAction === `delete:${selected.requestNo}`}
                        onClick={() => void deleteLeaveDraft(selected.requestNo)}
                      >
                        {detailAction === `delete:${selected.requestNo}`
                          ? 'Deleting…'
                          : 'Delete Draft'}
                      </Button>
                    ) : null}
                    {selectedCanCancel ? (
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={detailAction === 'cancel'}
                        onClick={() => void cancelSelectedLeave()}
                      >
                        {detailAction === 'cancel' ? 'Cancelling…' : 'Cancel Approval'}
                      </Button>
                    ) : null}
                  </div>
                ) : null}

                {/* History is the last section of the page, closed until View more. */}
                {detailApprovalSteps.length > 0 ? (
                  <HistorySection
                    count={detailApprovalSteps.length}
                    summary={approvalStepsSummary(detailApprovalSteps)}
                  >
                    <ApprovalTimeline steps={detailApprovalSteps} />
                  </HistorySection>
                ) : null}
              </>
            )}
          </div>
        </div>
      ) : null}
    </PageWrapper>
  )
}
