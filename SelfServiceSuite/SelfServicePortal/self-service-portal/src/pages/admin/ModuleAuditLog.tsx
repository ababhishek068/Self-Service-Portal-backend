import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Search, ToggleRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  describeModuleAuditChanges,
  fetchPortalModuleAudit,
  formatModuleAuditValue,
  type ModuleAuditEntry,
} from '@/api/endpoints/portalModules'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { formatDateTime } from '@/utils/formatters'

const AUDIT_LIMIT = 500

const columns: DataTableColumn<ModuleAuditEntry>[] = [
  {
    id: 'at',
    header: 'When',
    cell: (row) => <span className="whitespace-nowrap">{formatDateTime(row.at)}</span>,
    sortValue: (row) => row.at,
  },
  {
    id: 'actor',
    header: 'Administrator',
    cell: (row) => (
      <div>
        <p className="font-medium text-slate-900">{row.actor.name}</p>
        <p className="text-xs text-slate-500">{row.actor.employeeNo}</p>
      </div>
    ),
  },
  {
    id: 'action',
    header: 'Action',
    cell: (row) =>
      row.action === 'reset' ? <Badge variant="yellow">Reset to defaults</Badge> : <Badge variant="blue">Updated</Badge>,
  },
  {
    id: 'changes',
    header: 'Changes',
    cell: (row) => (
      <ul className="space-y-0.5">
        {row.changes.map((change, index) => (
          <li key={`${change.key}-${index}`} className="text-sm">
            <span className="text-slate-800">{change.label}</span>{' '}
            <span className={cn('font-semibold', change.to ? 'text-[var(--portal-green)]' : 'text-red-600')}>
              {formatModuleAuditValue(change.from)} → {formatModuleAuditValue(change.to)}
            </span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    id: 'note',
    header: 'Reason',
    cell: (row) =>
      row.note ? <span className="text-sm text-slate-700">{row.note}</span> : <span className="text-slate-400">—</span>,
  },
]

function searchText(entry: ModuleAuditEntry) {
  return [
    entry.actor.name,
    entry.actor.employeeNo,
    entry.action === 'reset' ? 'reset defaults' : 'updated',
    ...describeModuleAuditChanges(entry),
    entry.note,
  ]
    .join(' ')
    .toLowerCase()
}

export function ModuleAuditLog() {
  const [search, setSearch] = useState('')
  const audit = useQuery({
    queryKey: ['admin', 'portal-modules', 'audit', AUDIT_LIMIT],
    queryFn: () => fetchPortalModuleAudit(AUDIT_LIMIT),
  })

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const entries = audit.data ?? []
    return needle ? entries.filter((entry) => searchText(entry).includes(needle)) : entries
  }, [audit.data, search])

  return (
    <PageWrapper
      title="Module Audit Log"
      description="Who turned ESSP modules on or off, when, and why. Newest first."
      actions={
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => void audit.refetch()} disabled={audit.isFetching}>
            <RefreshCw className={cn('h-4 w-4', audit.isFetching && 'animate-spin')} />
            Refresh
          </Button>
          <Button asChild variant="default" size="sm">
            <Link to="/admin/modules">
              <ToggleRight className="h-4 w-4" />
              Module management
            </Link>
          </Button>
        </>
      }
    >
      {audit.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {audit.error instanceof Error ? audit.error.message : 'The audit log could not be loaded.'}
        </div>
      ) : audit.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="portal-panel space-y-3 p-3 sm:p-5">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by administrator, module or reason..."
              className="pl-9"
            />
          </div>
          <DataTable
            // A new search starts again on page 1.
            key={search.trim().toLowerCase()}
            rows={rows}
            columns={columns}
            getRowId={(row) => row.id}
            emptyTitle={search.trim() ? 'No changes match this search.' : 'No module changes have been made yet.'}
          />
        </div>
      )}
    </PageWrapper>
  )
}
