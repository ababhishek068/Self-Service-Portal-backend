import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  approveAndReleaseBcPv,
  downloadBcPvPdf,
  fetchBcPvDetail,
  fetchBcPvPdfBlob,
  returnBcPvToPayables,
  type PaymentControlAccess,
} from '@/api/endpoints/paymentVoucher'
import { useToast } from '@/components/feedback/ToastProvider'

function fmtMoney(value: number): string {
  return Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function fmtStamp(done: boolean, by: string, at: string): string {
  if (!done) return 'Pending'
  const datePart = at ? at.slice(0, 10) : ''
  return `${by || 'Recorded'}${datePart ? ` · ${datePart}` : ''}`
}

export function ExecPvDetailModal({
  pvNo,
  access,
  onClose,
}: {
  pvNo: string
  access?: PaymentControlAccess
  onClose: () => void
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [comment, setComment] = useState('')
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [pdfLoading, setPdfLoading] = useState(true)
  const [pdfError, setPdfError] = useState<string | null>(null)

  const detailQuery = useQuery({
    queryKey: ['execPvDetail', pvNo],
    queryFn: () => fetchBcPvDetail(pvNo),
    enabled: Boolean(pvNo),
  })

  // Automatically load official BC PDF preview as soon as the modal opens (no separate preview button).
  useEffect(() => {
    let active = true
    let objectUrl: string | null = null
    setPdfUrl(null)
    setPdfError(null)
    setPdfLoading(true)

    fetchBcPvPdfBlob(pvNo)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setPdfUrl(objectUrl)
      })
      .catch((err) => {
        if (!active) return
        setPdfError(err instanceof Error ? err.message : 'Could not load Payment Voucher PDF from BC.')
      })
      .finally(() => {
        if (active) setPdfLoading(false)
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [pvNo])

  // Close cleanly on Escape key.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['execPendingQueue'] })
    void queryClient.invalidateQueries({ queryKey: ['execPvDetail', pvNo] })
    void queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
  }

  const approveMut = useMutation({
    mutationFn: () => approveAndReleaseBcPv(pvNo, comment.trim()),
    onSuccess: (res) => {
      refresh()
      toast.success(`${pvNo}: Final Release authorized by ${res.requiredRole}. Payables can now Post (Step 7).`)
      onClose()
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Final Release failed.'),
  })

  const returnMut = useMutation({
    mutationFn: () => returnBcPvToPayables(pvNo, comment.trim()),
    onSuccess: () => {
      refresh()
      toast.success(`${pvNo}: Returned to Payables with your comment.`)
      onClose()
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Return to Payables failed.'),
  })

  const pv = detailQuery.data
  const canCoo = access?.canActAsCoo ?? false
  const canCeo = access?.canActAsCeo ?? false
  const canActForThisPv = pv
    ? (pv.requiredRole === 'CEO' && canCeo) || (pv.requiredRole === 'COO' && canCoo)
    : false

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto bg-slate-900/55 p-3 pt-4 sm:p-6 sm:pt-8"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative flex max-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-[#1b4d78] to-[#26225b] px-5 py-3.5 text-white shrink-0">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
              Step 6 Payment Voucher Review · Final Release
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold font-mono">{pvNo}</h2>
              {pv ? (
                <>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
                    {pv.readyToPost ? 'Ready to Post' : `Final Release (${pv.requiredRole})`}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      pv.requiredRole === 'CEO'
                        ? 'bg-purple-300 text-purple-950'
                        : 'bg-teal-300 text-teal-950'
                    }`}
                  >
                    Authority: {pv.requiredRole} ({pv.requiredRole === 'CEO' ? `> ${pv.execLimitEtb.toLocaleString()}` : `≤ ${pv.execLimitEtb.toLocaleString()}`} ETB)
                  </span>
                  {pv.sentToExecReview ? (
                    <span className="rounded-full bg-sky-200 px-2.5 py-0.5 text-xs font-semibold text-sky-950">
                      Sent by {pv.sentToExecBy || 'Payables'}
                      {pv.sentToExecAt ? ` · ${pv.sentToExecAt.slice(0, 10)}` : ''}
                    </span>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadBcPvPdf(pvNo).catch((err) =>
                  toast.error(err instanceof Error ? err.message : 'PDF download failed.'),
                )
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
              title="Download official BC Payment Voucher PDF"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {detailQuery.isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-[#1b4d78]" />
              Loading live Payment Voucher details from Business Central…
            </div>
          ) : detailQuery.isError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Could not load Payment Voucher details from Business Central.'}
            </div>
          ) : pv ? (
            <>
              {pv.reviewComment ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <p className="font-semibold">Latest Review Comment</p>
                    <p className="mt-0.5">{pv.reviewComment}</p>
                  </div>
                </div>
              ) : null}

              {/* Prominent Payables Bank & Payment Details Card */}
              <div className="grid gap-3 rounded-xl border-2 border-[#1b4d78]/25 bg-sky-50/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-[#1b4d78]">
                    <Building2 className="h-3.5 w-3.5" />
                    Payables-Selected Paying Bank Account
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-950">
                    {pv.payingBankAccount || '— Not selected yet —'}
                    {pv.payingBankName ? ` · ${pv.payingBankName}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    Bank Balance: <strong>ETB {fmtMoney(pv.bankBalance)}</strong>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Reference No.</p>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900">{pv.referenceNo || '—'}</p>
                  <p className="text-xs text-slate-600">
                    Mode: <strong>{pv.payMode || '—'}</strong>
                    {pv.chequeNo ? ` · Cheque: ${pv.chequeNo}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Linked Advance &amp; Release Date</p>
                  <p className="mt-1 font-mono text-sm font-bold text-indigo-900">{pv.linkedAdvanceNo || '—'}</p>
                  <p className="text-xs text-slate-600">Release Date: {pv.paymentReleaseDate || pv.date || '—'}</p>
                </div>
              </div>

              {/* Payee, Dimensions & Totals */}
              <div className="grid gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2 rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-slate-500">Payee</span>
                      <p className="font-semibold text-sm text-slate-900">{pv.payee || '—'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">On Behalf Of</span>
                      <p className="font-semibold text-sm text-slate-900">{pv.onBehalfOf || '—'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Function / Dimension 1</span>
                      <p className="font-medium text-slate-800">
                        {pv.dimension1Code || '—'}{pv.dimension1Name ? ` · ${pv.dimension1Name}` : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Budget Center / Dimension 2</span>
                      <p className="font-medium text-slate-800">
                        {pv.dimension2Code || '—'}{pv.dimension2Name ? ` · ${pv.dimension2Name}` : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Voucher Date</span>
                      <p className="font-medium text-slate-800">{pv.date || '—'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Currency &amp; Factor</span>
                      <p className="font-medium text-slate-800">
                        {pv.currencyCode || 'ETB'}{pv.currencyFactor ? ` (Factor: ${pv.currencyFactor})` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-slate-500">Payment Narration</span>
                    <p className="mt-0.5 text-slate-800 whitespace-pre-wrap">{pv.narration || 'No narration entered.'}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Amount</span>
                    <span className="font-semibold text-slate-900">{fmtMoney(pv.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">VAT</span>
                    <span className="font-semibold text-slate-900">+{fmtMoney(pv.totalVat)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Withholding Tax (WHT)</span>
                    <span className="font-semibold text-rose-700">-{fmtMoney(pv.totalWht)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-2 text-sm">
                    <span className="font-bold text-slate-900">Net Payable</span>
                    <span className="font-bold text-[#1b4d78]">ETB {fmtMoney(pv.totalNetAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Amount (LCY) for Gate</span>
                    <span className="font-semibold">ETB {fmtMoney(pv.totalAmountLcy)}</span>
                  </div>
                </div>
              </div>

              {/* Direct Inline Official BC PDF Preview (always shown, no button required) */}
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-800">
                  <span>Official Business Central Payment Voucher PDF</span>
                  {pdfLoading ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1b4d78]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading preview…
                    </span>
                  ) : null}
                </div>
                {pdfLoading ? (
                  <div className="flex h-[260px] items-center justify-center text-xs text-slate-500 gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#1b4d78]" />
                    Generating Payment Voucher PDF preview from Business Central…
                  </div>
                ) : pdfError ? (
                  <div className="p-4 text-xs text-amber-800 bg-amber-50">{pdfError}</div>
                ) : pdfUrl ? (
                  <iframe
                    src={pdfUrl}
                    title={`Payment Voucher ${pv.pvNo} PDF`}
                    className="h-[460px] w-full bg-white"
                  />
                ) : null}
              </div>

              {/* Lines Table */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 border-b border-slate-200">
                  Payment Lines ({pv.lines.length})
                </div>
                {pv.lines.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">No payment lines found in Business Central.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50/60 text-left text-[11px] uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Account</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2">Dims</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                          <th className="px-3 py-2 text-right">VAT</th>
                          <th className="px-3 py-2 text-right">WHT</th>
                          <th className="px-3 py-2 text-right">Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {pv.lines.map((line) => (
                          <tr key={line.lineNo} className="hover:bg-slate-50">
                            <td className="px-3 py-2 text-slate-500">{line.lineNo}</td>
                            <td className="px-3 py-2">
                              <p className="font-medium text-slate-900">{line.accountName || line.accountNo}</p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {line.accountType}{line.accountNo ? ` · ${line.accountNo}` : ''}
                              </p>
                            </td>
                            <td className="px-3 py-2 text-slate-700">{line.type || '—'}</td>
                            <td className="px-3 py-2 text-slate-600 font-mono">
                              {[line.dimension1Code, line.dimension2Code].filter(Boolean).join(' / ') || '—'}
                            </td>
                            <td className="px-3 py-2 text-right">{fmtMoney(line.amount)}</td>
                            <td className="px-3 py-2 text-right">{fmtMoney(line.vatAmount)}</td>
                            <td className="px-3 py-2 text-right text-rose-700">{fmtMoney(line.whtAmount)}</td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-900">{fmtMoney(line.netAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Audit Stamps & Attachments */}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-[#1b4d78]" />
                    Executive Audit Stamps (COO &amp; CEO)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-slate-50 p-2.5 space-y-1">
                      <p className="font-semibold text-teal-900">COO (≤ {pv.execLimitEtb.toLocaleString()} ETB)</p>
                      <p>Ack: {fmtStamp(pv.cooInitialAcknowledged, pv.cooInitialAckBy, pv.cooInitialAckAt)}</p>
                      <p>Final: {fmtStamp(pv.cooFinalApproved, pv.cooFinalApprovedBy, pv.cooFinalApprovedAt)}</p>
                      <p>Release: {fmtStamp(pv.cooReleaseAuthorized, pv.cooReleaseAuthBy, pv.cooReleaseAuthAt)}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 space-y-1">
                      <p className="font-semibold text-purple-900">CEO (&gt; {pv.execLimitEtb.toLocaleString()} ETB)</p>
                      <p>Ack: {fmtStamp(pv.ceoInitialAcknowledged, pv.ceoInitialAckBy, pv.ceoInitialAckAt)}</p>
                      <p>Final: {fmtStamp(pv.ceoFinalApproved, pv.ceoFinalApprovedBy, pv.ceoFinalApprovedAt)}</p>
                      <p>Release: {fmtStamp(pv.ceoReleaseAuthorized, pv.ceoReleaseAuthBy, pv.ceoReleaseAuthAt)}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Paperclip className="h-4 w-4 text-[#1b4d78]" />
                    BC Document Attachments ({pv.attachments.length})
                  </p>
                  {pv.attachments.length === 0 ? (
                    <p className="text-slate-500">No document attachments on this Payment Voucher in BC.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {pv.attachments.map((att) => (
                        <li key={att.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                          <span className="font-medium text-slate-800 truncate">
                            {att.fileName}{att.fileExtension ? `.${att.fileExtension.replace(/^\./, '')}` : ''}
                          </span>
                          <span className="text-[11px] text-slate-500 shrink-0 ml-2">
                            {att.user || ''}{att.attachedDate ? ` · ${att.attachedDate.slice(0, 10)}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer — 2 Clean Step 6 Final Release Action Buttons */}
        {pv && !pv.posted ? (
          <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-3.5 space-y-2">
            {pv.readyToPost ? (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Final Release Authorized — Payables can now Post Payment Voucher {pv.pvNo} in Business Central (Step 7).
              </div>
            ) : canActForThisPv ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Optional note for Final Release, or mandatory reason to Return to Payables…"
                  className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1b4d78] focus:ring-1 focus:ring-[#1b4d78]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!comment.trim()) {
                      toast.error(`Enter a reason before returning ${pv.pvNo} to Payables.`)
                      return
                    }
                    returnMut.mutate()
                  }}
                  disabled={returnMut.isPending || approveMut.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {returnMut.isPending ? 'Returning…' : 'Return to Payables'}
                </button>
                <button
                  type="button"
                  onClick={() => approveMut.mutate()}
                  disabled={approveMut.isPending || returnMut.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {approveMut.isPending ? 'Releasing…' : `${pv.requiredRole} Final Release`}
                </button>
              </div>
            ) : (
              <p className="text-xs font-medium text-slate-600">
                Awaiting <strong>{pv.requiredRole} Final Release</strong> ({pv.requiredRole === 'CEO' ? `> ${pv.execLimitEtb.toLocaleString()}` : `≤ ${pv.execLimitEtb.toLocaleString()}`} ETB). You have read-only preview access.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
