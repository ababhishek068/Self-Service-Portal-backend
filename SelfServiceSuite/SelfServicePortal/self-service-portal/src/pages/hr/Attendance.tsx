import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import {
  listAttendanceRecords,
  listTeamAttendanceRecords,
  signInAttendance,
  signOutAttendance,
} from '@/api/endpoints/attendance'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AttendanceRow } from '@/api/endpoints/attendance'
import { usePermissions } from '@/hooks/usePermissions'
import { useToast } from '@/components/feedback/ToastProvider'
import { formatAttendanceClock, formatAttendanceMac, isRecordedAttendanceTime } from '@/utils/formatters'

function attendanceStatus(row: AttendanceRow) {
  if (row.status) return row.status
  if (isRecordedAttendanceTime(row.timeOut)) return 'Signed Out'
  if (isRecordedAttendanceTime(row.timeIn)) return 'Signed In'
  return 'Not Signed In'
}

function attendanceHours(value?: string) {
  const raw = String(value ?? '').trim()
  if (!raw) return '—'
  const numeric = Number(raw)
  return Number.isFinite(numeric) ? numeric.toFixed(2) : raw
}

function lateInLabel(row: AttendanceRow) {
  if (!isRecordedAttendanceTime(row.timeIn)) return '—'
  const mins = Number(row.minLate ?? 0)
  if (row.lateArrival || mins > 0) {
    return mins > 0 ? `Late ${mins} min` : 'Late'
  }
  return 'On time'
}

function earlyOutLabel(row: AttendanceRow) {
  if (!isRecordedAttendanceTime(row.timeOut)) return '—'
  const mins = Number(row.earlyDepartureMin ?? 0)
  if (row.earlyDeparture || mins > 0) {
    return mins > 0 ? `Early ${mins} min` : 'Early'
  }
  return row.isSaturdayHalfDay ? 'On time (HO Half-Day)' : 'On time'
}

function lateOutLabel(row: AttendanceRow) {
  if (!isRecordedAttendanceTime(row.timeOut)) return '—'
  const mins = Number(row.lateDepartureMin ?? 0)
  if (row.lateDeparture || mins > 0) {
    return mins > 0 ? `Late ${mins} min` : 'Late'
  }
  return 'On time'
}

