import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  fetchExecPaymentGateItems,
  fetchExecPendingQueue,
  fetchPaymentControlAccess,
  fetchPaymentVouchers,
  type ExecPaymentGateItem,
  type PaymentVoucher,
} from '@/api/endpoints/paymentVoucher'

const DEFAULT_EXEC_LIMIT = 5_000_000

type WaitingRow = {
  key: string
  docNo: string
  kind: string
  party: string
  amount: number
  authority: 'COO' | 'CEO'
  stepLabel: string
  openUrl: string
  deskUrl: string
}

function buildPvRows(
  vouchers: PaymentVoucher[],
  canCoo: boolean,
  canCeo: boolean,
  canPrep: boolean,
  limit: number,
): WaitingRow[] {
  const rows: WaitingRow[] = []
  for (const v of vouchers) {
    if (v.status === 'Paid' || v.status === 'Rejected') continue
    const amount = Number(v.totalNet || v.totalGross || 0)
    const authority: 'COO' | 'CEO' = v.requiredReleaseRole || (amount > limit ? 'CEO' : 'COO')
    const hasAnyAck = Boolean(v.cooInitialAcknowledgment || v.ceoInitialAcknowledgment)
    let stepLabel = ''

    // BC 1.0.3.736: Draft PVs created by Payables stay hidden from COO/CEO until Payables
    // explicitly clicks "Send to COO / CEO" (after which they arrive in execPendingQueue).
    if (v.status === 'Pending COO Acknowledgment') {
      if ((authority === 'COO' && canCoo && !v.cooInitialAcknowledgment) || (authority === 'CEO' && canCeo && !v.ceoInitialAcknowledgment)) {
        stepLabel = `Stage 1: Initial Ack (${authority})`
      }
    } else if (v.status === 'Draft' && canPrep) {
      stepLabel = 'Step 2: Prepare & Send to COO / CEO (Payables)'
    } else if (v.status === 'Acknowledged for PV Prep' && canPrep) {
      stepLabel = 'Step 2: Prepare & Submit PV'
    } else if ((v.status === 'Submitted' || v.status === 'Under Review') && hasAnyAck) {
      if ((authority === 'COO' && canCoo && !v.cooFinalApproval) || (authority === 'CEO' && canCeo && !v.ceoFinalApproval)) {
        stepLabel = `Final Release (${authority})`
      }
    } else if (v.status === 'Approved') {
      if ((authority === 'COO' && canCoo) || (authority === 'CEO' && canCeo)) {
        stepLabel = `Stage 4: Final Release (${authority})`
      }
    } else if (v.status === 'Release Authorized' && (canPrep || canCoo || canCeo)) {
      stepLabel = 'Step 7: Post & Release Payment'
    }

    if (!stepLabel) continue
    rows.push({
      key: `pv:${v.id}`,
      docNo: v.pvNo,
      kind: 'Payment Voucher',
      party: v.payeeName,
      amount,
      authority,
      stepLabel,
      openUrl: '/finance/coo-payment-approvals',
      deskUrl: '/finance/coo-payment-approvals',
    })
  }
  return rows
}

