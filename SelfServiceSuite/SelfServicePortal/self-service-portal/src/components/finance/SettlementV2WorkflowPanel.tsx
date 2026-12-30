import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Loader2,
  Plane,
  Printer,
  Send,
  ShieldCheck,
} from 'lucide-react'
import {
  approveSettlementV2Step,
  confirmSettlementSummary,
  generateSettlementPerDiem,
  linkAdvanceToSettlement,
  odSendSettlementSummary,
  submitSettlementToOd,
  type AdvanceSettlementContext,
} from '@/api/endpoints/advanceSettlement'
import { useToast } from '@/components/feedback/ToastProvider'
import { SETTLEMENT_QUERY_ROOT } from '@/hooks/useAdvanceSettlementContext'
import { formatAmount } from '@/utils/formatters'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function csvEscape(value: unknown): string {
  const s = String(value ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function SettlementV2WorkflowPanel({
  ctx,
  requestId,
  canEdit,
  canReview,
}: {
  ctx: AdvanceSettlementContext
  requestId: string
  canEdit: boolean
  canReview: boolean
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [linkAdvanceNo, setLinkAdvanceNo] = useState('')
  const [fromPlace, setFromPlace] = useState('')
  const [toPlace, setToPlace] = useState('')
  const [startDateText, setStartDateText] = useState('')
  const [endDateText, setEndDateText] = useState('')
  const [dailyRate, setDailyRate] = useState('3000')
  const [showPreviewModal, setShowPreviewModal] = useState(false)

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT] })
    await queryClient.invalidateQueries({ queryKey: ['finance', 'advance-settlement', 'detail', requestId] })
    await queryClient.invalidateQueries({ queryKey: ['finance', 'advance-settlement'] })
  }

  const submitOdMut = useMutation({
    mutationFn: () => submitSettlementToOd(ctx.surrenderNo),
    onSuccess: async () => {
      await invalidate()
      toast.success(`Settlement ${ctx.surrenderNo} submitted to OD / Logistics Officer.`)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Submit to OD failed.'),
  })

  const odSendMut = useMutation({
    mutationFn: () => odSendSettlementSummary(ctx.surrenderNo),
    onSuccess: async () => {
      await invalidate()
      toast.success(`Summary sent to Initiator for confirmation (${ctx.surrenderNo}).`)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Send Summary failed.'),
  })

  const confirmMut = useMutation({
    mutationFn: () => confirmSettlementSummary(ctx.surrenderNo),
    onSuccess: async () => {
      await invalidate()
      toast.success(`Summary confirmed and forwarded to approvers (${ctx.surrenderNo}).`)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Summary confirmation failed.'),
  })

  const approveStepMut = useMutation({
    mutationFn: () => approveSettlementV2Step(ctx.surrenderNo),
    onSuccess: async () => {
      await invalidate()
      toast.success(`Settlement step approved in Business Central (${ctx.surrenderNo}).`)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Step approval failed.'),
  })

  const linkMut = useMutation({
    mutationFn: () => linkAdvanceToSettlement(ctx.surrenderNo, linkAdvanceNo),
    onSuccess: async () => {
      setLinkAdvanceNo('')
      await invalidate()
      toast.success('Advance linked to settlement.')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to link advance.'),
  })

  const perDiemMut = useMutation({
    mutationFn: () =>
      generateSettlementPerDiem({
        surrenderNo: ctx.surrenderNo,
        fromPlace,
        toPlace,
        startDateText,
        endDateText,
        dailyRate: Number(dailyRate || 3000),
      }),
    onSuccess: async () => {
      await invalidate()
      toast.success('Per Diem lines generated in Business Central.')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Per Diem generation failed.'),
  })

  const flowStage = (ctx.flowStage || '').trim()
  const lowerStage = flowStage.toLowerCase()
  const isDraftOrReturned =
    !flowStage || lowerStage === 'draft' || lowerStage.includes('returned') || ctx.returnedForCorrection
  const isPendingOd = lowerStage.includes('pending od') || lowerStage === 'od'
  const isPendingInitiatorConfirm = lowerStage.includes('initiator confirm')
  const isCheckerStage =
    lowerStage.includes('ops manager') ||
    lowerStage.includes('division director') ||
    lowerStage.includes('finance manager') ||
    lowerStage.includes('pending fd') ||
    lowerStage.includes('pending coo')

  const exportSummaryCsv = () => {
    const headers = [
      'Line No',
      'Description / Account',
      'Receipt Type',
      'VAT %',
      'Actual Spent (ETB)',
      'Before VAT (ETB)',
      'VAT Amount (ETB)',
      'Including Total (ETB)',
      'WHT Amount (ETB)',
      'Net Amount (ETB)',
      'Tax Remark',
    ]
    const rows = (ctx.lines || []).map((line, i) => [
      line.lineNo ?? i + 1,
      line.expenseDescription || line.accountName || line.accountNo || '',
      line.receiptType || 'Receipt with TIN No',
      line.vatPercent ?? 0,
      line.actualSpent ?? 0,
      line.beforeVatAmount ?? line.actualSpent ?? 0,
      line.vatAmount ?? 0,
      line.includingTotal ?? line.actualSpent ?? 0,
      line.whtAmount ?? 0,
      line.netAmount ?? line.actualSpent ?? 0,
      line.taxRemark || '',
    ])
    const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Settlement-Summary-PerDiem-${ctx.surrenderNo}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1b4d78]" />
            <h3 className="text-sm font-semibold text-slate-900">Settlement V2 Review &amp; Per Diem Workflow</h3>
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-900">
              Stage: {flowStage || ctx.status || 'Draft'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Draft → Pending OD / Logistics → Initiator Confirm → Checkers (Ops Mgr / Div Dir / Finance Mgr / FD / Per Diem COO) → Ready to Post → Finance Checker Close
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setShowPreviewModal((v) => !v)}>
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            {showPreviewModal ? 'Hide Summary Preview' : 'Preview Summary & Per Diem'}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={exportSummaryCsv}>
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-700" />
            Export Excel / CSV
          </Button>
        </div>
      </div>

      {/* Linked Advances / PVs Strip */}
      {(ctx.linkedAdvancesTotal ?? 0) > 0 || (ctx.linkedPvNos?.length ?? 0) > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-950">
          {(ctx.linkedAdvancesTotal ?? 0) > 0 ? (
            <span>
              <strong>Linked Advances Total:</strong> {formatAmount(ctx.linkedAdvancesTotal || 0)}
            </span>
          ) : null}
          {ctx.linkedPvNos && ctx.linkedPvNos.length > 0 ? (
            <span>
              <strong>Linked Advance PVs:</strong> {ctx.linkedPvNos.join(', ')}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Initiator Draft -> Submit to OD */}
      {isDraftOrReturned && canEdit ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <p className="text-slate-700">
            Add your receipts &amp; attachments below (no tax/Goods vs. Services classification needed here), then submit to OD / Logistics Officer for VAT, 3% WHT, and Per Diem validation.
          </p>
          <Button type="button" size="sm" disabled={submitOdMut.isPending} onClick={() => submitOdMut.mutate()}>
            {submitOdMut.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
            Submit to OD / Logistics
          </Button>
        </div>
      ) : null}

      {/* Initiator Confirmation Step */}
      {isPendingInitiatorConfirm ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs">
          <p className="text-amber-950 font-medium">
            OD / Logistics has prepared your Summary &amp; Per Diem breakdown. Preview it above and confirm to send for Management &amp; Finance Approvals.
          </p>
          <Button type="button" size="sm" disabled={confirmMut.isPending} onClick={() => confirmMut.mutate()}>
            {confirmMut.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}
            Confirm OD Summary
          </Button>
        </div>
      ) : null}

      {/* Approver Checkers (Ops Mgr -> Div Dir -> Finance Mgr -> FD -> COO Per Diem) */}
      {isCheckerStage && canReview ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
          <p className="text-emerald-950 font-medium">
            Awaiting action at <strong>{flowStage}</strong>. Review the Summary &amp; Per Diem preview and Receipts below.
          </p>
          <Button type="button" size="sm" disabled={approveStepMut.isPending} onClick={() => approveStepMut.mutate()}>
            {approveStepMut.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}
            Approve ({flowStage})
          </Button>
        </div>
      ) : null}

      {/* OD / Logistics Workbench: Link Multiple Advances, Generate Per Diem, Send Summary */}
      {(isPendingOd || (canReview && isDraftOrReturned)) && canReview ? (
        <div className="grid gap-4 lg:grid-cols-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div className="space-y-2">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-[#1b4d78]" />
              Link Additional Advance PV
            </Label>
            <div className="flex gap-2">
              <Input
                value={linkAdvanceNo}
                onChange={(e) => setLinkAdvanceNo(e.target.value)}
                placeholder="e.g. IMP-000042"
                list={`settleable-list-${ctx.surrenderNo}`}
              />
              <datalist id={`settleable-list-${ctx.surrenderNo}`}>
                {ctx.settleableAdvances.map((adv) => (
                  <option key={adv.advanceNo} value={adv.advanceNo}>
                    {adv.advanceNo} — {adv.purpose}
                  </option>
                ))}
              </datalist>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!linkAdvanceNo.trim() || linkMut.isPending}
                onClick={() => linkMut.mutate()}
              >
                {linkMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Link'}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Plane className="h-3.5 w-3.5 text-[#1b4d78]" />
              Generate Per Diem Lines (OD / Logistics)
            </Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <Input placeholder="From Place" value={fromPlace} onChange={(e) => setFromPlace(e.target.value)} />
              <Input placeholder="To Place" value={toPlace} onChange={(e) => setToPlace(e.target.value)} />
              <Input type="number" placeholder="Daily Rate (3000)" value={dailyRate} onChange={(e) => setDailyRate(e.target.value)} />
              <Input type="date" value={startDateText} onChange={(e) => setStartDateText(e.target.value)} />
              <Input type="date" value={endDateText} onChange={(e) => setEndDateText(e.target.value)} />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={perDiemMut.isPending || !fromPlace.trim() || !toPlace.trim() || !startDateText || !endDateText}
                onClick={() => perDiemMut.mutate()}
              >
                {perDiemMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Generate'}
              </Button>
            </div>
          </div>

          {isPendingOd ? (
            <div className="lg:col-span-2 flex justify-end pt-2 border-t border-slate-200">
              <Button type="button" size="sm" disabled={odSendMut.isPending} onClick={() => odSendMut.mutate()}>
                {odSendMut.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                Send Validated Summary &amp; Per Diem to Initiator
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* On-Screen / Printable Preview-First Summary & Per Diem Table */}
      {showPreviewModal ? (
        <div className="rounded-lg border border-slate-300 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Summary &amp; Per Diem Preview — {ctx.surrenderNo}
              </h4>
              <p className="text-xs text-slate-500">
                Formula: Before VAT = Actual Spent / (1 + VAT%) · 3% WHT on Before VAT (&gt;20k Goods / &gt;10k Services) · Non-Receipt/Per Diem = 0 Tax
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print / Save PDF
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-2 px-2">#</th>
                  <th className="py-2 px-2">Description / Account</th>
                  <th className="py-2 px-2">Receipt Type</th>
                  <th className="py-2 px-2 text-right">Actual Spent</th>
                  <th className="py-2 px-2 text-right">Before VAT</th>
                  <th className="py-2 px-2 text-right">VAT</th>
                  <th className="py-2 px-2 text-right">Incl. Total</th>
                  <th className="py-2 px-2 text-right">3% WHT</th>
                  <th className="py-2 px-2">Tax Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(ctx.lines || []).length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-4 text-center text-slate-500">
                      No BC summary lines yet.
                    </td>
                  </tr>
                ) : (
                  (ctx.lines || []).map((line, i) => (
                    <tr key={String(line.lineNo ?? i)}>
                      <td className="py-2 px-2">{String(line.lineNo ?? i + 1)}</td>
                      <td className="py-2 px-2 font-medium text-slate-900">
                        {line.expenseDescription || line.accountName || line.accountNo || 'Line'}
                      </td>
                      <td className="py-2 px-2">{line.receiptType || 'Receipt with TIN No'}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{formatAmount(Number(line.actualSpent ?? 0))}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{formatAmount(Number(line.beforeVatAmount ?? line.actualSpent ?? 0))}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{formatAmount(Number(line.vatAmount ?? 0))}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{formatAmount(Number(line.includingTotal ?? line.actualSpent ?? 0))}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-rose-700">{formatAmount(Number(line.whtAmount ?? 0))}</td>
                      <td className="py-2 px-2 text-slate-600">{line.taxRemark || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  )
}