export function Attendance() {
  const { isHOD, isSupervisor, isCEO } = usePermissions()
  const canViewTeamAttendance = isHOD || isSupervisor || isCEO
  const queryClient = useQueryClient()
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [lastMacAddress, setLastMacAddress] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [teamSearch, setTeamSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'team' | 'mine'>(canViewTeamAttendance ? 'team' : 'mine')
  const [selectedMember, setSelectedMember] = useState<{ employeeNo: string; staffName: string } | null>(null)
  const toast = useToast()

  const attendanceQuery = useQuery({
    queryKey: ['attendance', 'mine'],
    queryFn: () => listAttendanceRecords(),
  })
  const memberHistoryQuery = useQuery({
    queryKey: ['attendance', 'member', selectedMember?.employeeNo ?? ''],
    queryFn: () => listAttendanceRecords(selectedMember?.employeeNo),
    enabled: Boolean(selectedMember?.employeeNo),
  })
  const teamAttendanceQuery = useQuery({
    queryKey: ['attendance', 'team'],
    queryFn: listTeamAttendanceRecords,
    enabled: canViewTeamAttendance,
    staleTime: 15_000,
    refetchInterval: 60_000,
  })

  const rows = attendanceQuery.data ?? []
  const hodTeamRows = useMemo(
    () => teamAttendanceQuery.data ?? [],
    [teamAttendanceQuery.data],
  )
  const filteredTeamRows = useMemo(() => {
    const term = teamSearch.trim().toLowerCase()
    if (!term) return hodTeamRows
    return hodTeamRows.filter((row) =>
      [row.employeeNo, row.staffName, row.jobTitle, row.department, attendanceStatus(row)].some(
        (value) => String(value ?? '').toLowerCase().includes(term),
      ),
    )
  }, [hodTeamRows, teamSearch])
  const teamSummary = useMemo(
    () => ({
      total: hodTeamRows.length,
      signedIn: hodTeamRows.filter((row) => attendanceStatus(row) === 'Signed In').length,
      signedOut: hodTeamRows.filter((row) => attendanceStatus(row) === 'Signed Out').length,
      notSignedIn: hodTeamRows.filter((row) => attendanceStatus(row) === 'Not Signed In').length,
      lateIn: hodTeamRows.filter((row) => Boolean(row.lateArrival || (row.minLate ?? 0) > 0)).length,
      earlyOut: hodTeamRows.filter((row) => Boolean(row.earlyDeparture || (row.earlyDepartureMin ?? 0) > 0)).length,
      lateOut: hodTeamRows.filter((row) => Boolean(row.lateDeparture || (row.lateDepartureMin ?? 0) > 0)).length,
    }),
    [hodTeamRows],
  )
  const now = new Date()
  const todayKey = now.toLocaleDateString('en-CA', { timeZone: 'Africa/Addis_Ababa' })
  const yesterdayKey = new Date(now.getTime() - 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
  })
  const todayRecord = rows.find((row) => row.date.slice(0, 10) === todayKey)
  const signedInToday = isRecordedAttendanceTime(todayRecord?.timeIn)
  const signedOutToday = isRecordedAttendanceTime(todayRecord?.timeOut)
  const openPreviousRecord = !todayRecord
    ? rows.find(
        (row) =>
          row.date.slice(0, 10) === yesterdayKey &&
          isRecordedAttendanceTime(row.timeIn) &&
          !isRecordedAttendanceTime(row.timeOut),
      )
    : undefined
  const canSignOut = (signedInToday && !signedOutToday) || Boolean(openPreviousRecord)

  const signIn = async () => {
    setSubmitting(true)
    try {
      const result = await signInAttendance()
      setLastMacAddress(result.macAddress || result.location || '')
      const signedAt = result.timeIn || new Date().toISOString()
      queryClient.setQueryData<AttendanceRow[]>(['attendance', 'mine'], (rows) => {
        const list = [...(rows ?? [])]
        const index = list.findIndex((row) => row.date.slice(0, 10) === todayKey)
        const nextRow: AttendanceRow = {
          id: result.id || `${todayKey}-sign-in`,
          date: todayKey,
          staffName: result.staffName || list[index]?.staffName || '',
          employeeNo: result.employeeNo || list[index]?.employeeNo,
          timeIn: signedAt,
          timeOut: index >= 0 ? list[index]?.timeOut ?? '' : '',
          hoursWorked: index >= 0 ? list[index]?.hoursWorked ?? '' : '',
          macAddress: result.macAddress || result.location || list[index]?.macAddress || '',
          location: result.location || result.macAddress || list[index]?.location || '',
          comments: result.comments || list[index]?.comments || '',
          status: 'Signed In',
        }
        if (index >= 0) list[index] = { ...list[index], ...nextRow }
        else list.unshift(nextRow)
        return list
      })
      await queryClient.invalidateQueries({ queryKey: ['attendance'] })
      toast.success(result.comments || 'Attendance recorded successfully.', 'Signed in')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Attendance sign-in failed.', 'Sign-in failed')
    } finally {
      setSubmitting(false)
    }
  }

  const signOut = async () => {
    setSubmitting(true)
    try {
      const result = await signOutAttendance()
      setLastMacAddress(result.macAddress || result.location || '')
      const signedAt = result.timeOut || new Date().toISOString()
      queryClient.setQueryData<AttendanceRow[]>(['attendance', 'mine'], (rows) => {
        const list = [...(rows ?? [])]
        const targetIndex = list.findIndex((row) => row.date.slice(0, 10) === todayKey)
        const index =
          targetIndex >= 0
            ? targetIndex
            : list.findIndex(
                (row) =>
                  row.date.slice(0, 10) === yesterdayKey &&
                  isRecordedAttendanceTime(row.timeIn) &&
                  !isRecordedAttendanceTime(row.timeOut),
              )
        if (index < 0) return list
        list[index] = {
          ...list[index],
          timeOut: signedAt,
          checkOutDate: result.checkOutDate || todayKey,
          earlyDeparture: result.earlyDeparture ?? list[index].earlyDeparture,
          earlyDepartureMin: result.earlyDepartureMin ?? list[index].earlyDepartureMin,
          lateDeparture: result.lateDeparture ?? list[index].lateDeparture,
          lateDepartureMin: result.lateDepartureMin ?? list[index].lateDepartureMin,
          comments: result.comments || list[index].comments,
          status: 'Signed Out',
        }
        return list
      })
      await queryClient.invalidateQueries({ queryKey: ['attendance'] })
      toast.success(result.comments || 'Attendance sign-out recorded.', 'Signed out')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Attendance sign-out failed.', 'Sign-out failed')
    } finally {
      setSubmitting(false)
      setConfirmSignOut(false)
    }
  }

  const columns: DataTableColumn<AttendanceRow>[] = [
    {
      id: 'date',
      header: 'Date',
      cell: (row) => (row.isSaturdayHalfDay ? `${row.date} (Sat HO Half-Day)` : row.date),
    },
    { id: 'staff', header: 'Staff Name', cell: (row) => row.staffName },
    { id: 'status', header: 'Status', cell: (row) => <StatusBadge status={attendanceStatus(row)} /> },
    { id: 'in', header: 'Time In', cell: (row) => formatAttendanceClock(row.timeIn) },
    { id: 'out', header: 'Time Out', cell: (row) => formatAttendanceClock(row.timeOut) },
    { id: 'hours', header: 'Hours Worked', cell: (row) => attendanceHours(row.hoursWorked) },
    {
      id: 'lateIn',
      header: 'Late In',
      cell: (row) => (
        <span className={row.lateArrival || (row.minLate ?? 0) > 0 ? 'font-medium text-amber-700' : 'text-slate-600'}>
          {lateInLabel(row)}
        </span>
      ),
    },
    {
      id: 'earlyOut',
      header: 'Early Out',
      cell: (row) => (
        <span className={row.earlyDeparture || (row.earlyDepartureMin ?? 0) > 0 ? 'font-medium text-amber-700' : 'text-slate-600'}>
          {earlyOutLabel(row)}
        </span>
      ),
    },
    {
      id: 'lateOut',
      header: 'Late Sign-Out',
      cell: (row) => (
        <span className={row.lateDeparture || (row.lateDepartureMin ?? 0) > 0 ? 'font-medium text-amber-700' : 'text-slate-600'}>
          {lateOutLabel(row)}
        </span>
      ),
    },
    {
      id: 'mac',
      header: 'MAC Address',
      cell: (row) => formatAttendanceMac(row.macAddress || row.location),
    },
    {
      id: 'comments',
      header: 'Comments',
      cell: (row) => String(row.comments || '').replace(/early by -(\d+) minutes/gi, 'early by $1 minutes'),
    },
  ]

  const teamColumns: DataTableColumn<AttendanceRow>[] = [
    { id: 'employeeNo', header: 'Staff No.', cell: (row) => row.employeeNo || '—' },
    {
      id: 'staff',
      header: 'Staff Member',
      cell: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.staffName}</p>
          <p className="text-xs text-slate-500">{row.jobTitle || row.department || '—'}</p>
        </div>
      ),
    },
    { id: 'status', header: 'Status', cell: (row) => <StatusBadge status={attendanceStatus(row)} /> },
    { id: 'in', header: 'Time In', cell: (row) => formatAttendanceClock(row.timeIn) },
    { id: 'out', header: 'Time Out', cell: (row) => formatAttendanceClock(row.timeOut) },
    {
      id: 'hours',
      header: 'Hours',
      cell: (row) => attendanceHours(row.hoursWorked),
    },
    {
      id: 'lateIn',
      header: 'Late In',
      cell: (row) => (
        <span className={row.lateArrival || (row.minLate ?? 0) > 0 ? 'font-medium text-amber-700' : 'text-slate-600'}>
          {lateInLabel(row)}
        </span>
      ),
    },
    {
      id: 'earlyOut',
      header: 'Early Out',
      cell: (row) => (
        <span className={row.earlyDeparture || (row.earlyDepartureMin ?? 0) > 0 ? 'font-medium text-amber-700' : 'text-slate-600'}>
          {earlyOutLabel(row)}
        </span>
      ),
    },
    {
      id: 'lateOut',
      header: 'Late Sign-Out',
      cell: (row) => (
        <span className={row.lateDeparture || (row.lateDepartureMin ?? 0) > 0 ? 'font-medium text-amber-700' : 'text-slate-600'}>
          {lateOutLabel(row)}
        </span>
      ),
    },
    {
      id: 'mac',
      header: 'MAC Address',
      cell: (row) => formatAttendanceMac(row.macAddress || row.location),
    },
    { id: 'comments', header: 'Comments', cell: (row) => row.comments || '—' },
    {
      id: 'history',
      header: 'History',
      cell: (row) =>
        row.employeeNo ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setSelectedMember({
                employeeNo: String(row.employeeNo),
                staffName: row.staffName || String(row.employeeNo),
              })
            }
          >
            View History
          </Button>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <PageWrapper
      title="Attendance"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="success"
            className="rounded-full px-5"
            onClick={() => void signIn()}
            disabled={submitting || signedInToday}
          >
            {submitting && !signedOutToday && !confirmSignOut
              ? 'Signing in…'
              : signedInToday
                ? `Signed in ${formatAttendanceClock(todayRecord?.timeIn)}`
                : 'Sign-in Today'}
          </Button>
          <Button
            type="button"
            variant="action"
            className="rounded-full px-5"
            disabled={submitting || !canSignOut}
            onClick={() => setConfirmSignOut(true)}
          >
            {signedOutToday
              ? `Signed out ${formatAttendanceClock(todayRecord?.timeOut)}`
              : openPreviousRecord
                ? 'Sign-out Previous Shift'
                : 'Sign-out Today'}
          </Button>
        </div>
      }
    >
      {lastMacAddress ? (
        <p className="mb-3 text-sm text-slate-600">
          MAC address: <span className="font-medium">{formatAttendanceMac(lastMacAddress)}</span>
        </p>
      ) : null}

      {canViewTeamAttendance ? (
        <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'team' ? 'action' : 'outline'}
            onClick={() => setActiveTab('team')}
          >
            {isHOD ? 'Department Attendance' : 'Team Attendance'}
            {hodTeamRows.length > 0 ? ` (${hodTeamRows.length})` : ''}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'mine' ? 'action' : 'outline'}
            onClick={() => {
              setSelectedMember(null)
              setActiveTab('mine')
            }}
          >
            My Attendance ({rows.length})
          </Button>
        </div>
      ) : null}

      {!canViewTeamAttendance || activeTab === 'mine' ? (
        <DataTable
          rows={rows}
          columns={columns}
          getRowId={(row) => row.id}
          emptyTitle="No attendance records yet. Use Sign-in Today to record your attendance."
          selectedRowId={rows.find((row) => row.highlight)?.id}
        />
      ) : null}

      {canViewTeamAttendance && activeTab === 'team' ? (
        selectedMember ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--portal-navy)]">
                  Attendance History — {selectedMember.staffName} ({selectedMember.employeeNo})
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Full sign-in and sign-out history for this staff member.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedMember(null)}
              >
                Back to Team Today
              </Button>
            </div>
            <DataTable
              rows={memberHistoryQuery.data ?? []}
              columns={columns}
              getRowId={(row) => row.id}
              emptyTitle={
                memberHistoryQuery.isLoading
                  ? 'Loading attendance history...'
                  : 'No attendance records found for this staff member.'
              }
            />
          </div>
        ) : (
        <div>
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--portal-navy)]">
                {isHOD ? 'HOD — Department Attendance Today' : 'Team Attendance Today'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {isHOD
                  ? 'Every active staff member reporting to you is shown, including staff who have not signed in.'
                  : 'Every active direct report assigned to you is shown, including staff who have not signed in.'}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={teamAttendanceQuery.isFetching}
              onClick={() => void teamAttendanceQuery.refetch()}
            >
              {teamAttendanceQuery.isFetching ? 'Refreshing…' : 'Refresh attendance'}
            </Button>
          </div>

          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {[
              ['Team Staff', teamSummary.total],
              ['Currently Signed In', teamSummary.signedIn],
              ['Completed / Signed Out', teamSummary.signedOut],
              ['Not Signed In', teamSummary.notSignedIn],
              ['Late Arrivals', teamSummary.lateIn],
              ['Early Departures', teamSummary.earlyOut],
              ['Late Sign-Outs', teamSummary.lateOut],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
                <p className="mt-1 text-xl font-semibold text-[var(--portal-navy)]">{value}</p>
              </div>
            ))}
          </div>

          <div className="mb-3 max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={teamSearch}
                onChange={(event) => setTeamSearch(event.target.value)}
                placeholder="Search staff number, name, role, or status..."
                className="pl-9"
              />
            </div>
          </div>

          {teamAttendanceQuery.isError ? (
            <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {teamAttendanceQuery.error instanceof Error
                ? teamAttendanceQuery.error.message
                : 'Department attendance could not be loaded.'}
            </p>
          ) : null}
          <DataTable
            rows={filteredTeamRows}
            columns={teamColumns}
            getRowId={(row) => row.id}
            compact
            emptyTitle={
              teamAttendanceQuery.isLoading
                ? 'Loading team attendance...'
                : teamSearch
                  ? 'No team staff match the search.'
                  : 'No active staff were found reporting to you.'
            }
          />
        </div>
        )
      ) : null}

      {confirmSignOut ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-xl">
            <p className="text-sm font-medium text-slate-800">Confirm sign-out for today?</p>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmSignOut(false)}>
                Cancel
              </Button>
              <Button type="button" variant="action" disabled={submitting} onClick={() => void signOut()}>
                {submitting ? 'Signing out…' : 'Sign out'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </PageWrapper>
  )
}