function buildGateRows(
  items: ExecPaymentGateItem[],
  canCoo: boolean,
  canCeo: boolean,
  canPrep: boolean,
  limit: number,
): WaitingRow[] {
  const rows: WaitingRow[] = []
  for (const item of items) {
    if (item.posted || item.releaseAuthorization) continue
    const authority: 'COO' | 'CEO' = item.requiredReleaseRole || (item.amount > limit ? 'CEO' : 'COO')
    const hasInitialAck = Boolean(item.initialAck || item.cooInitialAck || item.ceoInitialAck)
    const isApproved = /approved|release|posted|paid|complete/i.test(item.status)
    let stepLabel = ''

    if (item.moduleType === 'imprest' && isApproved && !item.linkedPvNo && canPrep) {
      stepLabel = 'Step 5: Create Payment Voucher (Payables)'
    } else if (!hasInitialAck && ((authority === 'COO' && canCoo) || (authority === 'CEO' && canCeo))) {
      stepLabel = `Stage 1: Initial Ack (${authority})`
    } else if (hasInitialAck && isApproved && ((authority === 'COO' && canCoo) || (authority === 'CEO' && canCeo))) {
      stepLabel = `Stage 2: Authorize Release (${authority})`
    }

    if (!stepLabel) continue
    const openUrl =
      item.moduleType === 'imprest'
        ? `/finance/advance-request?open=${encodeURIComponent(`imprest-${item.docNo}`)}`
        : item.moduleType === 'salaryAdvance'
          ? `/hr/salary-advance?open=${encodeURIComponent(`salaryAdvance-${item.docNo}`)}`
          : `/finance/staff-claim?open=${encodeURIComponent(`staffClaim-${item.docNo}`)}`

    rows.push({
      key: item.id,
      docNo: item.docNo,
      kind: item.moduleLabel,
      party: item.employeeName || item.employeeNo,
      amount: item.amount,
      authority,
      stepLabel,
      openUrl,
      deskUrl: '/finance/coo-payment-approvals',
    })
  }
  return rows
}

/**
 * Shown at the top of My Approvals → Pending Approval for COO, CEO, and Payables so every
 * Payment Voucher, Employee Advance, Salary Advance, and Staff Claim waiting for the
 * Universal 2-Stage Parallel COO/CEO Gate (<= 5M COO / > 5M CEO) appears directly inside
 * the user's approval inbox (mirroring LocalPurchaseWaiting).
 */
