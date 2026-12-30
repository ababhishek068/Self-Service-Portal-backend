import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Building2,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react'
import {
  acknowledgeExecPaymentGateItem,
  acknowledgePaymentByExec,
  approveAndReleaseBcPv,
  authorizePaymentReleaseByExec,
  authorizeReleaseExecPaymentGateItem,
  createPvFromAdvance,
  downloadPaymentVoucherAttachment,
  fetchExecPaymentGateItems,
  fetchExecPendingQueue,
  finalApprovePvByExec,
  markPaymentReleasedAndPaid,
  payrollExecApproveAndRelease,
  preparePvAndSubmitToCoo,
  rejectPaymentVoucher,
  returnBcPvToPayables,
  type ExecPaymentGateItem,
  type ExecPaymentModuleType,
  type PaymentControlAccess,
  type PaymentMode,
  type PaymentVoucher,
} from '@/api/endpoints/paymentVoucher'
import { useToast } from '@/components/feedback/ToastProvider'
import { ExecPvDetailModal } from '@/components/finance/ExecPvDetailModal'

const EXEC_RELEASE_LIMIT = 5_000_000

function csvEscape(value: unknown): string {
  const s = String(value ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\r\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function CooStageStepper({ voucher, limit }: { voucher: PaymentVoucher; limit: number }) {
  const netOrGross = Number(voucher.totalNet || voucher.totalGross || 0)
  const reqRole = voucher.requiredReleaseRole || (netOrGross > limit ? 'CEO' : 'COO')
  const s1Sig = voucher.cooInitialAcknowledgment || voucher.ceoInitialAcknowledgment
  const s1Done = Boolean(s1Sig) || ['Acknowledged for PV Prep', 'Submitted', 'Under Review', 'Approved', 'Release Authorized', 'Paid'].includes(voucher.status)
  const s2Done = ['Submitted', 'Under Review', 'Approved', 'Release Authorized', 'Paid'].includes(voucher.status)
  const s3Sig = voucher.cooFinalApproval || voucher.ceoFinalApproval || voucher.approvedBy
  const s3Done = Boolean(s3Sig) || ['Approved', 'Release Authorized', 'Paid'].includes(voucher.status)
  const s4Sig = voucher.cooReleaseAuthorization || voucher.ceoReleaseAuthorization
  const s4Done = Boolean(s4Sig) || ['Release Authorized', 'Paid'].includes(voucher.status)

  const ackNames = [
    voucher.cooInitialAcknowledgment ? `COO: ${voucher.cooInitialAcknowledgment.name}` : '',
    voucher.ceoInitialAcknowledgment ? `CEO: ${voucher.ceoInitialAcknowledgment.name}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const finalNames = [
    voucher.cooFinalApproval ? `COO: ${voucher.cooFinalApproval.name}` : '',
    voucher.ceoFinalApproval ? `CEO: ${voucher.ceoFinalApproval.name}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const steps = [
    { num: 1, title: 'Initial Ack (COO / CEO)', sub: ackNames || 'Parallel Before PV Prep', done: s1Done, active: voucher.status === 'Pending COO Acknowledgment' },
    { num: 2, title: 'PV Prep (Liya / Payables)', sub: voucher.paymentReferenceNo, done: s2Done, active: voucher.status === 'Acknowledged for PV Prep' || voucher.status === 'Draft' },
    { num: 3, title: 'Final Approval (COO / CEO)', sub: finalNames || s3Sig?.name || 'Second Review', done: s3Done, active: voucher.status === 'Submitted' || voucher.status === 'Under Review' },
    { num: 4, title: `${reqRole} Release Auth.`, sub: s4Sig ? `${s4Sig.name} (${s4Sig.paymentMode || voucher.paymentMode})` : `${reqRole} (${reqRole === 'CEO' ? '> 5M' : '≤ 5M'} ETB)`, done: s4Done, active: voucher.status === 'Approved' },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
      {steps.map((st) => (
        <div
          key={st.num}
          className={`rounded-lg border px-2.5 py-2 ${
            st.done
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : st.active
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-slate-200 bg-slate-50 text-slate-500'
          }`}
        >
          <div className="flex items-center justify-between font-semibold">
            <span>
              {st.num}. {st.title}
            </span>
            {st.done ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" /> : null}
          </div>
          <p className="mt-0.5 truncate text-[11px] opacity-85">{st.sub}</p>
        </div>
      ))}
    </div>
  )
}

export function CooPaymentDesk({
  vouchers,
  access,
  onEditVoucher,
  onPrintVoucher,
}: {
  vouchers: PaymentVoucher[]
  access?: PaymentControlAccess
  onEditVoucher: (v: PaymentVoucher) => void
  onPrintVoucher: (v: PaymentVoucher) => void
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [deskScope, setDeskScope] = useState<'vouchers' | 'execGate' | 'payroll' | 'perDiem'>('vouchers')
  const [commentById, setCommentById] = useState<Record<string, string>>({})
  const [methodById, setMethodById] = useState<Record<string, PaymentMode>>({})
  const [refById, setRefById] = useState<Record<string, string>>({})
  const [stageFilter, setStageFilter] = useState<'actionable' | 'step1' | 'step2' | 'step3' | 'step4' | 'all'>('actionable')
  const [gateFilter, setGateFilter] = useState<'all' | ExecPaymentModuleType>('all')
  const [gateStage, setGateStage] = useState<'actionable' | 'all'>('actionable')
  const [previewItem, setPreviewItem] = useState<ExecPaymentGateItem | null>(null)
  const [detailPvNo, setDetailPvNo] = useState<string | null>(null)

  const limit = access?.execReleaseLimitEtb || EXEC_RELEASE_LIMIT

  const execGateQuery = useQuery({
    queryKey: ['execPaymentGateItems'],
    queryFn: () => fetchExecPaymentGateItems(),
  })

  const execInboxQuery = useQuery({
    queryKey: ['execPendingQueue'],
    queryFn: () => fetchExecPendingQueue(),
    refetchInterval: 60_000,
    retry: false,
  })

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
    void queryClient.invalidateQueries({ queryKey: ['execPaymentGateItems'] })
    void queryClient.invalidateQueries({ queryKey: ['execPendingQueue'] })
  }

  const bcPvApproveMut = useMutation({
    mutationFn: ({ pvNo, comments }: { pvNo: string; comments: string }) =>
      approveAndReleaseBcPv(pvNo, comments),
    onSuccess: (res) => {
      refreshAll()
      toast.success(`${res.pvNo}: Approved & Release Authorized by ${res.requiredRole}. Payables can now Post (Step 7).`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Approve & Release failed.'),
  })

  const bcPvReturnMut = useMutation({
    mutationFn: ({ pvNo, comments }: { pvNo: string; comments: string }) =>
      returnBcPvToPayables(pvNo, comments),
    onSuccess: (res) => {
      refreshAll()
      toast.success(`${res.pvNo}: Returned to Payables with comment.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Return to Payables failed.'),
  })

  const payrollApproveMut = useMutation({
    mutationFn: (vars: {
      payrollKind: string
      periodCode: string
      projectNo: string
      region: string
      commentText: string
    }) => payrollExecApproveAndRelease(vars),
    onSuccess: (_res, vars) => {
      refreshAll()
      toast.success(`Payroll ${vars.periodCode} (${vars.region || vars.projectNo || vars.payrollKind}) approved & released.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Payroll approval failed.'),
  })

  const ackMut = useMutation({
    mutationFn: ({ id, comments, role }: { id: string; comments: string; role: 'COO' | 'CEO' }) =>
      acknowledgePaymentByExec(id, comments, role),
    onSuccess: (v, vars) => {
      refreshAll()
      toast.success(`Step 1 Complete: ${v.pvNo} acknowledged by ${vars.role} in parallel control.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Executive acknowledgment failed.'),
  })

  const prepMut = useMutation({
    mutationFn: ({ id, comments }: { id: string; comments: string }) => preparePvAndSubmitToCoo(id, { comments }),
    onSuccess: (v) => {
      refreshAll()
      toast.success(`Step 2 Complete: Prepared PV ${v.pvNo} (${v.paymentReferenceNo}) submitted for Final COO/CEO Approval.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Submit PV failed.'),
  })

  const finalApproveMut = useMutation({
    mutationFn: ({ id, comments, role }: { id: string; comments: string; role: 'COO' | 'CEO' }) =>
      finalApprovePvByExec(id, comments, role),
    onSuccess: (v, vars) => {
      refreshAll()
      const reqRole = v.requiredReleaseRole || ((v.totalNet || v.totalGross) > limit ? 'CEO' : 'COO')
      toast.success(`Step 3 Complete: Final ${vars.role} Approval granted for ${v.pvNo}. Ready for ${reqRole} Release Authorization.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Final Executive approval failed.'),
  })

  const releaseAuthMut = useMutation({
    mutationFn: ({
      id,
      paymentMode,
      releaseReference,
      comments,
      role,
    }: {
      id: string
      paymentMode: PaymentMode
      releaseReference?: string
      comments: string
      role: 'COO' | 'CEO'
    }) => authorizePaymentReleaseByExec(id, { paymentMode, releaseReference, comments, role }),
    onSuccess: (v, vars) => {
      refreshAll()
      toast.success(`Step 4 Complete: ${vars.role} authorized ${v.paymentMode} payment release for ${v.pvNo}.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Release authorization failed.'),
  })

  const markPaidMut = useMutation({
    mutationFn: ({ id, releaseReference, comments }: { id: string; releaseReference?: string; comments: string }) =>
      markPaymentReleasedAndPaid(id, { releaseReference, comments }),
    onSuccess: (v) => {
      refreshAll()
      toast.success(`Payment ${v.pvNo} marked Released & Paid (${v.paymentReferenceNo}).`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Payment disbursement failed.'),
  })

  const rejectMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectPaymentVoucher(id, reason),
    onSuccess: (v) => {
      refreshAll()
      toast.success(`${v.pvNo} returned / rejected.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Reject failed.'),
  })

  const gateAckMut = useMutation({
    mutationFn: (vars: { moduleType: ExecPaymentModuleType; docNo: string; role: 'COO' | 'CEO'; comments: string }) =>
      acknowledgeExecPaymentGateItem(vars),
    onSuccess: (res, vars) => {
      refreshAll()
      toast.success(
        res.soapSynced
          ? `${vars.docNo}: ${vars.role} Initial Acknowledgment recorded in Business Central.`
          : `${vars.docNo}: ${vars.role} Initial Acknowledgment saved.`,
      )
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Stage 1 Ack failed.'),
  })

  const gateReleaseMut = useMutation({
    mutationFn: (vars: { moduleType: ExecPaymentModuleType; docNo: string; role: 'COO' | 'CEO'; comments: string }) =>
      authorizeReleaseExecPaymentGateItem(vars),
    onSuccess: (res, vars) => {
      refreshAll()
      toast.success(
        res.soapSynced
          ? `${vars.docNo}: ${vars.role} Final Release Authorization recorded in Business Central.`
          : `${vars.docNo}: ${vars.role} Final Release Authorization saved.`,
      )
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Stage 2 Release Authorization failed.'),
  })

  const createPvMut = useMutation({
    mutationFn: (advanceNo: string) => createPvFromAdvance(advanceNo),
    onSuccess: (res) => {
      refreshAll()
      toast.success(`Step 5 Complete: Payment Voucher ${res.pvNo} created for Advance ${res.advanceNo}.`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Create Payment Voucher failed.'),
  })

  const execInbox = execInboxQuery.data
  const bcPendingPvs = execInbox?.supported ? execInbox.paymentVouchers : []
  const bcPendingPvNos = new Set(bcPendingPvs.map((bpv) => bpv.pvNo.trim().toUpperCase()))
  const bcPayrollReviews = execInbox?.supported ? execInbox.payrollReviews : []
  const bcPerDiemItems = execInbox?.supported ? execInbox.perDiemSettlements : []
  const effectiveLimit = execInbox?.execLimitEtb || limit

  const dedupedVouchers = vouchers.filter((v) => !bcPendingPvNos.has(v.pvNo.trim().toUpperCase()))
  const canCoo = Boolean(access?.canActAsCoo)
  const canCeo = Boolean(access?.canActAsCeo)
  const canExec = Boolean(access?.canActAsExec || canCoo || canCeo)
  const canPrep = Boolean(access?.canPreparePv)
  const canViewDesk = Boolean(canExec || canPrep || access?.isFad)

  // BC 1.0.3.736: Draft PVs prepared by Payables do NOT appear in COO/CEO's Active Queue
  // until Payables explicitly clicks "Send to COO / CEO" (after which they show in bcPendingPvs).
  const isDraftHiddenFromExec = (v: PaymentVoucher) =>
    v.status === 'Draft' && !canPrep && canExec

  const step1Count = dedupedVouchers.filter((v) => v.status === 'Pending COO Acknowledgment').length
  const step2Count = dedupedVouchers.filter(
    (v) => v.status === 'Acknowledged for PV Prep' || (v.status === 'Draft' && canPrep),
  ).length
  const step3Count = dedupedVouchers.filter((v) => v.status === 'Submitted' || v.status === 'Under Review').length
  const step4Count = dedupedVouchers.filter((v) => v.status === 'Approved' || v.status === 'Release Authorized').length

  const visibleVouchers = dedupedVouchers.filter((v) => {
    if (stageFilter === 'step1') return v.status === 'Pending COO Acknowledgment'
    if (stageFilter === 'step2') return v.status === 'Acknowledged for PV Prep' || v.status === 'Draft'
    if (stageFilter === 'step3') return v.status === 'Submitted' || v.status === 'Under Review'
    if (stageFilter === 'step4') return v.status === 'Approved' || v.status === 'Release Authorized'
    if (stageFilter === 'actionable') {
      return !['Paid', 'Rejected'].includes(v.status) && !isDraftHiddenFromExec(v)
    }
    return true
  })

  const gateItems = execGateQuery.data?.items ?? []
  const visibleGateItems = gateItems.filter((item) => {
    if (gateFilter !== 'all' && item.moduleType !== gateFilter) return false
    if (gateStage === 'actionable' && (item.posted || item.releaseAuthorization)) return false
    return true
  })

  const exportVouchersCsv = () => {
    downloadCsvFile(
      `ABH-Executive-Payment-Vouchers-${new Date().toISOString().slice(0, 10)}.csv`,
      ['PV No', 'Payment Ref', 'Payee', 'Date', 'Status', 'Payment Mode', 'Gross (ETB)', 'VAT', 'WHT', 'Net (ETB)', 'Required Release'],
      visibleVouchers.map((v) => [
        v.pvNo,
        v.paymentReferenceNo,
        v.payeeName,
        v.date,
        v.status,
        v.paymentMode,
        v.totalGross,
        v.totalVat,
        v.totalWht,
        v.totalNet,
        v.requiredReleaseRole || ((v.totalNet || v.totalGross) > limit ? 'CEO' : 'COO'),
      ]),
    )
  }

  const exportExecGateCsv = () => {
    downloadCsvFile(
      `ABH-Executive-Payment-Gate-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Module', 'Doc No', 'Employee', 'Date', 'Status', 'Amount (ETB)', 'Required Release', 'Stage 1 Ack', 'Stage 2 Release'],
      visibleGateItems.map((i) => [
        i.moduleLabel,
        i.docNo,
        i.employeeName,
        i.requestDate,
        i.status,
        i.amount,
        i.requiredReleaseRole,
        i.initialAck ? `${i.initialAck.role} (${i.initialAck.actorName})` : 'Pending',
        i.releaseAuthorization ? `${i.releaseAuthorization.role} (${i.releaseAuthorization.actorName})` : 'Pending',
      ]),
    )
  }

  if (access && !canViewDesk) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
        <ShieldCheck className="mx-auto h-8 w-8 text-slate-400" />
        <h2 className="text-base font-bold text-slate-900">Executive Payment Desk is Restricted</h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          COO and CEO payment approvals, Payroll releases, and Per Diem reviews are visible only to the COO, CEO, FAD, and Accounts Payable team.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#1b4d78]" />
              Executive Payment Desk (COO ≤ 5M / CEO &gt; 5M ETB)
              {execInbox?.supported && execInbox.actorRole !== 'USER' ? (
                <span className="rounded-full bg-[#1b4d78]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1b4d78]">
                  Role: {execInbox.actorRole}
                </span>
              ) : null}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              ESSP-only executive workspace: review full Payment Vouchers (incl. Payables-selected Paying Bank &amp; PDF), Advances, Salary Advances, Staff Claims, Payroll Sent to Finance &amp; Per Diem Settlements (≤ ETB {effectiveLimit.toLocaleString()} COO · &gt; ETB {effectiveLimit.toLocaleString()} CEO).
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setDeskScope('vouchers')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                deskScope === 'vouchers' ? 'bg-[#1b4d78] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Payment Vouchers ({bcPendingPvs.length + dedupedVouchers.filter((v) => !['Paid', 'Rejected'].includes(v.status) && !isDraftHiddenFromExec(v)).length})
            </button>
            <button
              type="button"
              onClick={() => setDeskScope('execGate')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                deskScope === 'execGate' ? 'bg-[#26225b] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Advances, Salary Advances &amp; Claims ({gateItems.filter((i) => !i.posted && !i.releaseAuthorization).length})
            </button>
            <button
              type="button"
              onClick={() => setDeskScope('payroll')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                deskScope === 'payroll' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Payroll ({bcPayrollReviews.length})
            </button>
            <button
              type="button"
              onClick={() => setDeskScope('perDiem')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                deskScope === 'perDiem' ? 'bg-amber-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Per Diem ({bcPerDiemItems.length})
            </button>
            <button
              type="button"
              onClick={deskScope === 'execGate' ? exportExecGateCsv : exportVouchersCsv}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              Export Excel / CSV
            </button>
          </div>
        </div>

        {deskScope === 'vouchers' ? (
          <div className="flex flex-wrap gap-1.5 text-xs pt-2 border-t border-slate-100">
            {[
              { id: 'actionable', label: `Active Queue (${step1Count + step2Count + step3Count + step4Count})` },
              { id: 'step1', label: `1. Initial Ack (${step1Count})` },
              { id: 'step2', label: `2. PV Prep (${step2Count})` },
              { id: 'step3', label: `3. Final Approval (${step3Count})` },
              { id: 'step4', label: `4. Release Auth (${step4Count})` },
              { id: 'all', label: `All (${bcPendingPvs.length + dedupedVouchers.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStageFilter(tab.id as typeof stageFilter)}
                className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                  stageFilter === tab.id
                    ? 'bg-[#1b4d78] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : deskScope === 'execGate' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: `All Types (${gateItems.length})` },
                { id: 'imprest', label: 'Employee Advances (All Amounts)' },
                { id: 'salaryAdvance', label: 'Salary Advances' },
                { id: 'staffClaim', label: 'Staff & Medical Claims' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGateFilter(f.id as typeof gateFilter)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                    gateFilter === f.id ? 'bg-[#1b4d78] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              {(['actionable', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setGateStage(st)}
                  className={`px-2.5 py-1 rounded-lg font-medium capitalize cursor-pointer ${
                    gateStage === st ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {st === 'actionable' ? 'Pending Exec Release' : 'All'}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {deskScope === 'vouchers' ? (
        <div className="space-y-4">
          {/* Live BC 1.0.3.735 Step 6 Payment Vouchers */}
          {bcPendingPvs.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#1b4d78]">
                  Live Business Central Payment Vouchers — Final Release ({bcPendingPvs.length})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Review full PV &amp; PDF inline, authorize Final Release, or Return to Payables
                </span>
              </div>
              {bcPendingPvs.map((bpv) => {
                const key = `bcpv:${bpv.pvNo}`
                const comment = commentById[key] ?? ''
                const canAct =
                  bpv.canActorRelease ||
                  (bpv.requiredRole === 'CEO' && canCeo) ||
                  (bpv.requiredRole === 'COO' && canCoo)
                return (
                  <div
                    key={key}
                    className="rounded-2xl border-2 border-[#1b4d78]/20 bg-white p-5 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold font-mono text-[#1b4d78]">{bpv.pvNo}</span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono font-semibold text-slate-800">
                            Ref: {bpv.referenceNo || '—'}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            Stage: Final Release
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              bpv.requiredRole === 'CEO'
                                ? 'bg-purple-100 text-purple-900'
                                : 'bg-teal-100 text-teal-900'
                            }`}
                          >
                            {bpv.requiredRole} ({bpv.requiredRole === 'CEO' ? `> ${effectiveLimit.toLocaleString()}` : `≤ ${effectiveLimit.toLocaleString()}`} ETB)
                          </span>
                          {bpv.linkedAdvanceNo ? (
                            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-mono font-semibold text-indigo-900">
                              Advance: {bpv.linkedAdvanceNo}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {bpv.payee || '—'} · {bpv.date || '—'}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-700">
                          <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 font-medium text-sky-950">
                            <Building2 className="h-3.5 w-3.5 text-[#1b4d78]" />
                            Paying Bank: {bpv.payingBankAccount || 'Not set'}
                            {bpv.payingBankName ? ` · ${bpv.payingBankName}` : ''}
                          </span>
                          <span>Mode: <strong>{bpv.payMode || '—'}</strong>{bpv.chequeNo ? ` (${bpv.chequeNo})` : ''}</span>
                          {bpv.paymentReleaseDate ? <span>Release: {bpv.paymentReleaseDate}</span> : null}
                        </p>
                        {bpv.reviewComment ? (
                          <p className="mt-1 text-[11px] font-medium text-amber-800">Note: {bpv.reviewComment}</p>
                        ) : null}
                      </div>
                      <div className="text-right tabular-nums space-y-1">
                        <p className="text-xs text-slate-500">Amount (LCY)</p>
                        <p className="text-xl font-bold text-slate-950">
                          ETB {Number(bpv.amountLcy || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </p>
                        <button
                          type="button"
                          onClick={() => setDetailPvNo(bpv.pvNo)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#1b4d78]/40 bg-sky-50 px-3 py-1 text-xs font-semibold text-[#1b4d78] hover:bg-sky-100 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Open Full PV &amp; PDF
                        </button>
                      </div>
                    </div>

                    {canAct ? (
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                        <input
                          type="text"
                          placeholder="Optional note for approval, or mandatory reason to Return to Payables…"
                          value={comment}
                          onChange={(e) => setCommentById((prev) => ({ ...prev, [key]: e.target.value }))}
                          className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!comment.trim()) {
                              toast.error(`Enter a reason before returning ${bpv.pvNo} to Payables.`)
                              return
                            }
                            bcPvReturnMut.mutate({ pvNo: bpv.pvNo, comments: comment.trim() })
                          }}
                          disabled={bcPvReturnMut.isPending || bcPvApproveMut.isPending}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Return to Payables
                        </button>
                        <button
                          type="button"
                          onClick={() => bcPvApproveMut.mutate({ pvNo: bpv.pvNo, comments: comment.trim() })}
                          disabled={bcPvApproveMut.isPending || bcPvReturnMut.isPending}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {bpv.requiredRole} Final Release
                        </button>
                      </div>
                    ) : (
                      <p className="border-t border-slate-100 pt-2 text-[11px] font-medium text-slate-500">
                        Awaiting {bpv.requiredRole} Final Release ({bpv.requiredRole === 'CEO' ? `> ${effectiveLimit.toLocaleString()}` : `≤ ${effectiveLimit.toLocaleString()}`} ETB).
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          ) : null}

          {visibleVouchers.length === 0 && bcPendingPvs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No payment requests or vouchers in this Executive control queue.
          </div>
        ) : (
          visibleVouchers.map((v) => {
            const comment = commentById[v.id] ?? ''
            const selectedMethod = methodById[v.id] ?? v.paymentMode
            const releaseRef = refById[v.id] ?? v.chequeOrRefNo ?? ''
            const effectiveAmount = Number(v.totalNet || v.totalGross || 0)
            const requiredRelease = v.requiredReleaseRole || (effectiveAmount > limit ? 'CEO' : 'COO')

            return (
              <div key={v.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-[#1b4d78]">{v.pvNo}</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono font-semibold text-slate-800">
                        Ref: {v.paymentReferenceNo || v.chequeOrRefNo || 'Auto'}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        {v.status}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          requiredRelease === 'CEO'
                            ? 'bg-purple-100 text-purple-900'
                            : 'bg-teal-100 text-teal-900'
                        }`}
                      >
                        {requiredRelease === 'CEO'
                          ? `CEO Release (> ${limit.toLocaleString()} ETB)`
                          : `COO Release (≤ ${limit.toLocaleString()} ETB)`}
                      </span>
                      {v.sourceRequestType ? (
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-900">
                          {v.sourceRequestType}{v.sourceDocumentNo ? ` · ${v.sourceDocumentNo}` : ''}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {v.payeeName} {v.payeeTin ? `(TIN: ${v.payeeTin})` : ''}
                    </p>
                    <p className="text-xs text-slate-600">{v.description || 'No description provided'}</p>
                  </div>

                  <div className="text-right tabular-nums">
                    <p className="text-xs text-slate-500">Net Payable ({v.paymentMode})</p>
                    <p className="text-xl font-bold text-slate-950">
                      ETB {(v.totalNet || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Gross: {(v.totalGross || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} · VAT: +{(v.totalVat || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} · WHT: -{(v.totalWht || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>

                <CooStageStepper voucher={v} limit={limit} />

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[#1b4d78]" />
                      Supporting Documents &amp; Prepared Lines ({v.attachments?.length ?? 0} attachments · {v.lines?.length ?? 0} lines)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onPrintVoucher(v)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="h-3 w-3" />
                        Preview / Print PV
                      </button>
                      {['Draft', 'Acknowledged for PV Prep', 'Rejected'].includes(v.status) ? (
                        <button
                          type="button"
                          onClick={() => onEditVoucher(v)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-[#1b4d78] hover:bg-slate-100 cursor-pointer"
                        >
                          Edit PV Lines / Docs
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {v.attachments && v.attachments.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {v.attachments.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => void downloadPaymentVoucherAttachment(v.id, att)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-teal-200 bg-white px-2.5 py-1 font-medium text-teal-800 hover:bg-teal-50 cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          {att.fileName}
                          {att.uploadedBy ? <span className="text-slate-500">({att.uploadedBy})</span> : null}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-500">No attachments uploaded yet. Open PV Form to attach invoices/receipts.</p>
                  )}
                </div>

                {!['Paid', 'Rejected'].includes(v.status) ? (
                  <div className="flex flex-col gap-3 border-t border-slate-200 pt-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Review / approval comment or rejection reason…"
                        value={comment}
                        onChange={(e) => setCommentById((prev) => ({ ...prev, [v.id]: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                      />
                      {v.status === 'Approved' ? (
                        <div className="flex gap-2">
                          <select
                            value={selectedMethod}
                            onChange={(e) => setMethodById((prev) => ({ ...prev, [v.id]: e.target.value as PaymentMode }))}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                          >
                            <option value="Bank Transfer">Bank Transfer</option>
                            <option value="Cheque">Cheque</option>
                            <option value="Cash">Cash</option>
                          </select>
                          <input
                            type="text"
                            placeholder={selectedMethod === 'Cheque' ? 'Cheque No. (optional)' : 'Bank Transfer Ref (optional)'}
                            value={releaseRef}
                            onChange={(e) => setRefById((prev) => ({ ...prev, [v.id]: e.target.value }))}
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {['Pending COO Acknowledgment', 'Draft', 'Acknowledged for PV Prep'].includes(v.status) &&
                      canCoo &&
                      !v.cooInitialAcknowledgment ? (
                        <button
                          type="button"
                          onClick={() => ackMut.mutate({ id: v.id, comments: comment, role: 'COO' })}
                          disabled={ackMut.isPending}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b4d78] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#153e61] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          COO Initial Acknowledge
                        </button>
                      ) : null}

                      {['Pending COO Acknowledgment', 'Draft', 'Acknowledged for PV Prep'].includes(v.status) &&
                      canCeo &&
                      !v.ceoInitialAcknowledgment ? (
                        <button
                          type="button"
                          onClick={() => ackMut.mutate({ id: v.id, comments: comment, role: 'CEO' })}
                          disabled={ackMut.isPending}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#26225b] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1b1844] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          CEO Initial Acknowledge
                        </button>
                      ) : null}

                      {(v.status === 'Acknowledged for PV Prep' || v.status === 'Draft') && canPrep ? (
                        <button
                          type="button"
                          onClick={() => prepMut.mutate({ id: v.id, comments: comment })}
                          disabled={prepMut.isPending}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Submit Prepared PV for Final Exec Approval
                        </button>
                      ) : null}

                      {v.status === 'Submitted' || v.status === 'Under Review' ? (
                        <>
                          {canCoo && !v.cooFinalApproval ? (
                            <button
                              type="button"
                              onClick={() => finalApproveMut.mutate({ id: v.id, comments: comment, role: 'COO' })}
                              disabled={finalApproveMut.isPending}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Final COO Approval
                            </button>
                          ) : null}
                          {canCeo && !v.ceoFinalApproval ? (
                            <button
                              type="button"
                              onClick={() => finalApproveMut.mutate({ id: v.id, comments: comment, role: 'CEO' })}
                              disabled={finalApproveMut.isPending}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 cursor-pointer"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Final CEO Approval
                            </button>
                          ) : null}
                        </>
                      ) : null}

                      {v.status === 'Approved' ? (
                        (requiredRelease === 'COO' && canCoo) || (requiredRelease === 'CEO' && canCeo) ? (
                          <button
                            type="button"
                            onClick={() =>
                              releaseAuthMut.mutate({
                                id: v.id,
                                paymentMode: selectedMethod,
                                releaseReference: releaseRef,
                                comments: comment,
                                role: requiredRelease,
                              })
                            }
                            disabled={releaseAuthMut.isPending}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 cursor-pointer"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            {requiredRelease} Authorize Release ({selectedMethod})
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-amber-800">
                            Awaiting {requiredRelease} Release Authorization ({requiredRelease === 'CEO' ? `> ${limit.toLocaleString()} ETB` : `≤ ${limit.toLocaleString()} ETB`})
                          </span>
                        )
                      ) : null}

                      {v.status === 'Release Authorized' && (canPrep || canExec) ? (
                        <button
                          type="button"
                          onClick={() => markPaidMut.mutate({ id: v.id, releaseReference: releaseRef, comments: comment })}
                          disabled={markPaidMut.isPending}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete Payment Release &amp; Mark Paid
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => {
                          if (!comment.trim()) {
                            toast.error('Enter a reason before returning / rejecting.')
                            return
                          }
                          rejectMut.mutate({ id: v.id, reason: comment.trim() })
                        }}
                        disabled={rejectMut.isPending}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Return / Reject
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )
          })
          )}
        </div>
      ) : deskScope === 'payroll' ? (
        execInboxQuery.isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading Payroll Sent to Finance from Business Central…
          </div>
        ) : !execInbox?.supported ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            Publish <strong>BC24_TA App 1.0.3.735</strong> to enable Payroll Sent to Finance executive approvals directly in ESSP.
          </div>
        ) : bcPayrollReviews.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No Payroll batches Sent to Finance awaiting COO/CEO release authorization.
          </div>
        ) : (
          bcPayrollReviews.map((pay) => {
            const key = `pay:${pay.payrollKind}:${pay.periodCode}:${pay.projectNo}:${pay.region}`
            const comment = commentById[key] ?? ''
            const canAct =
              pay.canActorRelease ||
              (pay.requiredRole === 'CEO' && canCeo) ||
              (pay.requiredRole === 'COO' && canCoo)
            return (
              <div key={key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-[#1b4d78]">{pay.periodCode}</span>
                      <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                        {pay.payrollKind} Payroll
                      </span>
                      {pay.projectNo ? (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono text-slate-700">
                          Project: {pay.projectNo}
                        </span>
                      ) : null}
                      {pay.regionName || pay.region ? (
                        <span className="rounded-md bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900">
                          {pay.regionName || pay.region}
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          pay.requiredRole === 'CEO'
                            ? 'bg-purple-100 text-purple-900'
                            : 'bg-teal-100 text-teal-900'
                        }`}
                      >
                        {pay.requiredRole} ({pay.requiredRole === 'CEO' ? '> 5M' : '≤ 5M'} ETB)
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800">{pay.description || 'Sent to Finance awaiting executive release'}</p>
                    <p className="text-xs text-slate-500">
                      Staff Count: <strong>{pay.staffCount}</strong> · Gross Pay: <strong>ETB {Number(pay.grossPay || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
                      {pay.initialAcknowledged ? ' · Initial Ack Recorded' : ''}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-xs text-slate-500">Net Pay</p>
                    <p className="text-xl font-bold text-slate-950">
                      ETB {Number(pay.netPay || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
                {canAct ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                    <input
                      type="text"
                      placeholder="Optional comment for BC audit log…"
                      value={comment}
                      onChange={(e) => setCommentById((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        payrollApproveMut.mutate({
                          payrollKind: pay.payrollKind,
                          periodCode: pay.periodCode,
                          projectNo: pay.projectNo,
                          region: pay.region,
                          commentText: comment.trim(),
                        })
                      }
                      disabled={payrollApproveMut.isPending}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {pay.requiredRole} Approve &amp; Authorize Release
                    </button>
                  </div>
                ) : (
                  <p className="border-t border-slate-100 pt-2 text-[11px] font-medium text-slate-500">
                    Awaiting {pay.requiredRole} approval ({pay.requiredRole === 'CEO' ? '> 5M' : '≤ 5M'} ETB).
                  </p>
                )}
              </div>
            )
          })
        )
      ) : deskScope === 'perDiem' ? (
        execInboxQuery.isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading Per Diem Settlements awaiting COO from Business Central…
          </div>
        ) : !execInbox?.supported ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            Publish <strong>BC24_TA App 1.0.3.735</strong> to view Per Diem Settlements awaiting COO directly in this inbox.
          </div>
        ) : bcPerDiemItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No Per Diem Settlements awaiting COO review.
          </div>
        ) : (
          bcPerDiemItems.map((pd) => (
            <div key={pd.surrenderNo} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-[#1b4d78]">{pd.surrenderNo}</span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                    Pending COO (Per Diem)
                  </span>
                  {pd.linkedPvNos ? (
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-mono text-indigo-900">
                      PV: {pd.linkedPvNos}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-slate-800">{pd.payee || '—'} · {pd.date || '—'}</p>
                <p className="text-xs text-slate-500">
                  Advance: ETB {Number(pd.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} · Actual Spent: <strong>ETB {Number(pd.actualSpent || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
                </p>
              </div>
              <Link
                to="/finance/advance-settlement"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b4d78] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#153e61]"
              >
                <Eye className="h-3.5 w-3.5" />
                Review Settlement
              </Link>
            </div>
          ))
        )
      ) : execGateQuery.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading Employee Advances, Salary Advances &amp; Staff Claims…
        </div>
      ) : visibleGateItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No Employee Advances, Salary Advances, or Staff Claims awaiting Executive Gate actions.
        </div>
      ) : (
        visibleGateItems.map((item) => {
          const comment = commentById[item.id] ?? ''
          const hasInitialAck = Boolean(item.initialAck || item.cooInitialAck || item.ceoInitialAck)
          const isApprovedOrBeyond = /approved|release|posted|paid|complete/i.test(item.status)
          const canDoRequiredAck =
            !hasInitialAck &&
            ((item.requiredReleaseRole === 'COO' && canCoo) || (item.requiredReleaseRole === 'CEO' && canCeo))
          const canDoRequiredRelease =
            hasInitialAck &&
            isApprovedOrBeyond &&
            !item.releaseAuthorization &&
            ((item.requiredReleaseRole === 'COO' && canCoo) || (item.requiredReleaseRole === 'CEO' && canCeo))

          return (
            <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[#1b4d78]">{item.docNo}</span>
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-900">
                      {item.moduleLabel}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      {item.status}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        item.requiredReleaseRole === 'CEO'
                          ? 'bg-purple-100 text-purple-900'
                          : 'bg-teal-100 text-teal-900'
                      }`}
                    >
                      Release: {item.requiredReleaseRole} ({item.requiredReleaseRole === 'CEO' ? `> ${limit.toLocaleString()}` : `≤ ${limit.toLocaleString()}`} ETB)
                    </span>
                    {item.linkedPvNo ? (
                      <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-mono font-semibold text-indigo-900">
                        PV: {item.linkedPvNo}
                      </span>
                    ) : null}
                    {item.fullyPaid ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                        Fully Paid
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {item.employeeName} {item.employeeNo ? `(${item.employeeNo})` : ''} · {item.requestDate || '—'}
                  </p>
                  <p className="text-xs text-slate-600">{item.purpose || 'No purpose description'}</p>
                </div>

                <div className="text-right tabular-nums space-y-1">
                  <p className="text-xl font-bold text-slate-950">
                    ETB {(item.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview Request
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                <div className={`rounded-lg border p-2.5 ${hasInitialAck ? 'border-emerald-200 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/60'}`}>
                  <span className="font-semibold text-slate-900">Stage 1: Initial Ack ({item.requiredReleaseRole})</span>
                  <p className="mt-0.5 text-slate-600">
                    {item.cooInitialAck ? `COO: ${item.cooInitialAck.actorName} (${item.cooInitialAck.date.slice(0, 10)})` : ''}
                    {item.cooInitialAck && item.ceoInitialAck ? ' · ' : ''}
                    {item.ceoInitialAck ? `CEO: ${item.ceoInitialAck.actorName} (${item.ceoInitialAck.date.slice(0, 10)})` : ''}
                    {!item.cooInitialAck && !item.ceoInitialAck && item.initialAck ? `${item.initialAck.role}: ${item.initialAck.actorName}` : ''}
                    {!hasInitialAck ? `Pending ${item.requiredReleaseRole} acknowledgment (${item.requiredReleaseRole === 'CEO' ? '> 5M' : '≤ 5M'} ETB)` : ''}
                  </p>
                </div>
                <div className={`rounded-lg border p-2.5 ${item.releaseAuthorization ? 'border-emerald-200 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="font-semibold text-slate-900">Stage 2: Release Authorization ({item.requiredReleaseRole})</span>
                  <p className="mt-0.5 text-slate-600">
                    {item.releaseAuthorization
                      ? `Authorized by ${item.releaseAuthorization.role}: ${item.releaseAuthorization.actorName} (${item.releaseAuthorization.date.slice(0, 10)})`
                      : 'Required before Payables posts payment in BC'}
                  </p>
                </div>
              </div>

              {item.moduleType === 'imprest' && isApprovedOrBeyond && !item.linkedPvNo && canPrep ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-950">
                  <span>Step 5 (Accounts Payable): Ready to create a Normal Payment Voucher from this approved Advance.</span>
                  <button
                    type="button"
                    onClick={() => createPvMut.mutate(item.docNo)}
                    disabled={createPvMut.isPending}
                    className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer disabled:opacity-50"
                  >
                    {createPvMut.isPending ? 'Creating PV…' : 'Create Payment Voucher'}
                  </button>
                </div>
              ) : null}

              {canExec && !item.releaseAuthorization ? (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    placeholder="Comment for BC audit log…"
                    value={comment}
                    onChange={(e) => setCommentById((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                  />
                  {canDoRequiredAck ? (
                    <button
                      type="button"
                      onClick={() =>
                        gateAckMut.mutate({
                          moduleType: item.moduleType,
                          docNo: item.docNo,
                          role: item.requiredReleaseRole,
                          comments: comment,
                        })
                      }
                      disabled={gateAckMut.isPending}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                        item.requiredReleaseRole === 'CEO'
                          ? 'bg-[#26225b] hover:bg-[#1b1844]'
                          : 'bg-[#1b4d78] hover:bg-[#153e61]'
                      }`}
                    >
                      {item.requiredReleaseRole} Initial Acknowledge
                    </button>
                  ) : !hasInitialAck ? (
                    <span className="text-[11px] font-medium text-slate-500">
                      Awaiting {item.requiredReleaseRole} Initial Acknowledge ({item.requiredReleaseRole === 'CEO' ? '> 5M' : '≤ 5M'} ETB)
                    </span>
                  ) : null}
                  {canDoRequiredRelease ? (
                    <button
                      type="button"
                      onClick={() =>
                        gateReleaseMut.mutate({
                          moduleType: item.moduleType,
                          docNo: item.docNo,
                          role: item.requiredReleaseRole,
                          comments: comment,
                        })
                      }
                      disabled={gateReleaseMut.isPending}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      {item.requiredReleaseRole} Authorize Final Release
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        })
      )}

      {/* On-screen / Print Preview Modal for BC 1.0.3.735 Full Step 6 Payment Voucher */}
      {detailPvNo ? (
        <ExecPvDetailModal
          pvNo={detailPvNo}
          access={access}
          onClose={() => setDetailPvNo(null)}
        />
      ) : null}

      {/* On-screen / Print Preview Modal for Advances, Salary Advances & Claims */}
      {previewItem
        ? createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 pt-10"
              onClick={(e) => {
                if (e.target === e.currentTarget) setPreviewItem(null)
              }}
            >
              <div className="max-w-xl w-full rounded-2xl bg-white p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">{previewItem.moduleLabel}</p>
                    <h3 className="text-lg font-bold text-slate-900">{previewItem.docNo}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                  <div>
                    <span className="text-slate-500">Employee</span>
                    <p className="font-semibold text-slate-900">{previewItem.employeeName} ({previewItem.employeeNo})</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Amount (ETB)</span>
                    <p className="font-bold text-[#1b4d78]">
                      ETB {(previewItem.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Date &amp; Status</span>
                    <p className="font-medium text-slate-900">{previewItem.requestDate} · {previewItem.status}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Required Final Release</span>
                    <p className="font-semibold text-slate-900">{previewItem.requiredReleaseRole}</p>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500">Purpose / Justification</span>
                    <p className="mt-0.5 text-slate-800">{previewItem.purpose || '—'}</p>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / Save PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="rounded-lg bg-[#1b4d78] px-4 py-2 text-xs font-semibold text-white hover:bg-[#153e61] cursor-pointer"
                  >
                    Close Preview
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
