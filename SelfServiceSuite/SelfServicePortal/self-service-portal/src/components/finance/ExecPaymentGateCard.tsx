import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react'
import {
  acknowledgeExecPaymentGateItem,
  authorizeReleaseExecPaymentGateItem,
  createPvFromAdvance,
  fetchExecPaymentGateItem,
  fetchPaymentControlAccess,
  type ExecPaymentModuleType,
} from '@/api/endpoints/paymentVoucher'
import { useToast } from '@/components/feedback/ToastProvider'

const EXEC_RELEASE_LIMIT = 5_000_000

export function ExecPaymentGateCard({
  moduleType,
  docNo,
  amount = 0,
  status = '',
}: {
  moduleType: ExecPaymentModuleType
  docNo?: string | null
  amount?: number
  status?: string
}) {
  const cleanDocNo = String(docNo ?? '').trim().toUpperCase()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [comments, setComments] = useState('')

  const accessQuery = useQuery({
    queryKey: ['paymentControlAccess'],
    queryFn: fetchPaymentControlAccess,
    staleTime: 60_000,
  })

  const itemQuery = useQuery({
    queryKey: ['execPaymentGateItem', moduleType, cleanDocNo],
    queryFn: () => fetchExecPaymentGateItem(moduleType, cleanDocNo),
    enabled: Boolean(cleanDocNo),
  })

  const access = accessQuery.data
  const item = itemQuery.data
  const effectiveAmount = item?.amount && item.amount > 0 ? item.amount : Number(amount || 0)
  const limit = access?.execReleaseLimitEtb || item?.execReleaseLimitEtb || EXEC_RELEASE_LIMIT
  const requiredRole: 'COO' | 'CEO' =
    item?.requiredReleaseRole || (effectiveAmount > limit ? 'CEO' : 'COO')

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['execPaymentGateItem', moduleType, cleanDocNo] })
    void queryClient.invalidateQueries({ queryKey: ['execPaymentGateItems'] })
  }

  const ackMut = useMutation({
    mutationFn: (role: 'COO' | 'CEO') =>
      acknowledgeExecPaymentGateItem({
        moduleType,
        docNo: cleanDocNo,
        role,
        comments: comments.trim(),
      }),
    onSuccess: (res, role) => {
      setComments('')
      refresh()
      toast.success(
        res.soapSynced
          ? `Stage 1 Initial ${role} Acknowledgment saved in Business Central.`
          : `Stage 1 Initial ${role} Acknowledgment recorded.`,
      )
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Executive acknowledgment failed.')
    },
  })

  const releaseMut = useMutation({
    mutationFn: (role: 'COO' | 'CEO') =>
      authorizeReleaseExecPaymentGateItem({
        moduleType,
        docNo: cleanDocNo,
        role,
        comments: comments.trim(),
      }),
    onSuccess: (res, role) => {
      setComments('')
      refresh()
      toast.success(
        res.soapSynced
          ? `Stage 2 ${role} Release Authorization recorded in Business Central.`
          : `Stage 2 ${role} Release Authorization recorded.`,
      )
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Release authorization failed.')
    },
  })

  const createPvMut = useMutation({
    mutationFn: () => createPvFromAdvance(cleanDocNo),
    onSuccess: (res) => {
      refresh()
      void queryClient.invalidateQueries({ queryKey: ['finance', 'advance-request'] })
      void queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
      toast.success(`Payment Voucher ${res.pvNo} created and linked to ${res.advanceNo}.`)
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Could not create Payment Voucher.')
    },
  })

  if (!cleanDocNo) return null

  const hasInitialAck = Boolean(item?.initialAck || item?.cooInitialAck || item?.ceoInitialAck)
  const hasReleaseAuth = Boolean(item?.releaseAuthorization)
  const effectiveStatus = item?.status || status || 'Draft'
  const isApprovedOrBeyond = /approved|release|posted|paid|complete/i.test(effectiveStatus)

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#1b4d78]" />
          <h3 className="text-sm font-semibold text-slate-900">
            Universal 2-Stage Parallel COO / CEO Gate ({cleanDocNo})
          </h3>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
          Release Rule: {effectiveAmount > limit ? `> ETB ${limit.toLocaleString()} → CEO` : `≤ ETB ${limit.toLocaleString()} → COO`}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 text-xs">
        <div
          className={`rounded-lg border p-3 ${
            hasInitialAck ? 'border-emerald-200 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/60'
          }`}
        >
          <div className="flex items-center justify-between font-semibold text-slate-900">
            <span>Stage 1: Initial Ack ({requiredRole})</span>
            {hasInitialAck ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : null}
          </div>
          <p className="mt-1 text-slate-600">
            {item?.cooInitialAck
              ? `COO: ${item.cooInitialAck.actorName} (${item.cooInitialAck.date.slice(0, 10)})`
              : item?.ceoInitialAck
                ? `CEO: ${item.ceoInitialAck.actorName} (${item.ceoInitialAck.date.slice(0, 10)})`
                : item?.initialAck
                  ? `${item.initialAck.role}: ${item.initialAck.actorName} (${item.initialAck.date.slice(0, 10)})`
                  : `Pending Initial ${requiredRole} Acknowledgment (${requiredRole === 'CEO' ? '> 5M' : '≤ 5M'} ETB) before payment posting.`}
          </p>
        </div>

        <div
          className={`rounded-lg border p-3 ${
            hasReleaseAuth ? 'border-emerald-200 bg-emerald-50/70' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center justify-between font-semibold text-slate-900">
            <span>Stage 2: Final Release Auth ({requiredRole})</span>
            {hasReleaseAuth ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Lock className="h-3.5 w-3.5 text-slate-400" />}
          </div>
          <p className="mt-1 text-slate-600">
            {item?.releaseAuthorization
              ? `Authorized by ${item.releaseAuthorization.role}: ${item.releaseAuthorization.actorName} (${item.releaseAuthorization.date.slice(0, 10)})`
              : !hasInitialAck
                ? `Requires Stage 1 Initial Ack first, then ${requiredRole} release before BC posting.`
                : !isApprovedOrBeyond
                  ? `Waiting for Approval before ${requiredRole} authorizes final release.`
                  : `Ready for ${requiredRole} Final Release Authorization before Payables posts in BC.`}
          </p>
        </div>
      </div>

      {item?.linkedPvNo || (moduleType === 'imprest' && isApprovedOrBeyond && access?.canPreparePv) ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-950">
          <div>
            {item?.linkedPvNo ? (
              <span>
                <strong>Step 5 — Linked Payment Voucher:</strong>{' '}
                <span className="font-mono font-bold text-[#1b4d78]">{item.linkedPvNo}</span>
                {item.fullyPaid ? ' · Fully Paid (Ready for Step 8 Receipt Confirmation)' : ' · Awaiting Step 6 Exec PV Approval & Step 7 Posting'}
              </span>
            ) : (
              <span>
                <strong>Step 5 — Accounts Payable:</strong> Approved advance is ready for Payment Voucher creation (Payables selects paying bank in BC).
              </span>
            )}
          </div>
          {moduleType === 'imprest' && !item?.linkedPvNo && isApprovedOrBeyond && access?.canPreparePv ? (
            <button
              type="button"
              onClick={() => createPvMut.mutate()}
              disabled={createPvMut.isPending}
              className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer disabled:opacity-50"
            >
              {createPvMut.isPending ? 'Creating PV…' : 'Create Payment Voucher'}
            </button>
          ) : null}
        </div>
      ) : null}

      {access?.canActAsExec && !hasReleaseAuth ? (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <input
            type="text"
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Optional COO / CEO comment…"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
          />
          {!hasInitialAck &&
          ((requiredRole === 'COO' && access.canActAsCoo) || (requiredRole === 'CEO' && access.canActAsCeo)) ? (
            <button
              type="button"
              onClick={() => ackMut.mutate(requiredRole)}
              disabled={ackMut.isPending}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                requiredRole === 'CEO'
                  ? 'bg-[#26225b] hover:bg-[#1b1844]'
                  : 'bg-[#1b4d78] hover:bg-[#153e61]'
              }`}
            >
              {requiredRole} Initial Acknowledge
            </button>
          ) : !hasInitialAck ? (
            <span className="text-[11px] font-medium text-slate-500">
              Awaiting {requiredRole} Initial Acknowledge ({requiredRole === 'CEO' ? '> 5M' : '≤ 5M'} ETB)
            </span>
          ) : null}
          {hasInitialAck &&
          isApprovedOrBeyond &&
          ((requiredRole === 'COO' && access.canActAsCoo) || (requiredRole === 'CEO' && access.canActAsCeo)) ? (
            <button
              type="button"
              onClick={() => releaseMut.mutate(requiredRole)}
              disabled={releaseMut.isPending}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
            >
              {requiredRole} Authorize Release
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
