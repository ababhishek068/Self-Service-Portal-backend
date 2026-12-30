import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, ClipboardList, FileSpreadsheet, RefreshCw } from 'lucide-react'
import {
  createForeignFpr,
  getForeignDetail,
  getForeignReports,
  getForeignWorkspace,
  runForeignAction,
  upsertForeignVendor,
  type ForeignFprSummary,
} from '@/api/endpoints/foreignProcurement'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/feedback/ToastProvider'
import { useConfirm } from '@/components/feedback/ConfirmProvider'
import { LprCommentDialog } from '@/components/facility/LprCommentDialog'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { PortalFormCard } from '@/components/shared/PortalFormCard'
import { PortalNewButton } from '@/components/shared/PortalNewButton'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { ForeignProcessBanner } from '@/components/facility/foreign/ForeignProcessBanner'
import { ForeignVendorsTab } from '@/components/facility/foreign/ForeignVendorsTab'
import { ForeignReportsTab } from '@/components/facility/foreign/ForeignReportsTab'
import { ForeignFprDetailView } from '@/components/facility/foreign/ForeignFprDetailView'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { formatDate } from '@/utils/formatters'
import { todayIsoDate } from '@/utils/validators'

type MainTab = 'requests' | 'vendors' | 'reports'
type QuickFilter = 'all' | 'open' | 'pending' | 'approved' | 'closed'

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)
}

function fprBadgeVariant(status: string, closed?: boolean): 'green' | 'red' | 'orange' | 'blue' | 'yellow' | 'gray' {
  const s = status.toLowerCase()
  if (closed || s.includes('closed') || s.includes('settled') || s === 'approved' || s.includes('po & fx approved') || s.includes('po approved')) {
    return 'green'
  }
  if (s.includes('reject') || s.includes('cancel')) return 'red'
  if (s.includes('return') || s.includes('claim')) return 'orange'
  if (s.includes('pending') || s.includes('waiting')) return 'blue'
  if (s.includes('rfq') || s.includes('eval') || s.includes('lc') || s.includes('customs') || s.includes('transit')) {
    return 'yellow'
  }
  return 'gray'
}