export function ExecPaymentWaiting() {
  const accessQuery = useQuery({
    queryKey: ['paymentControlAccess'],
    queryFn: fetchPaymentControlAccess,
    staleTime: 60_000,
    retry: false,
  })
  const access = accessQuery.data
  const active = Boolean(access?.canActAsCoo || access?.canActAsCeo || access?.canPreparePv)

  const pvQuery = useQuery({
    queryKey: ['paymentVouchers'],
    queryFn: () => fetchPaymentVouchers(),
    enabled: active,
    refetchInterval: 60_000,
    retry: false,
  })

  const gateQuery = useQuery({
    queryKey: ['execPaymentGateItems'],
    queryFn: () => fetchExecPaymentGateItems(),
    enabled: active,
    refetchInterval: 60_000,
    retry: false,
  })

  const execInboxQuery = useQuery({
    queryKey: ['execPendingQueue'],
    queryFn: () => fetchExecPendingQueue(),
    enabled: active,
    refetchInterval: 60_000,
    retry: false,
  })

  if (!active) return null
  if (pvQuery.isLoading || gateQuery.isLoading) {
    return (
      <p className="mb-5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
        Checking Executive Payment Approvals (COO / CEO) waiting for you…
      </p>
    )
  }

  const limit = access?.execReleaseLimitEtb || execInboxQuery.data?.execLimitEtb || gateQuery.data?.execReleaseLimitEtb || DEFAULT_EXEC_LIMIT
  const canCoo = Boolean(access?.canActAsCoo)
  const canCeo = Boolean(access?.canActAsCeo)
  const canPrep = Boolean(access?.canPreparePv)

  const localPvRows = buildPvRows(pvQuery.data ?? [], canCoo, canCeo, canPrep, limit)
  const existingPvNos = new Set(localPvRows.map((r) => r.docNo.toUpperCase()))

  const bcInboxRows: WaitingRow[] = []
  if (execInboxQuery.data?.supported) {
    for (const bpv of execInboxQuery.data.paymentVouchers) {
      if (existingPvNos.has(bpv.pvNo.toUpperCase())) continue
      const needsThisActor = (bpv.requiredRole === 'CEO' && canCeo) || (bpv.requiredRole === 'COO' && canCoo)
      if (!needsThisActor && !bpv.canActorRelease) continue
      bcInboxRows.push({
        key: `bcpv:${bpv.pvNo}`,
        docNo: bpv.pvNo,
        kind: 'BC Payment Voucher',
        party: `${bpv.payee}${bpv.payingBankName ? ` · ${bpv.payingBankName}` : ''}`,
        amount: bpv.amountLcy,
        authority: bpv.requiredRole,
        stepLabel: `Step 6: Approve & Release (${bpv.requiredRole})`,
        openUrl: '/finance/coo-payment-approvals',
        deskUrl: '/finance/coo-payment-approvals',
      })
    }
    for (const pay of execInboxQuery.data.payrollReviews) {
      const needsThisActor = (pay.requiredRole === 'CEO' && canCeo) || (pay.requiredRole === 'COO' && canCoo)
      if (!needsThisActor && !pay.canActorRelease) continue
      bcInboxRows.push({
        key: `pay:${pay.payrollKind}:${pay.periodCode}:${pay.projectNo}:${pay.region}`,
        docNo: pay.periodCode,
        kind: `${pay.payrollKind} Payroll`,
        party: `${pay.regionName || pay.region || pay.projectNo || pay.description || 'Sent to Finance'} (${pay.staffCount} staff)`,
        amount: pay.netPay,
        authority: pay.requiredRole,
        stepLabel: `Payroll Release (${pay.requiredRole})`,
        openUrl: '/finance/coo-payment-approvals',
        deskUrl: '/finance/coo-payment-approvals',
      })
    }
    for (const pd of execInboxQuery.data.perDiemSettlements) {
      if (!canCoo && !pd.canActorRelease) continue
      bcInboxRows.push({
        key: `pd:${pd.surrenderNo}`,
        docNo: pd.surrenderNo,
        kind: 'Per Diem Settlement',
        party: pd.payee || 'Settlement',
        amount: pd.actualSpent || pd.amount,
        authority: 'COO',
        stepLabel: 'Pending COO Review (Per Diem)',
        openUrl: '/finance/advance-settlement',
        deskUrl: '/finance/coo-payment-approvals',
      })
    }
  }

  const rows = [
    ...bcInboxRows,
    ...localPvRows,
    ...buildGateRows(gateQuery.data?.items ?? [], canCoo, canCeo, canPrep, limit),
  ]

  if (rows.length === 0) return null

  return (
    <section className="mb-5 overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 bg-indigo-50 px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#26225b] text-white">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-indigo-950">
              Executive Payment Approvals (COO / CEO) — {rows.length} waiting for you
            </h2>
            <p className="text-xs text-indigo-800">
              Payment Vouchers, Employee Advances (all amounts), Salary Advances, Staff Claims, Payroll &amp; Per Diem · Release Rule: ≤ ETB {limit.toLocaleString()} COO · &gt; ETB {limit.toLocaleString()} CEO
            </p>
          </div>
        </div>
        <Link
          to="/finance/coo-payment-approvals"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#26225b] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
        >
          Open Executive Desk <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <ul className="divide-y divide-slate-100">
        {rows.slice(0, 20).map((row) => (
          <li key={row.key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">{row.docNo}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {row.kind}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    row.authority === 'CEO'
                      ? 'bg-purple-100 text-purple-900'
                      : 'bg-teal-100 text-teal-900'
                  }`}
                >
                  {row.authority} ({row.authority === 'CEO' ? '> 5M' : '≤ 5M'})
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {row.party} · <strong>ETB {row.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
              </p>
              <span className="mt-1 inline-block rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900">
                {row.stepLabel}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {row.openUrl !== row.deskUrl ? (
                <Link
                  to={row.openUrl}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  View Doc
                </Link>
              ) : null}
              <Link
                to={row.deskUrl}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--portal-navy)] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
              >
                Review &amp; Act <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {rows.length > 20 ? (
        <div className="border-t border-slate-100 bg-slate-50 px-5 py-2 text-right text-xs text-slate-600">
          Showing 20 of {rows.length} — <Link to="/finance/coo-payment-approvals" className="font-semibold text-[#1b4d78] hover:underline">view all in Executive Desk</Link>
        </div>
      ) : null}
    </section>
  )
}