export function ForeignPurchaseRequest() {
  const toast = useToast()
  const confirm = useConfirm()
  const [listCancelTarget, setListCancelTarget] = useState<string | null>(null)
  const [listCancelReason, setListCancelReason] = useState('')
  const { employee } = useAuth()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const selectedFprNo = searchParams.get('open')?.trim() ?? ''
  const [activeTab, setActiveTab] = useState<MainTab>('requests')
  const [searchText, setSearchText] = useState('')
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showNewForm, setShowNewForm] = useState(false)

  const [newForm, setNewForm] = useState({
    description: '',
    storeRequisitionNo: '',
    linkedLocalPrNo: '',
    consolidationGroup: '',
    priority: '1',
    budgetType: '0',
    projectNo: '',
    departmentCode: employee?.departmentCode ?? '',
    costCenterCode: '',
    budgetAvailableLcy: '0',
    preferredVendorNo: '',
    currencyCode: 'USD',
    exchangeRate: '126.5',
    requiredDeliveryDate: todayIsoDate(),
    importJustification: '',
    technicalSpecSummary: '',
    lineItemNo: '',
    lineDescription: '',
    lineTechnicalSpec: '',
    lineHsCode: '',
    lineOrigin: '',
    lineUom: 'PCS',
    lineQty: '1',
    lineUnitCostFcy: '0',
    lineMedicalPharmaFlag: false,
  })

  const workspaceQuery = useQuery({
    queryKey: ['foreign-procurement', 'workspace'],
    queryFn: getForeignWorkspace,
  })

  const detailQuery = useQuery({
    queryKey: ['foreign-procurement', 'detail', selectedFprNo],
    queryFn: () => getForeignDetail(selectedFprNo),
    enabled: Boolean(selectedFprNo),
  })

  const reportsQuery = useQuery({
    queryKey: ['foreign-procurement', 'reports'],
    queryFn: getForeignReports,
    enabled: activeTab === 'reports',
  })

  const invalidateAll = async (fprNo?: string) => {
    await queryClient.invalidateQueries({ queryKey: ['foreign-procurement', 'workspace'] })
    await queryClient.invalidateQueries({ queryKey: ['foreign-procurement', 'reports'] })
    await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    if (fprNo) {
      await queryClient.invalidateQueries({ queryKey: ['foreign-procurement', 'detail', fprNo] })
    }
  }

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createForeignFpr(payload),
    onSuccess: async (res) => {
      const createdNo = res.fprNo || res.detail?.request?.no || ''
      await invalidateAll(createdNo)
      toast.success('Foreign Purchase Request created', createdNo ? `${createdNo} created.` : undefined)
      setShowNewForm(false)
      if (createdNo) {
        setSearchParams({ open: createdNo })
      }
    },
    onError: (err) => {
      toast.error('Failed to create FPR', err instanceof Error ? err.message : String(err))
    },
  })

  const actionMutation = useMutation({
    mutationFn: (vars: { fprNo: string; actionCode: string; payload?: Record<string, unknown>; comment?: string }) =>
      runForeignAction(vars.fprNo, vars.actionCode, vars.payload ?? {}, vars.comment ?? ''),
    onSuccess: async (_res, vars) => {
      if (vars.actionCode === 'DELETE_FPR') {
        closeFpr()
        await invalidateAll()
        toast.success('Draft deleted', `Foreign Purchase Request ${vars.fprNo} permanently deleted.`)
        return
      }
      await invalidateAll(vars.fprNo)
      toast.success('Workflow updated', `${vars.actionCode} completed on ${vars.fprNo}.`)
    },
    onError: (err) => {
      toast.error('Action failed', err instanceof Error ? err.message : String(err))
    },
  })

  const vendorMutation = useMutation({
    mutationFn: (vendor: Record<string, unknown>) => upsertForeignVendor(vendor),
    onSuccess: async (res) => {
      await invalidateAll()
      toast.success('Foreign Vendor saved', res.vendor ? `${res.vendor.vendorNo} — ${res.vendor.vendorName}` : undefined)
    },
    onError: (err) => {
      toast.error('Failed to save Foreign Vendor', err instanceof Error ? err.message : String(err))
    },
  })

  const workspace = workspaceQuery.data
  const requests = workspace?.requests ?? []
  const vendors = workspace?.vendors ?? []
  const alerts = workspace?.alerts ?? []

  const statuses = useMemo(() => {
    const uniq = new Set<string>()
    for (const r of requests) if (r.status) uniq.add(r.status)
    return Array.from(uniq)
  }, [requests])

  const filteredRequests = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return requests.filter((r) => {
      const s = r.status.toLowerCase()
      if (quickFilter === 'open' && (r.closed || s === 'cancelled' || s === 'rejected')) return false
      if (quickFilter === 'pending' && !s.includes('pending')) return false
      if (quickFilter === 'approved' && !(s === 'approved' || s.includes('po') || s.includes('rfq') || s.includes('lc') || s.includes('customs'))) return false
      if (quickFilter === 'closed' && !r.closed) return false
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
      if (!q) return true
      return [
        r.no,
        r.description,
        r.requesterName,
        r.linkedStoreReqNo,
        r.linkedLocalPrNo,
        r.consolidationGroup,
        r.createdRfqNo,
        r.createdPoNo,
        r.winningVendorNo,
        r.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [requests, searchText, quickFilter, statusFilter])

  const openFpr = (fprNo: string) => {
    setActiveTab('requests')
    setShowNewForm(false)
    setSearchParams({ open: fprNo })
  }

  const closeFpr = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('open')
    setSearchParams(next)
  }

  const handleCreateFpr = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newForm.description.trim() && !newForm.storeRequisitionNo.trim() && !newForm.linkedLocalPrNo.trim()) {
      toast.error(
        'Description, Store Req, or Local PR required',
        'Provide an import description or select an approved Store Requisition / Local PR.',
      )
      return
    }
    const lines =
      newForm.lineDescription.trim() || Number(newForm.lineUnitCostFcy) > 0
        ? [
            {
              itemType: 'Item',
              itemNo: newForm.lineItemNo.trim(),
              description: newForm.lineDescription.trim() || newForm.description.trim(),
              technicalSpec: newForm.lineTechnicalSpec.trim() || newForm.technicalSpecSummary.trim(),
              hsCode: newForm.lineHsCode.trim(),
              countryOfOrigin: newForm.lineOrigin.trim(),
              unitOfMeasure: newForm.lineUom.trim() || 'PCS',
              quantity: Number(newForm.lineQty) || 1,
              estimatedUnitCostFcy: Number(newForm.lineUnitCostFcy) || 0,
              medicalPharmaFlag: newForm.lineMedicalPharmaFlag,
            },
          ]
        : []

    createMutation.mutate({
      description: newForm.description.trim(),
      storeRequisitionNo: newForm.storeRequisitionNo.trim(),
      linkedStoreReqNo: newForm.storeRequisitionNo.trim(),
      localPrNo: newForm.linkedLocalPrNo.trim(),
      linkedLocalPrNo: newForm.linkedLocalPrNo.trim(),
      consolidationGroup: newForm.consolidationGroup.trim(),
      priority: Number(newForm.priority),
      budgetType: Number(newForm.budgetType),
      projectNo: newForm.projectNo.trim(),
      departmentCode: newForm.departmentCode.trim(),
      costCenterCode: newForm.costCenterCode.trim(),
      budgetAvailableLcy: Number(newForm.budgetAvailableLcy) || 0,
      preferredVendorNo: newForm.preferredVendorNo.trim(),
      currencyCode: newForm.currencyCode.trim() || 'USD',
      exchangeRate: Number(newForm.exchangeRate) || 1,
      requiredDeliveryDate: newForm.requiredDeliveryDate,
      importJustification: newForm.importJustification.trim(),
      technicalSpecSummary: newForm.technicalSpecSummary.trim(),
      lines,
    })
  }

  const columns: DataTableColumn<ForeignFprSummary>[] = [
    {
      id: 'no',
      header: 'No.',
      cell: (r) => (
        <div>
          <span className="font-semibold text-[var(--portal-navy)]">{r.no}</span>
          {r.linkedStoreReqNo || r.linkedLocalPrNo ? (
            <div className="text-[11px] text-slate-500">
              {r.linkedLocalPrNo ? `PR: ${r.linkedLocalPrNo}` : ''}
              {r.linkedLocalPrNo && r.linkedStoreReqNo ? ' · ' : ''}
              {r.linkedStoreReqNo ? `SR: ${r.linkedStoreReqNo}` : ''}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      cell: (r) => <span className="whitespace-nowrap">{formatDate(r.requestDate)}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => <Badge variant={fprBadgeVariant(r.status, r.closed)}>{r.status}</Badge>,
    },
    {
      id: 'description',
      header: 'Description',
      cell: (r) => (
        <div className="max-w-sm">
          <div className="truncate font-medium">{r.description}</div>
          {r.activeStageNote ? <div className="truncate text-[11px] text-slate-500">{r.activeStageNote}</div> : null}
        </div>
      ),
    },
    {
      id: 'refs',
      header: 'RFQ / PO',
      cell: (r) => (
        <div className="whitespace-nowrap text-xs">
          <div>{r.createdRfqNo || '—'}</div>
          <div className="text-slate-500">{r.createdPoNo || r.bcPurchaseOrderNo || '—'}</div>
        </div>
      ),
    },
    {
      id: 'amount',
      header: 'Total Value',
      cell: (r) =>
        r.estimatedTotalFcy > 0 ? (
          <div className="whitespace-nowrap tabular-nums">
            <div className="font-medium">
              {r.currencyCode} {fmt(r.estimatedTotalFcy)}
            </div>
            <div className="text-[11px] text-slate-500">ETB {fmt(r.estimatedTotalLcy)}</div>
          </div>
        ) : (
          <span className="text-slate-500">Not costed</span>
        ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (r) => {
        const canDelete =
          !r.closed &&
          !r.createdRfqNo &&
          !r.createdPoNo &&
          (r.allowedActions ?? []).some((a) => a.actionCode === 'DELETE_FPR')
        const canCancel =
          !r.closed &&
          (r.allowedActions ?? []).some((a) => a.actionCode === 'CANCEL_FPR')
        return (
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => openFpr(r.no)}
            >
              View
            </Button>
            {canCancel ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-rose-700 border-rose-200 hover:bg-rose-50"
                disabled={actionMutation.isPending}
                onClick={() => {
                  setListCancelReason('')
                  setListCancelTarget(r.no)
                }}
              >
                Cancel
              </Button>
            ) : null}
            {canDelete ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={actionMutation.isPending}
                onClick={() => {
                  void confirm({
                    title: 'Delete Draft Foreign Purchase Request',
                    message: `Permanently delete ${r.no}? This cannot be undone.`,
                    confirmLabel: 'Delete Draft',
                    cancelLabel: 'Keep',
                    tone: 'danger',
                  }).then((yes) => {
                    if (yes) {
                      void actionMutation.mutateAsync({ fprNo: r.no, actionCode: 'DELETE_FPR', payload: {}, comment: '' })
                    }
                  })
                }}
              >
                Delete
              </Button>
            ) : null}
          </div>
        )
      },
    },
  ]

  // Open FPR detail view (matches MultiStepRequestPage full-page document detail UX)
  if (activeTab === 'requests' && selectedFprNo) {
    return (
      <PageWrapper
        title={`Foreign Purchase — ${selectedFprNo}`}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => invalidateAll(selectedFprNo)}
            disabled={detailQuery.isFetching}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      >
        {detailQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : detailQuery.error || !detailQuery.data ? (
          <PortalFormCard title={selectedFprNo}>
            <div className="space-y-3">
              <p className="text-sm font-medium text-rose-600">
                Could not load {selectedFprNo}:{' '}
                {detailQuery.error instanceof Error ? detailQuery.error.message : 'Not found'}
              </p>
              <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={closeFpr}>
                Back to Foreign Purchase List
              </Button>
            </div>
          </PortalFormCard>
        ) : (
          <ForeignFprDetailView
            detail={detailQuery.data}
            vendors={vendors}
            busy={actionMutation.isPending}
            onBack={closeFpr}
            onAction={async (actionCode, payload, comment) => {
              await actionMutation.mutateAsync({ fprNo: selectedFprNo, actionCode, payload, comment })
            }}
            onRefresh={() => detailQuery.refetch()}
          />
        )}
      </PageWrapper>
    )
  }

  return (
    <PageWrapper
      title="Foreign Purchase (Import)"
      actions={
        <>
          <LprCommentDialog
            open={listCancelTarget !== null}
            title="Cancel Foreign Purchase Request"
            documentNo={listCancelTarget ?? ''}
            label="Cancellation Reason"
            required
            value={listCancelReason}
            busy={actionMutation.isPending}
            danger
            onChange={setListCancelReason}
            onCancel={() => {
              setListCancelTarget(null)
              setListCancelReason('')
            }}
            onConfirm={() => {
              if (!listCancelTarget || !listCancelReason.trim()) return
              const targetNo = listCancelTarget
              const comment = listCancelReason.trim()
              setListCancelTarget(null)
              setListCancelReason('')
              void actionMutation.mutateAsync({ fprNo: targetNo, actionCode: 'CANCEL_FPR', payload: {}, comment })
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => invalidateAll()}
            disabled={workspaceQuery.isFetching}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
          <PortalNewButton
            label={showNewForm ? 'Back to List' : 'New Foreign Purchase Request'}
            onClick={() => {
              setActiveTab('requests')
              setShowNewForm((prev) => !prev)
            }}
          />
        </>
      }
    >
      <ForeignProcessBanner alerts={alerts} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
              activeTab === 'requests'
                ? 'bg-[var(--portal-navy)] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
            )}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            FPR Workspace ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewForm(false)
              setActiveTab('vendors')
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
              activeTab === 'vendors'
                ? 'bg-[var(--portal-navy)] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
            )}
          >
            <Building2 className="h-3.5 w-3.5" />
            Foreign Vendors ({vendors.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewForm(false)
              setActiveTab('reports')
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
              activeTab === 'reports'
                ? 'bg-[var(--portal-navy)] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
            )}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Reports & Period Closing
          </button>
        </div>

        {workspace?.source ? (
          <Badge variant={workspace.source === 'bc' ? 'green' : 'blue'}>
            {workspace.source === 'bc' ? 'Live BC Sync' : 'Portal Store'}
          </Badge>
        ) : null}
      </div>

      {activeTab === 'vendors' ? (
        <ForeignVendorsTab
          vendors={vendors}
          bcVendors={workspace?.bcVendors ?? []}
          busy={vendorMutation.isPending}
          onSave={async (vendor) => {
            await vendorMutation.mutateAsync(vendor)
          }}
        />
      ) : null}

      {activeTab === 'reports' ? (
        <ForeignReportsTab
          reports={reportsQuery.data}
          onOpenFpr={openFpr}
          onRefresh={() => reportsQuery.refetch()}
        />
      ) : null}

      {activeTab === 'requests' && showNewForm ? (
        <PortalFormCard title="New Foreign Purchase Request" allowOverflow>
          <form onSubmit={handleCreateFpr} className="space-y-4">
            <p className="text-sm text-slate-600">
              Link an approved Store Requisition or Local PR, or raise a direct import request with technical specifications, HS code, budget allocation, and foreign currency.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5 md:col-span-2">
                <Label>Import Purpose / Description *</Label>
                <Input
                  value={newForm.description}
                  onChange={(e) => setNewForm((s) => ({ ...s, description: e.target.value }))}
                  placeholder="e.g., Import Automated Chemistry Analyzer & Reagents"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Link Approved Store Req (Optional)</Label>
                <Select
                  value={newForm.storeRequisitionNo}
                  options={[
                    { value: '', label: '-- Direct FPR (No Store Req) --' },
                    ...(workspace?.approvedStoreReqs ?? []).map((sr) => ({
                      value: sr.no,
                      label: `${sr.no} — ${sr.purpose || sr.store}`,
                    })),
                  ]}
                  onChange={(e) => {
                    const val = e.target.value
                    const match = (workspace?.approvedStoreReqs ?? []).find((sr) => sr.no === val)
                    setNewForm((s) => ({
                      ...s,
                      storeRequisitionNo: val,
                      description: s.description || match?.purpose || '',
                    }))
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Link Approved Local PR (Optional)</Label>
                <Select
                  value={newForm.linkedLocalPrNo}
                  options={[
                    { value: '', label: '-- No Linked Local PR --' },
                    ...(workspace?.approvedLocalPrs ?? []).map((pr) => ({
                      value: pr.no,
                      label: `${pr.no} — ${pr.description || pr.departmentCode || 'Approved PR'}`,
                    })),
                  ]}
                  onChange={(e) => {
                    const val = e.target.value
                    const match = (workspace?.approvedLocalPrs ?? []).find((pr) => pr.no === val)
                    setNewForm((s) => ({
                      ...s,
                      linkedLocalPrNo: val,
                      description: s.description || match?.description || '',
                      departmentCode: s.departmentCode || match?.departmentCode || '',
                    }))
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select
                  value={newForm.priority}
                  options={[
                    { value: '0', label: 'Low' },
                    { value: '1', label: 'Normal' },
                    { value: '2', label: 'High' },
                    { value: '3', label: 'Urgent' },
                    { value: '4', label: 'Critical' },
                  ]}
                  onChange={(e) => setNewForm((s) => ({ ...s, priority: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Consolidation Group (Optional)</Label>
                <Input
                  value={newForm.consolidationGroup}
                  onChange={(e) => setNewForm((s) => ({ ...s, consolidationGroup: e.target.value }))}
                  placeholder="e.g., Q4-MED-IMPORT"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Budget Type</Label>
                <Select
                  value={newForm.budgetType}
                  options={[
                    { value: '0', label: 'Non-Project (Departmental)' },
                    { value: '1', label: 'Project' },
                  ]}
                  onChange={(e) => setNewForm((s) => ({ ...s, budgetType: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Project Code</Label>
                <Select
                  value={newForm.projectNo}
                  options={[
                    { value: '', label: '-- Select Project (if Project Budget) --' },
                    ...(workspace?.projects ?? []).map((p) => ({
                      value: p.code,
                      label: `${p.code}${p.name || p.description ? ` — ${p.name || p.description}` : ''}`,
                    })),
                  ]}
                  onChange={(e) => setNewForm((s) => ({ ...s, projectNo: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Department / Cost Center</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={newForm.departmentCode}
                    onChange={(e) => setNewForm((s) => ({ ...s, departmentCode: e.target.value }))}
                    placeholder="Department"
                  />
                  <Input
                    value={newForm.costCenterCode}
                    onChange={(e) => setNewForm((s) => ({ ...s, costCenterCode: e.target.value }))}
                    placeholder="Cost Center"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Currency & Exchange Rate (to ETB)</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={newForm.currencyCode}
                    options={[
                      { value: 'USD', label: 'USD' },
                      { value: 'EUR', label: 'EUR' },
                      { value: 'GBP', label: 'GBP' },
                      { value: 'CNY', label: 'CNY' },
                      { value: 'AED', label: 'AED' },
                    ]}
                    onChange={(e) => setNewForm((s) => ({ ...s, currencyCode: e.target.value }))}
                  />
                  <Input
                    type="number"
                    step="0.0001"
                    value={newForm.exchangeRate}
                    onChange={(e) => setNewForm((s) => ({ ...s, exchangeRate: e.target.value }))}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Available Budget (ETB)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={newForm.budgetAvailableLcy}
                  onChange={(e) => setNewForm((s) => ({ ...s, budgetAvailableLcy: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Preferred Foreign Vendor</Label>
                <Select
                  value={newForm.preferredVendorNo}
                  options={[
                    { value: '', label: '-- Any Qualified Vendor --' },
                    ...vendors.map((v) => ({
                      value: v.vendorNo,
                      label: `${v.vendorNo} — ${v.vendorName} (${v.countryCode})`,
                    })),
                  ]}
                  onChange={(e) => setNewForm((s) => ({ ...s, preferredVendorNo: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Required Delivery Date</Label>
                <Input
                  type="date"
                  value={newForm.requiredDeliveryDate}
                  onChange={(e) => setNewForm((s) => ({ ...s, requiredDeliveryDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Import Justification (Why local market cannot supply)</Label>
                <Textarea
                  rows={2}
                  value={newForm.importJustification}
                  onChange={(e) => setNewForm((s) => ({ ...s, importJustification: e.target.value }))}
                  placeholder="OEM specialization, EFDA/ISO quality requirement, local unavailability..."
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label>Technical Specification Summary</Label>
                <Textarea
                  rows={2}
                  value={newForm.technicalSpecSummary}
                  onChange={(e) => setNewForm((s) => ({ ...s, technicalSpecSummary: e.target.value }))}
                  placeholder="Model, capacity, voltage, standards compliance, warranty requirements..."
                />
              </div>
            </div>

            <Card className="p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
                Initial Import Line Item (Optional — additional lines can be added inside FPR)
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  placeholder="Item No. (optional)"
                  value={newForm.lineItemNo}
                  onChange={(e) => setNewForm((s) => ({ ...s, lineItemNo: e.target.value }))}
                />
                <Input
                  placeholder="Item / Equipment Description"
                  value={newForm.lineDescription}
                  onChange={(e) => setNewForm((s) => ({ ...s, lineDescription: e.target.value }))}
                />
                <Input
                  placeholder="HS Code (e.g. 9027.80)"
                  value={newForm.lineHsCode}
                  onChange={(e) => setNewForm((s) => ({ ...s, lineHsCode: e.target.value }))}
                />
                <Input
                  placeholder="Country of Origin (e.g. DE)"
                  value={newForm.lineOrigin}
                  onChange={(e) => setNewForm((s) => ({ ...s, lineOrigin: e.target.value }))}
                />
                <Input
                  placeholder="UOM (e.g. PCS, SET)"
                  value={newForm.lineUom}
                  onChange={(e) => setNewForm((s) => ({ ...s, lineUom: e.target.value }))}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Quantity"
                  value={newForm.lineQty}
                  onChange={(e) => setNewForm((s) => ({ ...s, lineQty: e.target.value }))}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Est. Unit Cost (FCY)"
                  value={newForm.lineUnitCostFcy}
                  onChange={(e) => setNewForm((s) => ({ ...s, lineUnitCostFcy: e.target.value }))}
                />
                <label className="flex items-center gap-2 px-1 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={newForm.lineMedicalPharmaFlag}
                    onChange={(e) => setNewForm((s) => ({ ...s, lineMedicalPharmaFlag: e.target.checked }))}
                  />
                  EFDA / Medical Permit Item
                </label>
              </div>
            </Card>

            <div className="grid grid-cols-1 gap-2 pt-2 sm:flex sm:flex-wrap sm:justify-center">
              <Button type="button" variant="outline" className="rounded-full" onClick={() => setShowNewForm(false)}>
                Cancel
              </Button>
              <Button type="submit" className="rounded-full" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create FPR Draft'}
              </Button>
            </div>
          </form>
        </PortalFormCard>
      ) : null}

      {activeTab === 'requests' && !showNewForm ? (
        workspaceQuery.isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <>
            <div className="mb-3 space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Input
                  type="search"
                  className="max-w-md"
                  placeholder="Search by FPR no., description, vendor, PR or store req…"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <div className="w-full sm:w-64">
                  <Select
                    value={statusFilter}
                    options={[
                      { value: 'ALL', label: `All Statuses (${requests.length})` },
                      ...statuses.map((st) => ({ value: st, label: st })),
                    ]}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { value: 'all', label: 'All' },
                    { value: 'open', label: 'Active / Open' },
                    { value: 'pending', label: 'Pending Review' },
                    { value: 'approved', label: 'Approved / Sourcing / PO' },
                    { value: 'closed', label: 'Closed' },
                  ].map((chip) => (
                    <button
                      key={chip.value}
                      type="button"
                      onClick={() => setQuickFilter(chip.value as QuickFilter)}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                        quickFilter === chip.value
                          ? 'bg-[var(--portal-navy)] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                      )}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500">
                  {filteredRequests.length} of {requests.length} shown
                </p>
              </div>
            </div>

            <DataTable
              rows={filteredRequests}
              columns={columns}
              getRowId={(r) => r.no}
              onRowClick={(r) => openFpr(r.no)}
              emptyTitle="No Foreign Purchase Requests found"
              emptyAction={
                <PortalNewButton
                  label="New Foreign Purchase Request"
                  onClick={() => setShowNewForm(true)}
                />
              }
              compact
            />
          </>
        )
      ) : null}
    </PageWrapper>
  )
}
