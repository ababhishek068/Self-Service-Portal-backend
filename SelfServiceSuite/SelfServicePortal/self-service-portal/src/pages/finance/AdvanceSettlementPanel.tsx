import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  CheckCircle2,
  Download,
  Eye,
  HandCoins,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  addAdvanceSettlementExpense,
  deleteAdvanceSettlementReceipt,
  fetchAdvanceSettlementReceipts,
  returnAdvanceSettlement,
  saveAdvanceSettlementDetails,
  saveAdvanceSettlementReceipt,
  type AdvanceSettlementContext,
  type PurchaseTransactionType,
  type SettlementReceiptType,
} from '@/api/endpoints/advanceSettlement'
import { SettlementV2WorkflowPanel } from '@/components/finance/SettlementV2WorkflowPanel'
import { fetchPaymentControlAccess } from '@/api/endpoints/paymentVoucher'
import { fetchPettyCashExpenseCategories } from '@/api/endpoints/pettyCashCategories'
import { useToast } from '@/components/feedback/ToastProvider'
import { useConfirm } from '@/components/feedback/ConfirmProvider'
import {
  deleteRequestAttachment,
  downloadRequestAttachment,
  fetchRequestAttachmentBlob,
  uploadRequestAttachment,
} from '@/api/endpoints/requestEndpoint'
import { AttachmentViewer } from '@/components/shared/AttachmentViewer'
import { readFileAsBase64 } from '@/utils/readFileAsBase64'
import { attachmentVisual, formatFileSize } from '@/components/shared/attachmentUi'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  SETTLEMENT_QUERY_ROOT,
  SETTLEMENT_SCENARIOS,
  reconciledSettlementTotals,
  rememberSettlementPanel,
  sameAmount,
  settlementMissing,
  useAdvanceSettlementContext,
} from '@/hooks/useAdvanceSettlementContext'
import { SettlementExpenseEntries } from '@/components/finance/SettlementExpenseEntries'
import { SettlementOptionForm } from '@/components/finance/SettlementOptionForm'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { cn } from '@/lib/utils'
import { formatAmount, formatDate, formatDateTime } from '@/utils/formatters'
import type { PortalRequest } from '@/types/erp.types'

type Outcome = keyof typeof SETTLEMENT_SCENARIOS

/**
 * The Advance Settlement document in three sequential sections (client, 16 Nov 2026):
 * 1. Advance Summary — the advance received and its details;
 * 2. Expense Entries & Supporting Documents — the expense entries (purpose and amount) and the attachments;
 * 3. Expense Reconciliation & Settlement — Total Advance Received − Total Actual Expenses = Balance, the outcome
 *    (A Fully Settled / B Advance Surrender / C Additional Reimbursement) with its details, and the declaration.
 * Business Central calculates the figures (PortalAdvanceSettlementContext / Save / AddExpense, BC 1.0.3.636).
 */
export function AdvanceSettlementSections({
  request,
  details,
  lines,
  attachments,
}: {
  request: PortalRequest
  details: ReactNode
  lines: ReactNode
  attachments: ReactNode
}) {
  const isEditable =
    request.status === 'Draft' ||
    request.status === 'Returned' ||
    Boolean(request.payload?.ReturnedForCorrection)
  const contextQuery = useAdvanceSettlementContext(request)
  const ctx = contextQuery.data?.surrenderNo ? contextQuery.data : undefined
  const canEdit = isEditable || Boolean(ctx?.returnedForCorrection)
  const accessQuery = useQuery({
    queryKey: ['finance', 'payment-vouchers', 'access'],
    queryFn: fetchPaymentControlAccess,
    staleTime: 60_000,
  })
  const canFinanceReview = Boolean(accessQuery.data?.isFinanceReviewer || accessQuery.data?.isPayables)
  const documents = request.attachments?.length ?? 0
  const expensesEntered = Boolean(ctx && ctx.totalActualExpenses > 0)
  const contextState = contextQuery.isLoading ? (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
      <Loader2 className="h-4 w-4 animate-spin" />
      Loading the settlement from Business Central…
    </div>
  ) : (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {contextQuery.error instanceof Error
        ? contextQuery.error.message
        : 'Business Central did not return the settlement reconciliation (needs BC 1.0.3.636).'}
    </div>
  )

  // BC 1.0.3.663: one card per expense (client redesign); older BC keeps the line table and Add an expense entry.
  const entryCards = Boolean(ctx?.supportsExpenseEntries)
  // BC 1.0.3.669 (client Pending issues, 20 Nov 2026): Option 1 / Option 2 settlement replaces the expense cards.
  const options = Boolean(ctx?.supportsSettlementOptions)
  const section2Done = options ? Boolean(ctx && (ctx.receiptedAmount ?? 0) > 0) && documents > 0 : expensesEntered && documents > 0

  return (
    <div className="space-y-5">
      {ctx?.supportsSettlementClosing ? <SettlementClosingBanner ctx={ctx} /> : null}
      {ctx?.returnedForCorrection || request.status === 'Returned' ? (
        <ReturnedForCorrectionBanner ctx={ctx} request={request} />
      ) : null}
      {canFinanceReview && ctx && (['Pending Approval', 'Approved'].includes(request.status) || (ctx.flowStage && !['Draft', 'Posted'].includes(ctx.flowStage))) ? (
        <ReviewerReturnCard surrenderNo={ctx.surrenderNo} requestId={request.id} />
      ) : null}
      {ctx ? (
        <SettlementV2WorkflowPanel
          ctx={ctx}
          requestId={request.id}
          canEdit={canEdit}
          canReview={canFinanceReview}
        />
      ) : null}
      <SettlementSection number={1} title="Advance Summary" hint="The approved advance and the amount received" done={Boolean(ctx)}>
        {ctx ? <AdvanceInformation ctx={ctx} request={request} /> : contextState}
        <details className="group mt-3 text-sm">
          <summary className="cursor-pointer select-none text-xs font-medium text-[var(--portal-navy)] hover:underline">
            More settlement details
          </summary>
          <div className="mt-3 border-t border-slate-200 pt-3">{details}</div>
        </details>
      </SettlementSection>

      <SettlementSection
        number={2}
        title="Expense Entries and Supporting Documents"
        hint={
          ctx
            ? `${formatAmount(ctx.totalAdvanceReceived)} advance · ${documents} ${documents === 1 ? 'document' : 'documents'}`
            : 'What you spent, with the receipts'
        }
        done={section2Done}
      >
        {options && ctx ? (
          <SettlementOptionForm key={`${ctx.surrenderNo}:${request.status}`} request={request} ctx={ctx} editable={canEdit} />
        ) : entryCards && ctx ? (
          <SettlementExpenseEntries request={request} ctx={ctx} editable={canEdit} />
        ) : (
          <>
            <p className="text-sm text-slate-600">
              {canEdit
                ? 'Enter the actual amount spent on each advance line, add every other expense with its purpose and amount, then attach the receipts and supporting documents.'
                : 'The expenses and documents submitted with this settlement.'}
            </p>
            <div className="mt-4 space-y-5 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
              {lines}
              {canEdit && ctx ? <AddExpenseEntry surrenderNo={ctx.surrenderNo} /> : null}
              {attachments}
            </div>
          </>
        )}
        {ctx ? (
          <div className="mt-5">
            <ReceiptWithholdingSection
              request={request}
              surrenderNo={ctx.surrenderNo}
              editable={canEdit || canFinanceReview}
              canVerify={canFinanceReview}
              initialCtx={ctx}
            />
          </div>
        ) : null}
      </SettlementSection>

      <SettlementSection
        number={3}
        title="Expense Reconciliation and Settlement"
        hint="Calculated automatically from the advance summary and the expense entries"
        done={Boolean(ctx) && settlementMissing(ctx!, options ? documents : undefined).length === 0}
      >
        {ctx ? (
          <SettlementSummary
            key={`${ctx.surrenderNo}:${request.status}`}
            ctx={ctx}
            editable={canEdit}
            documents={documents}
            request={request}
          />
        ) : (
          contextState
        )}
      </SettlementSection>
    </div>
  )
}

/** A numbered section of the settlement, styled like the Advance Request form's sections. */
function SettlementSection({
  number,
  title,
  hint,
  done,
  children,
}: {
  number: number
  title: string
  hint: string
  done: boolean
  children: ReactNode
}) {
  const id = `settlement-s${number}`
  return (
    <section id={id} className={cn('adv-section scroll-mt-24', done && 'is-done')} aria-labelledby={`${id}-title`}>
      <header className="adv-section-head">
        <span className={cn('adv-step', done && 'is-done')} aria-hidden="true">
          {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : number}
        </span>
        <div className="min-w-0">
          <h3 id={`${id}-title`} className="text-[0.95rem] font-semibold leading-tight">
            {number}. {title}
          </h3>
          <p className="text-xs text-white/70">{hint}</p>
        </div>
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

/** BC 1.0.3.723: status banner for Finance Checker closing after Payables posts a settlement. */
function SettlementClosingBanner({ ctx }: { ctx: AdvanceSettlementContext }) {
  if (ctx.financeReview === 'waiting') {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="status">
        <p className="font-semibold">Posted. Waiting for Finance to close it.</p>
        <p className="mt-0.5 text-xs text-amber-900">
          Payables has posted this settlement and sent it to the Finance Checker for closing.
        </p>
      </div>
    )
  }
  if (ctx.financeReview === 'sentBack') {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="status">
        <p className="font-semibold">Finance is correcting it. You do not need to do anything.</p>
        <p className="mt-0.5 text-xs text-amber-900">
          The Finance Checker sent this settlement back to Payables for review.
        </p>
      </div>
    )
  }
  if (ctx.settlementDone) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950" role="status">
        <div>
          <p className="font-semibold">
            Settlement is done.
            {ctx.outstanding?.canRequest ? ' You can request a new advance.' : ''}
          </p>
          {ctx.financeClosedOn ? (
            <p className="mt-0.5 text-xs text-emerald-800">Closed on {formatDateTime(ctx.financeClosedOn)}</p>
          ) : null}
        </div>
        {ctx.outstanding?.canRequest ? (
          <Button asChild size="sm" variant="outline" className="border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100">
            <Link to="/finance/advance-request">Request a new advance</Link>
          </Button>
        ) : null}
      </div>
    )
  }
  return null
}

/** Section 1 (client sample): Advance Information, then Total Advance Received. */
function AdvanceInformation({ ctx, request }: { ctx: AdvanceSettlementContext; request: PortalRequest }) {
  const advanceNo = ctx.advanceNo || ctx.advance?.advanceNo || ''
  const purpose = ctx.advance?.requestPurposeText || ctx.advance?.purpose || ctx.purpose
  const payload = request.payload ?? {}
  const department =
    request.departmentName ||
    request.departmentCode ||
    String(payload.DepartmentName ?? payload.Department ?? payload.ShortcutDimension2Code ?? payload.GlobalDimension1Code ?? '')
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">Advance Information</p>
        <p className="flex items-center gap-2 text-xs text-slate-500">
          Settlement {request.requestNo}
          <StatusBadge status={request.status} />
        </p>
      </div>
      <dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">Advance Request No.</dt>
          <dd className="font-semibold">
            {advanceNo ? (
              <Link
                to={`/finance/advance-request?open=${encodeURIComponent(`imprest-${advanceNo}`)}`}
                className="text-[var(--portal-navy)] underline-offset-2 hover:underline"
              >
                {advanceNo}
              </Link>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">Advance Date</dt>
          <dd className="font-semibold">{ctx.advance?.paymentDate ? formatDate(ctx.advance.paymentDate) : '—'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">Purpose</dt>
          <dd className="break-words font-semibold">{purpose || '—'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">Department</dt>
          <dd className="font-semibold">{department || '—'}</dd>
        </div>
      </dl>
      <div className="mt-4 rounded-lg bg-sky-50 px-4 py-3 ring-1 ring-sky-100">
        <p className="text-xs text-slate-600">Total Advance Received</p>
        <p className="mt-0.5 text-3xl font-bold tabular-nums tracking-tight text-slate-950">{formatAmount(ctx.totalAdvanceReceived)}</p>
      </div>
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h4 className="text-sm font-semibold text-[var(--portal-navy)]">{children}</h4>
}

function SettlementSummary({
  ctx,
  editable,
  documents,
  request,
}: {
  ctx: AdvanceSettlementContext
  editable: boolean
  documents: number
  request: PortalRequest
}) {
  const options = Boolean(ctx.supportsSettlementOptions)
  const toast = useToast()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const [refundDate, setRefundDate] = useState(ctx.refundDate)
  const [refundReference, setRefundReference] = useState(ctx.refundPaymentReference)
  const [justification, setJustification] = useState(ctx.additionalClaimJustification)
  const [declared, setDeclared] = useState(ctx.declarationConfirmed)
  const [uploadingReceipt, setUploadingReceipt] = useState(false)
  const [previewAtt, setPreviewAtt] = useState<{ id: string; fileName: string; fileType: string } | null>(null)
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const receiptFileInputRef = useRef<HTMLInputElement>(null)

  const openRefundReceiptPreview = async (att: { id: string; fileName: string; fileType?: string }) => {
    setPreviewAtt({ id: att.id, fileName: att.fileName, fileType: att.fileType || '' })
    setPreviewBlob(null)
    setPreviewError('')
    setPreviewLoading(true)
    try {
      const blob = await fetchRequestAttachmentBlob(request.id, {
        id: att.id,
        fileName: att.fileName,
        fileType: att.fileType || '',
      })
      setPreviewBlob(blob)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Could not load attachment preview.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const paymentReceiptAttachments = useMemo(() => {
    return (request.attachments || []).filter(
      (att) =>
        (att.description && /payment\s*receipt|refund\s*payment/i.test(att.description)) ||
        /payment.*receipt|repayment.*receipt|bank.*slip|refund.*receipt/i.test(att.fileName),
    )
  }, [request.attachments])

  const handleReceiptUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be under 10 MB')
      return
    }
    setUploadingReceipt(true)
    try {
      const base64 = await readFileAsBase64(file)
      const desc = refundReference.trim()
        ? `Refund payment receipt (${refundReference.trim()}): ${file.name}`
        : `Refund payment receipt: ${file.name}`
      const updated = await uploadRequestAttachment(request.id, {
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        size: file.size,
        contentBase64: base64,
        description: desc.slice(0, 250),
      })
      queryClient.setQueryData([...SETTLEMENT_QUERY_ROOT, 'detail', request.id], updated)
      await queryClient.invalidateQueries({ queryKey: SETTLEMENT_QUERY_ROOT })
      toast.success('Payment receipt attached successfully.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not upload payment receipt.', 'Upload failed')
    } finally {
      setUploadingReceipt(false)
      if (receiptFileInputRef.current) receiptFileInputRef.current.value = ''
    }
  }

  const handleReceiptDelete = async (attachmentId: string) => {
    const confirmed = await confirm({
      title: 'Remove Payment Receipt',
      message: 'Are you sure you want to remove this payment receipt attachment?',
      confirmLabel: 'Remove',
      tone: 'danger',
    })
    if (!confirmed) return

    try {
      const updated = await deleteRequestAttachment(request.id, attachmentId)
      queryClient.setQueryData([...SETTLEMENT_QUERY_ROOT, 'detail', request.id], updated)
      await queryClient.invalidateQueries({ queryKey: SETTLEMENT_QUERY_ROOT })
      toast.success('Payment receipt attachment removed.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove attachment.', 'Remove failed')
    }
  }

  const recon = reconciledSettlementTotals(ctx)
  const { total, balance } = recon

  // Always derive outcome from actual numeric balance when expenses exist so stale BC flags
  // can never show Additional Claim fields when expenses are below the advance amount.
  const effectiveOutcome: Outcome | '' =
    total > 0
      ? balance > 0.005
        ? 'refundDue'
        : balance < -0.005
          ? 'additionalClaim'
          : 'fullySettled'
      : ((ctx.settlementOutcome as Outcome) || 'fullySettled')

  const outcome = effectiveOutcome
  const refundAmt =
    outcome === 'refundDue'
      ? Math.max(0, balance > 0.005 ? balance : ctx.refundAmount || ctx.settlementBalance)
      : 0
  const exceedsRefundLimit = outcome === 'refundDue' && refundAmt > 5000
  const canPayLater = refundAmt > 0 && refundAmt <= 5000
  const isInitialPayLater =
    !exceedsRefundLimit &&
    (ctx.refundSettlementOption === 'payLater' || ctx.refundPaymentReference === 'PENDING_REPAYMENT')
  const [refundOption, setRefundOption] = useState<'payNow' | 'payLater'>(
    canPayLater && isInitialPayLater ? 'payLater' : 'payNow',
  )

  // Keep state synced when ctx updates
  useEffect(() => {
    if (ctx.refundDate) setRefundDate(ctx.refundDate)
    if (ctx.refundPaymentReference) setRefundReference(ctx.refundPaymentReference)
    if (ctx.additionalClaimJustification) setJustification(ctx.additionalClaimJustification)
    if (ctx.declarationConfirmed !== undefined) setDeclared(ctx.declarationConfirmed)
    if (canPayLater) {
      setRefundOption(
        ctx.refundSettlementOption === 'payLater' || ctx.refundPaymentReference === 'PENDING_REPAYMENT'
          ? 'payLater'
          : 'payNow',
      )
    } else {
      setRefundOption('payNow')
    }
  }, [
    ctx.refundDate,
    ctx.refundPaymentReference,
    ctx.additionalClaimJustification,
    ctx.declarationConfirmed,
    ctx.refundSettlementOption,
    canPayLater,
  ])

  const missing = settlementMissing(ctx, options ? documents : undefined)
  const dirty =
    editable &&
    (declared !== ctx.declarationConfirmed ||
      (outcome === 'refundDue' &&
        ((canPayLater && refundOption !== (isInitialPayLater ? 'payLater' : 'payNow')) ||
          (refundOption === 'payNow' &&
            (refundDate !== ctx.refundDate || refundReference.trim() !== ctx.refundPaymentReference)))) ||
      (outcome === 'additionalClaim' && justification.trim() !== ctx.additionalClaimJustification))

  // Submit for Processing reads this to stop before BC refuses the settlement.
  useEffect(() => {
    rememberSettlementPanel(ctx.surrenderNo, { missing: editable ? missing : [], dirty })
  })

  const save = useMutation({
    mutationFn: () =>
      saveAdvanceSettlementDetails({
        surrenderNo: ctx.surrenderNo,
        refundDateText: outcome === 'refundDue' ? (refundOption === 'payLater' ? '' : refundDate) : '',
        refundPaymentReference:
          outcome === 'refundDue'
            ? refundOption === 'payLater'
              ? 'PENDING_REPAYMENT'
              : refundReference.trim()
            : '',
        additionalClaimJustification: outcome === 'additionalClaim' ? justification.trim() : '',
        declarationConfirmed: declared,
        // Blank keeps BC's remarks (PortalAdvanceSettlementSave only overwrites non-blank remarks).
        settlementRemarks: '',
        refundSettlementOption: outcome === 'refundDue' && canPayLater ? refundOption : 'payNow',
        pendingRepaymentAmount: outcome === 'refundDue' && refundOption === 'payLater' ? refundAmt : 0,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT, 'detail', ctx.surrenderNo] })
      toast.success('Settlement details saved to Business Central.')
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : 'Could not save the settlement details.', 'Save failed'),
  })

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }

  return (
    <div className="space-y-4">
      {/* Financial Reconciliation (client sample): advance, expenses, remaining balance */}
      {options ? (
        <OptionReconciliation ctx={ctx} />
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white px-4 py-4">
          <SectionTitle>Financial Reconciliation</SectionTitle>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">Total Advance Received</dt>
              <dd className="font-semibold tabular-nums text-slate-950">{formatAmount(ctx.totalAdvanceReceived)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">Total Actual Expenses</dt>
              <dd className="font-semibold tabular-nums text-slate-950">{formatAmount(ctx.totalActualExpenses)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
              <dt className="text-base font-semibold text-slate-900">Remaining Balance</dt>
              <dd
                className={cn(
                  'text-2xl font-bold tabular-nums',
                  outcome === 'additionalClaim' ? 'text-amber-700' : outcome === 'refundDue' ? 'text-emerald-700' : 'text-slate-900',
                )}
              >
                {ctx.settlementBalance < 0 ? '− ' : ''}
                {formatAmount(Math.abs(ctx.settlementBalance))}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Settlement Outcome details (Refund Due or Additional Claim) */}
      <section className="rounded-xl border border-slate-200 bg-white px-4 py-4">
        <SectionTitle>Settlement Outcome & Reconciliation</SectionTitle>
        {outcome ? (
          <div
            className={cn(
              'mt-2 rounded-lg px-3 py-3',
              outcome === 'additionalClaim' ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-emerald-50 ring-1 ring-emerald-200',
            )}
          >
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CheckCircle2 className={cn('h-4 w-4', outcome === 'additionalClaim' ? 'text-amber-700' : 'text-emerald-700')} />
              {SETTLEMENT_SCENARIOS[outcome].title}
            </p>
            <p className="mt-1 text-sm text-slate-700">{outcomeSentence(outcome, ctx, balance)}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Business Central has not calculated the outcome yet.</p>
        )}
        {outcome === 'refundDue' ? (
          <OutcomeDetails title="Additional information — Advance Surrender (Refund Due)">
            <ReadOnlyAmount label="Amount to be returned" value={formatAmount(refundAmt)} />
            {exceedsRefundLimit ? (
              <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-900 md:col-span-3" role="alert">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  Remaining balance of <strong>{formatAmount(refundAmt)}</strong> exceeds the <strong>ETB 5,000.00</strong> limit.
                  Pay Later is blocked — add remaining receipted expenses or complete full repayment (date, reference &amp; bank slip) before submitting.
                </span>
              </div>
            ) : null}
            {canPayLater ? (
              <div className="space-y-2 md:col-span-3">
                <Label className="text-sm font-semibold text-slate-900">
                  How would you like to settle the outstanding amount?
                </Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition',
                      refundOption === 'payNow'
                        ? 'border-[var(--portal-navy)] bg-teal-50/70 ring-1 ring-[var(--portal-navy)]'
                        : 'border-slate-200 bg-white hover:border-slate-300',
                      !editable && 'cursor-default pointer-events-none',
                    )}
                  >
                    <input
                      type="radio"
                      name="refundOption"
                      value="payNow"
                      checked={refundOption === 'payNow'}
                      disabled={!editable}
                      onChange={() => setRefundOption('payNow')}
                      className="mt-0.5 h-4 w-4 text-[var(--portal-navy)]"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900">Pay now</span>
                      <span className="block text-xs text-slate-500">Complete repayment details.</span>
                    </div>
                  </label>
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition',
                      refundOption === 'payLater'
                        ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500'
                        : 'border-slate-200 bg-white hover:border-slate-300',
                      !editable && 'cursor-default pointer-events-none',
                    )}
                  >
                    <input
                      type="radio"
                      name="refundOption"
                      value="payLater"
                      checked={refundOption === 'payLater'}
                      disabled={!editable}
                      onChange={() => setRefundOption('payLater')}
                      className="mt-0.5 h-4 w-4 text-amber-600"
                    />
                    <div>
                      <span className="block text-sm font-medium text-slate-900">Pay later</span>
                      <span className="block text-xs text-slate-500">Record as pending repayment.</span>
                    </div>
                  </label>
                </div>
              </div>
            ) : null}

            {refundOption === 'payLater' ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 md:col-span-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">Pending Repayment</p>
                    <span className="mt-1 inline-flex items-center rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-900 ring-1 ring-inset ring-amber-500/30">
                      {ctx.status === 'Posted' && ctx.pendingRepaymentAmount === 0 ? 'Repaid' : 'Pending'}
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-amber-700">Outstanding balance</p>
                    <p className="text-2xl font-bold tabular-nums text-amber-950">
                      {formatAmount(ctx.pendingRepaymentAmount ?? refundAmt)}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-amber-900">
                  {ctx.status === 'Posted' && ctx.pendingRepaymentAmount === 0
                    ? 'Repayment has been completed and recorded.'
                    : 'This amount will remain outstanding until repayment is completed and recorded.'}
                </p>
              </div>
            ) : editable ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="asp-refund-date">Repayment date *</Label>
                  <Input id="asp-refund-date" type="date" value={refundDate} onChange={(event) => setRefundDate(event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asp-refund-ref">Payment receipt / reference *</Label>
                  <Input
                    id="asp-refund-ref"
                    value={refundReference}
                    maxLength={100}
                    placeholder="Receipt or bank reference no."
                    onChange={(event) => setRefundReference(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="asp-refund-attachment">
                      Payment receipt attachment {paymentReceiptAttachments.length === 0 ? <span className="text-rose-600">*</span> : null}
                    </Label>
                    {paymentReceiptAttachments.length > 0 ? (
                      <span className="text-[11px] font-semibold text-emerald-700">Attached</span>
                    ) : null}
                  </div>
                  {paymentReceiptAttachments.length > 0 ? (
                    <div className="space-y-1.5">
                      {paymentReceiptAttachments.map((att) => {
                        const visual = attachmentVisual(att.fileName)
                        const VisualIcon = visual.Icon
                        return (
                          <div
                            key={att.id}
                            className="flex h-10 items-center justify-between gap-2 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs shadow-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={cn('rounded p-1 shrink-0', visual.tone)}>
                                <VisualIcon className="h-3.5 w-3.5" />
                              </span>
                              <div className="truncate min-w-0">
                                <p className="truncate font-medium text-slate-800" title={att.fileName}>
                                  {att.fileName}
                                </p>
                                <p className="text-[10px] text-slate-400">{formatFileSize(att.size)}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                title="Preview"
                                onClick={() => void openRefundReceiptPreview(att)}
                                className="rounded p-1 text-[var(--portal-navy)] hover:bg-sky-50 transition cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Download"
                                onClick={() => downloadRequestAttachment(request.id, att)}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Remove receipt"
                                disabled={uploadingReceipt}
                                onClick={() => handleReceiptDelete(att.id)}
                                className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="relative">
                      <input
                        id="asp-refund-attachment"
                        ref={receiptFileInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                        onChange={handleReceiptUpload}
                        className="hidden"
                        disabled={uploadingReceipt}
                      />
                      <button
                        type="button"
                        onClick={() => receiptFileInputRef.current?.click()}
                        disabled={uploadingReceipt}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-dashed border-teal-400 bg-white px-3 py-2 text-xs font-semibold text-teal-800 hover:border-teal-600 hover:bg-teal-50/60 transition disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {uploadingReceipt ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                            <span>Uploading receipt…</span>
                          </>
                        ) : (
                          <>
                            <Upload className="h-4 w-4 text-teal-600" />
                            <span>Attach payment receipt</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-500 md:col-span-3">
                  Upload the bank slip or repayment receipt above as proof of refund (also saved under Supporting Documents).
                </p>
              </>
            ) : (
              <>
                <ReadOnlyAmount label="Repayment date" value={ctx.refundDate ? formatDate(ctx.refundDate) : '—'} />
                <ReadOnlyAmount label="Payment receipt / reference" value={ctx.refundPaymentReference || '—'} />
                <div className="space-y-1">
                  <span className="block text-xs font-medium text-slate-500">Payment receipt attachment</span>
                  {paymentReceiptAttachments.length > 0 ? (
                    <div className="space-y-1">
                      {paymentReceiptAttachments.map((att) => (
                        <div key={att.id} className="flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                          <button
                            type="button"
                            onClick={() => void openRefundReceiptPreview(att)}
                            className="flex items-center gap-1.5 hover:underline cursor-pointer"
                            title="Preview receipt"
                          >
                            <Eye className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                            <span className="truncate max-w-[160px]">{att.fileName}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadRequestAttachment(request.id, att)}
                            className="rounded p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                            title="Download receipt"
                          >
                            <Download className="h-3 w-3 shrink-0" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm font-semibold text-slate-800">—</p>
                  )}
                </div>
              </>
            )}
          </OutcomeDetails>
        ) : null}

        {outcome === 'additionalClaim' ? (
          <OutcomeDetails title="Additional information — Additional Reimbursement (Claim Due)">
            <ReadOnlyAmount label="Additional amount claimed" value={formatAmount(ctx.additionalClaimAmount || Math.abs(balance) || Math.abs(ctx.settlementBalance))} />
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="asp-claim">Justification for exceeding the advance {editable ? '*' : ''}</Label>
              {editable ? (
                <Textarea id="asp-claim" rows={3} maxLength={250} value={justification} onChange={(event) => setJustification(event.target.value)} />
              ) : (
                <p className="whitespace-pre-wrap text-sm text-slate-900">{ctx.additionalClaimJustification || '—'}</p>
              )}
            </div>
            <p className="text-xs text-slate-500 md:col-span-3">
              Attach the supporting documents for the extra expenses under Supporting Documents (section 2).
            </p>
          </OutcomeDetails>
        ) : null}

        {!options ? (
          <div className="mt-5">
            <SectionTitle>Settlement Options</SectionTitle>
            <ul className="mt-2 space-y-1 text-sm">
              {(Object.keys(SETTLEMENT_SCENARIOS) as Outcome[]).map((key) => {
                const active = key === outcome
                const Icon = key === 'fullySettled' ? BadgeCheck : key === 'refundDue' ? HandCoins : Wallet
                return (
                  <li key={key} aria-current={active ? 'true' : undefined} className={cn('flex items-center gap-2', active ? 'font-semibold text-slate-900' : 'text-slate-600')}>
                    <Icon className={cn('h-4 w-4', active ? 'text-teal-700' : 'text-slate-400')} />
                    {SETTLEMENT_SCENARIOS[key].title}
                    <span className="text-xs font-normal text-slate-500">· {SETTLEMENT_SCENARIOS[key].rule}</span>
                    {active ? <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">This settlement</span> : null}
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-xs text-slate-500">The system determines the outcome from the reconciliation balance.</p>
          </div>
        ) : null}
      </section>

      {/* Step 5: declaration, then Submit for Processing (below) */}
      <section className="rounded-xl border border-slate-200 bg-white px-4 py-4">
        <SectionTitle>Declaration and Submission</SectionTitle>
        <div className="mt-2" />
        {editable ? (
          <form className="space-y-3" onSubmit={onSubmit}>
            {missing.length ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Before Submit for Processing, Business Central needs {missing.join(', ')}.</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                {dirty
                  ? 'Save the settlement details, then press Submit for Processing below.'
                  : 'Settlement is complete. Press Submit for Processing below.'}
              </div>
            )}
            <label className="flex items-start gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
                checked={declared}
                onChange={(event) => setDeclared(event.target.checked)}
              />
              I confirm that the expenses submitted are actual expenses incurred for the approved purpose and that the
              attached supporting documents are genuine and accurate.
            </label>
            <Button type="submit" variant="outline" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save settlement details
            </Button>
          </form>
        ) : (
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <CheckCircle2 className={cn('h-4 w-4', ctx.declarationConfirmed ? 'text-emerald-600' : 'text-slate-400')} />
            Employee declaration {ctx.declarationConfirmed ? 'confirmed' : 'not confirmed'}. The settlement is complete only
            after Finance finalizes the reconciliation in Business Central.
          </p>
        )}
      </section>

      {previewAtt ? (
        <AttachmentViewer
          fileName={previewAtt.fileName}
          fileType={previewAtt.fileType}
          blob={previewBlob}
          loading={previewLoading}
          error={previewError}
          onClose={() => {
            setPreviewAtt(null)
            setPreviewBlob(null)
            setPreviewError('')
          }}
          onDownload={() => void downloadRequestAttachment(request.id, previewAtt)}
        />
      ) : null}
    </div>
  )
}

/**
 * BC 1.0.3.669 / 1.0.3.672: reconciliation of the settlement option — supports full settlement,
 * refund due to organization (when spend < advance), and claim due to staff (when spend > advance).
 * Where the settlement goes: Option 1 directly to Finance, Option 2 to the First Line Manager, then FAD.
 */
function OptionReconciliation({ ctx }: { ctx: AdvanceSettlementContext }) {
  const { option, hasReceipts, receiptCount, receipted, nonReceipted, total, balance } =
    reconciledSettlementTotals(ctx)
  const saved = receipted > 0
  const isMatch = sameAmount(balance, 0)
  const isRefund = balance > 0.005
  const isClaim = balance < -0.005

  return (
    <section className="rounded-xl border border-slate-200 bg-white px-4 py-4 space-y-4">
      <div>
        <SectionTitle>Financial Reconciliation</SectionTitle>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-600">Total Advance Received</dt>
            <dd className="font-semibold tabular-nums text-slate-950">{formatAmount(ctx.totalAdvanceReceived)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-600">
              Supported Expenses (with receipt)
              {hasReceipts ? (
                <span className="ml-1.5 text-[11px] font-medium text-[#1b4d78]">
                  (sum of {receiptCount} {receiptCount === 1 ? 'receipt' : 'receipts'})
                </span>
              ) : null}
            </dt>
            <dd className="font-semibold tabular-nums text-slate-950">{formatAmount(receipted)}</dd>
          </div>
          {option === 'option2' ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">Unsupported Expenses (without receipt)</dt>
              <dd className="font-semibold tabular-nums text-slate-950">{formatAmount(nonReceipted)}</dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2 font-medium">
            <dt className="text-slate-700">Total Actual Expenditure</dt>
            <dd className="font-bold tabular-nums text-slate-950">{formatAmount(total)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <dt className="text-base font-semibold text-slate-900">
              {isRefund ? 'Refund Due to Organization' : isClaim ? 'Additional Claim Due to Staff' : 'Remaining Balance'}
            </dt>
            <dd className={cn('text-2xl font-bold tabular-nums', isMatch ? 'text-emerald-700' : isRefund ? 'text-amber-700' : 'text-sky-700')}>
              {saved ? formatAmount(Math.abs(balance)) : '—'}
            </dd>
          </div>
          {isRefund && saved ? (
            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Amount Recovered / Returned:</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {ctx.refundPaymentReference ? formatAmount(Math.abs(balance)) : formatAmount(0)}
                </span>
              </div>
              <div className="flex justify-between border-t border-amber-200/60 pt-1">
                <span className="text-slate-600">Remaining Outstanding Balance:</span>
                <span className={cn('font-bold tabular-nums', ctx.refundPaymentReference ? 'text-emerald-700' : 'text-rose-700')}>
                  {ctx.refundPaymentReference ? formatAmount(0) : formatAmount(Math.abs(balance))}
                </span>
              </div>
              <p className="pt-1 text-[11px] text-amber-900 font-medium">
                {ctx.refundPaymentReference
                  ? `✓ Payment reference recorded: ${ctx.refundPaymentReference}. Transaction pending final Finance posting closure.`
                  : '⚠ Refund pending. Enter the repayment date and reference below in Section 3 to record recovery.'}
              </p>
            </div>
          ) : null}
        </dl>
      </div>

      {/* Checklist Section D Scenarios Visualizer */}
      <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3.5 text-xs">
        <p className="font-semibold text-slate-900 flex items-center justify-between">
          <span>End-to-End Checklist Verification (Section D Scenarios)</span>
          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-800">
            {option === 'option2' && nonReceipted > 0 ? 'Scenario 5 + ' : ''}
            {isRefund ? 'Scenario 1 & 3' : isClaim ? 'Scenario 4' : 'Scenario 2'}
          </span>
        </p>
        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
            <p className="font-semibold text-slate-800">
              {isRefund ? 'Scenario 1 & 3: Refund & Balance Recovery' : isClaim ? 'Scenario 4: Additional Claim' : 'Scenario 2: Zero Balance'}
            </p>
            <p className="text-slate-600 text-[11px]">
              {isRefund
                ? `Approved advance (${formatAmount(ctx.totalAdvanceReceived)}) > Expenditure (${formatAmount(total)}). Unspent balance (${formatAmount(Math.abs(balance))}) is recorded as refundable.`
                : isClaim
                  ? `Approved expenditure (${formatAmount(total)}) > Advance (${formatAmount(ctx.totalAdvanceReceived)}). Additional reimbursement (${formatAmount(Math.abs(balance))}) initiated.`
                  : `Advance (${formatAmount(ctx.totalAdvanceReceived)}) is fully utilized. Zero balance remaining.`}
            </p>
          </div>
          {option === 'option2' ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 space-y-1">
              <p className="font-semibold text-amber-950">Scenario 5: Unsupported / Disallowed Expenditure</p>
              <p className="text-amber-900 text-[11px]">
                {formatAmount(receipted)} supported + {formatAmount(nonReceipted)} unsupported. Routed to First Line Manager & FAD review. Disallowed amounts become recoverable.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 space-y-1">
              <p className="font-semibold text-emerald-950">Option 1: Full Settlement with Receipt</p>
              <p className="text-emerald-900 text-[11px]">
                100% supported by receipts. Direct routing to Finance without secondary management approval.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-lg bg-slate-50 px-3 py-3 ring-1 ring-slate-200">
        <p className="text-sm font-semibold text-slate-900">
          {option === 'option1' ? 'Option 1: Full Settlement with Receipt' : 'Option 2: Partial Settlement (With and Without Receipt)'}
        </p>
        <p className="mt-1 text-sm text-slate-700">
          {option === 'option1'
            ? 'After Submit for Processing the settlement goes directly to Finance.'
            : 'After Submit for Processing the settlement is approved by the First Line Manager, then FAD, and then goes to Finance.'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Total expenses can be fully settled, under-spent (with refund to organization in Section 3), or over-spent (recorded as a claim in Section 3).
        </p>
      </div>
    </section>
  )
}

/** The outcome in one sentence, as in the client's sample. */
function outcomeSentence(outcome: Outcome, ctx: AdvanceSettlementContext, balance?: number) {
  const refundAmt = ctx.refundAmount || (balance !== undefined && balance > 0 ? balance : Math.abs(ctx.settlementBalance))
  const claimAmt = ctx.additionalClaimAmount || (balance !== undefined && balance < 0 ? Math.abs(balance) : Math.abs(ctx.settlementBalance))
  if (outcome === 'refundDue') {
    return `Employee must return ${formatAmount(refundAmt)} to the organization.`
  }
  if (outcome === 'additionalClaim') {
    return `The organization reimburses the employee ${formatAmount(claimAmt)} (additional expenses).`
  }
  return 'The advance is fully accounted for; nothing is outstanding.'
}

function OutcomeDetails({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/50 px-3 py-3">
      <p className="text-sm font-semibold text-teal-900">{title}</p>
      <div className="mt-2 grid gap-3 md:grid-cols-3">{children}</div>
    </div>
  )
}

function ReadOnlyAmount({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-slate-700">{label}</p>
      <p className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-slate-900">{value}</p>
    </div>
  )
}

/** Spec rule 4: several expense entries — BC PortalAdvanceSettlementAddExpense (category with a G/L account). */
function AddExpenseEntry({ surrenderNo }: { surrenderNo: string }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const categoriesQuery = useQuery({
    queryKey: ['finance', 'advance-settlement', 'expense-categories'],
    queryFn: fetchPettyCashExpenseCategories,
    staleTime: 5 * 60_000,
  })
  const options = (categoriesQuery.data?.rows ?? [])
    .filter((row) => String(row.meta?.accountNo ?? '').trim())
    .map((row) => ({ value: String(row.value), label: String(row.label) }))

  const add = useMutation({
    mutationFn: () =>
      addAdvanceSettlementExpense({
        surrenderNo,
        expenseCategory: category,
        expenseDescription: description.trim(),
        expenseAmount: Number(amount),
      }),
    onSuccess: async () => {
      setCategory('')
      setDescription('')
      setAmount('')
      // Refresh the reconciliation and the Actual Expenses lines.
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT] })
      toast.success('Expense entry added. Business Central recalculated the settlement.')
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Could not add the expense.', 'Add expense failed'),
  })

  const problem = !category
    ? 'Choose the expense category.'
    : description.trim().length < 3
      ? 'Describe the expense (at least 3 characters).'
      : !(Number(amount) > 0)
        ? 'Enter an amount above 0.'
        : ''

  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">Add an expense entry</p>
          <p className="text-xs text-slate-500">
            Each expense with its purpose and amount, for example accommodation, transport or meals.
          </p>
        </div>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[1.2fr_2fr_1fr]">
          <div className="space-y-1.5">
            <Label htmlFor="asp-exp-cat">Expense category *</Label>
            <Select
              id="asp-exp-cat"
              value={category}
              options={options}
              placeholder={categoriesQuery.isLoading ? 'Loading categories…' : options.length ? 'Select category' : 'No categories with a G/L account'}
              onChange={(event) => setCategory(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asp-exp-desc">Purpose / description *</Label>
            <Input id="asp-exp-desc" value={description} maxLength={250} onChange={(event) => setDescription(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asp-exp-amt">Amount (ETB) *</Label>
            <Input id="asp-exp-amt" type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 md:col-span-3">
            {problem && (category || description || amount) ? <span className="mr-auto text-xs text-amber-800">{problem}</span> : null}
            {category || description || amount ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCategory('')
                  setDescription('')
                  setAmount('')
                }}
              >
                Clear
              </Button>
            ) : null}
            <Button type="button" disabled={Boolean(problem) || add.isPending} onClick={() => add.mutate()}>
              {add.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              Add expense
            </Button>
          </div>
        </div>
    </div>
  )
}

function ReturnedForCorrectionBanner({
  ctx,
  request,
}: {
  ctx?: AdvanceSettlementContext
  request: PortalRequest
}) {
  const payload = request.payload ?? {}
  const sentBack = (payload.sentBack && typeof payload.sentBack === 'object'
    ? (payload.sentBack as Record<string, unknown>)
    : {}) as Record<string, unknown>
  const reason =
    ctx?.returnComment ||
    String(payload.ReturnComment ?? sentBack.reason ?? '')
  const by = ctx?.returnedBy || String(payload.ReturnedBy ?? sentBack.sentBackBy ?? 'Finance Payables')
  const at = ctx?.returnedAt || String(payload.ReturnedAt ?? sentBack.sentBackAt ?? '')
  return (
    <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950" role="alert">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
        <div className="min-w-0">
          <p className="font-semibold">Returned for Correction by {by}</p>
          {reason ? <p className="mt-1 whitespace-pre-wrap text-sm text-rose-900">Reason: {reason}</p> : null}
          <p className="mt-1 text-xs text-rose-800">
            Review the comment above, update your receipts/documents below, save details, and resubmit for processing.
            {at ? ` (${formatDateTime(at)})` : ''}
          </p>
        </div>
      </div>
    </div>
  )
}

function ReviewerReturnCard({ surrenderNo, requestId }: { surrenderNo: string; requestId: string }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [open, setOpen] = useState(false)

  const returnMut = useMutation({
    mutationFn: () => returnAdvanceSettlement(surrenderNo, reason.trim()),
    onSuccess: async () => {
      setReason('')
      setOpen(false)
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT] })
      await queryClient.invalidateQueries({ queryKey: ['finance', 'advance-settlement', 'detail', requestId] })
      toast.success(`Settlement ${surrenderNo} returned to originating requester for correction.`)
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Could not return settlement.')
    },
  })

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-sm text-amber-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">Payables / Finance Document Review</p>
          <p className="text-xs text-amber-900">
            If supporting invoices or receipts are incomplete or incorrect, return this settlement to the requester with your comment.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen((v) => !v)} className="border-amber-400 bg-white text-amber-950">
          {open ? 'Hide Return Box' : 'Return Settlement for Correction'}
        </Button>
      </div>
      {open ? (
        <div className="mt-3 space-y-2 border-t border-amber-200 pt-3">
          <Label htmlFor="asp-return-reason">Reason for Returning Settlement *</Label>
          <Textarea
            id="asp-return-reason"
            rows={2}
            maxLength={250}
            placeholder="Specify missing receipts, incorrect TIN, WHT discrepancy, or required corrections…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={reason.trim().length < 3 || returnMut.isPending}
              onClick={() => returnMut.mutate()}
            >
              {returnMut.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Confirm Return to Requester
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function previewWht(
  receiptType: SettlementReceiptType,
  vatPercent: number,
  transactionType: PurchaseTransactionType,
  amount: number,
) {
  const actualSpent = Math.max(0, Number(amount || 0))
  if (receiptType === 'Non-Receipt' || receiptType === 'Per Diem') {
    return {
      beforeVatAmount: actualSpent,
      vatAmount: 0,
      includingTotal: actualSpent,
      threshold: 0,
      eligible: false,
      whtRate: 0,
      whtAmount: 0,
      netAmount: actualSpent,
    }
  }
  const cleanVat = Number.isFinite(vatPercent) && vatPercent > 0 ? vatPercent : 0
  const beforeVatAmount =
    cleanVat > 0 ? Math.round((actualSpent / (1 + cleanVat / 100)) * 100) / 100 : actualSpent
  const vatAmount = Math.max(0, Math.round((actualSpent - beforeVatAmount) * 100) / 100)
  const includingTotal = Math.round((beforeVatAmount + vatAmount) * 100) / 100
  const threshold = transactionType === 'goods' ? 20_000 : transactionType === 'services' ? 10_000 : 0
  const eligible = transactionType !== 'exempt' && threshold > 0 && beforeVatAmount > threshold
  const whtAmount = eligible ? Math.round(beforeVatAmount * 0.03 * 100) / 100 : 0
  return {
    beforeVatAmount,
    vatAmount,
    includingTotal,
    threshold,
    eligible,
    whtRate: eligible ? 3 : 0,
    whtAmount,
    netAmount: Math.max(0, Math.round((includingTotal - whtAmount) * 100) / 100),
  }
}

function receiptTagPrefix(receiptNo: string) {
  return `[R:${receiptNo.trim().toUpperCase()}]`
}

function ReceiptWithholdingSection({
  request,
  surrenderNo,
  editable,
  canVerify,
  initialCtx,
}: {
  request: PortalRequest
  surrenderNo: string
  editable: boolean
  canVerify: boolean
  initialCtx: AdvanceSettlementContext
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingEntryNo, setEditingEntryNo] = useState<number | undefined>(undefined)
  const [receiptNo, setReceiptNo] = useState('')
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10))
  const [vendorName, setVendorName] = useState('')
  const [vendorTin, setVendorTin] = useState('')
  const [receiptType, setReceiptType] = useState<SettlementReceiptType>('Receipt with TIN No')
  const [vatPercent, setVatPercent] = useState<number>(15)
  const [transactionType, setTransactionType] = useState<PurchaseTransactionType>('goods')
  const [description, setDescription] = useState('')
  const [grossAmount, setGrossAmount] = useState('')
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [previewDoc, setPreviewDoc] = useState<{ id: string; fileName: string; fileType: string } | null>(null)
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')

  const receiptsQuery = useQuery({
    queryKey: [...SETTLEMENT_QUERY_ROOT, 'receipts', surrenderNo],
    queryFn: () => fetchAdvanceSettlementReceipts(surrenderNo),
    enabled: Boolean(surrenderNo),
  })

  const receipts = receiptsQuery.data?.receipts?.length
    ? receiptsQuery.data.receipts
    : (initialCtx.receipts ?? [])
  const whtSummary = receiptsQuery.data?.whtSummary ?? initialCtx.whtSummary
  const allAttachments = request.attachments ?? []

  const attachmentsForReceipt = (rNo: string) => {
    const tag = receiptTagPrefix(rNo)
    return allAttachments.filter((att) =>
      String(att.description ?? '').trim().toUpperCase().startsWith(tag),
    )
  }

  const openPreview = async (att: { id: string; fileName: string; fileType?: string }) => {
    setPreviewDoc({ id: att.id, fileName: att.fileName, fileType: att.fileType || '' })
    setPreviewBlob(null)
    setPreviewError('')
    setPreviewLoading(true)
    try {
      const blob = await fetchRequestAttachmentBlob(request.id, {
        id: att.id,
        fileName: att.fileName,
        fileType: att.fileType || '',
      })
      setPreviewBlob(blob)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Could not load document preview.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const resetForm = () => {
    setEditingId(null)
    setEditingEntryNo(undefined)
    setReceiptNo('')
    setReceiptDate(new Date().toISOString().slice(0, 10))
    setVendorName('')
    setVendorTin('')
    setReceiptType('Receipt with TIN No')
    setVatPercent(15)
    setTransactionType('goods')
    setDescription('')
    setGrossAmount('')
    setPendingFiles([])
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const startEdit = (r: (typeof receipts)[number]) => {
    setEditingId(r.id)
    setEditingEntryNo(r.entryNo)
    setReceiptNo(r.receiptNo)
    setReceiptDate(r.receiptDate || new Date().toISOString().slice(0, 10))
    setVendorName(r.vendorName || '')
    setVendorTin(r.vendorTin || '')
    setReceiptType((r.receiptType as SettlementReceiptType) || 'Receipt with TIN No')
    setVatPercent(r.vatPercent ?? 15)
    setTransactionType((r.transactionType as PurchaseTransactionType) || 'goods')
    setDescription(r.description && r.description !== r.receiptNo ? r.description : '')
    setGrossAmount(String(r.grossAmount || ''))
    setPendingFiles([])
  }

  const liveCalc = previewWht(receiptType, vatPercent, transactionType, Number(grossAmount || 0))

  const saveReceiptMut = useMutation({
    mutationFn: async () => {
      const cleanNo = receiptNo.trim()
      const saved = await saveAdvanceSettlementReceipt({
        id: editingId ?? undefined,
        entryNo: editingEntryNo,
        surrenderNo,
        receiptNo: cleanNo,
        receiptDate,
        vendorName: vendorName.trim(),
        vendorTin: vendorTin.trim(),
        receiptType,
        vatPercent: receiptType === 'Receipt with TIN No' ? vatPercent : 0,
        transactionType: receiptType === 'Receipt with TIN No' ? transactionType : 'exempt',
        description: description.trim() || cleanNo,
        grossAmount: Number(grossAmount || 0),
        verifiedByFinance: canVerify,
      })
      const tag = receiptTagPrefix(cleanNo)
      for (const file of pendingFiles) {
        const base64 = await readFileAsBase64(file)
        await uploadRequestAttachment(request.id, {
          fileName: file.name,
          fileType: file.type || 'application/octet-stream',
          size: file.size,
          contentBase64: base64,
          description: `${tag} ${file.name}`.slice(0, 250),
        })
      }
      return saved
    },
    onSuccess: async () => {
      const wasEdit = Boolean(editingId)
      resetForm()
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT, 'receipts', surrenderNo] })
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT] })
      toast.success(wasEdit ? 'Receipt updated successfully.' : 'Receipt saved with withholding tax calculation.')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not save receipt.'),
  })

  const deleteReceiptMut = useMutation({
    mutationFn: (receiptId: string) => deleteAdvanceSettlementReceipt(surrenderNo, receiptId),
    onSuccess: async (_res, receiptId) => {
      if (editingId === receiptId) resetForm()
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT, 'receipts', surrenderNo] })
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT] })
      toast.success('Receipt removed.')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not delete receipt.'),
  })

  const removeAttachment = async (attId: string, fileName: string) => {
    const yes = await confirm({
      title: `Remove ${fileName}?`,
      message: 'This supporting document will be removed from the receipt.',
      confirmLabel: 'Remove',
      tone: 'danger',
    })
    if (!yes) return
    try {
      await deleteRequestAttachment(request.id, attId)
      await queryClient.invalidateQueries({ queryKey: [...SETTLEMENT_QUERY_ROOT] })
      toast.success('Attachment removed.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove attachment.')
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[var(--portal-navy)]">
            Receipt-by-Receipt Details &amp; Withholding Tax Validation
          </h4>
          <p className="text-xs text-slate-600">
            Tax Rules: <strong>Purchase of Goods &gt; ETB 20,000</strong> → 3% WHT ·{' '}
            <strong>Purchase of Services &gt; ETB 10,000</strong> → 3% WHT
          </p>
        </div>
        {whtSummary && whtSummary.receiptCount > 0 ? (
          <div className="flex flex-wrap gap-3 text-xs tabular-nums">
            <span className="rounded-md bg-white px-2.5 py-1 border border-slate-200 font-medium text-slate-700">
              Receipts: {whtSummary.receiptCount} ({whtSummary.eligibleCount} WHT-eligible)
            </span>
            <span className="rounded-md bg-white px-2.5 py-1 border border-slate-200 font-semibold text-slate-900">
              Gross: {formatAmount(whtSummary.totalGross)}
            </span>
            <span className="rounded-md bg-rose-50 px-2.5 py-1 border border-rose-200 font-semibold text-rose-700">
              WHT (3%): -{formatAmount(whtSummary.totalWht)}
            </span>
            <span className="rounded-md bg-emerald-50 px-2.5 py-1 border border-emerald-200 font-bold text-emerald-800">
              Net: {formatAmount(whtSummary.totalNet)}
            </span>
          </div>
        ) : null}
      </div>

      {receipts.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left border-collapse text-xs min-w-[860px]">
            <thead>
              <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2 px-3">Receipt No.</th>
                <th className="py-2 px-3">Type &amp; VAT</th>
                <th className="py-2 px-3">Supplier / Vendor</th>
                <th className="py-2 px-3">Category &amp; Rule</th>
                <th className="py-2 px-3 text-right">Before VAT</th>
                <th className="py-2 px-3 text-right">VAT</th>
                <th className="py-2 px-3 text-right">Incl. Total</th>
                <th className="py-2 px-3 text-right">WHT (3%)</th>
                <th className="py-2 px-3 text-right">Net (ETB)</th>
                <th className="py-2 px-3">Attachment</th>
                {editable ? <th className="py-2 px-3 w-16 text-center">Actions</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {receipts.map((r) => {
                const rowFiles = attachmentsForReceipt(r.receiptNo)
                return (
                  <tr
                    key={r.id}
                    className={cn(
                      'hover:bg-slate-50/70',
                      editingId === r.id && 'bg-sky-50/70',
                    )}
                  >
                    <td className="py-2 px-3 font-medium text-slate-900">
                      <div>{r.receiptNo}</div>
                      {r.description && r.description !== r.receiptNo ? (
                        <div className="text-[11px] text-slate-500">{r.description}</div>
                      ) : null}
                      {r.receiptDate ? <div className="text-[10px] text-slate-400">{r.receiptDate}</div> : null}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                      <div>{r.receiptType || 'Receipt with TIN No'}</div>
                      <div className="text-[10px] text-slate-500">VAT: {r.vatPercent ?? 0}%</div>
                    </td>
                    <td className="py-2 px-3">
                      <div className="text-slate-900">{r.vendorName}</div>
                      {r.vendorTin ? <div className="text-[10px] text-slate-500">TIN: {r.vendorTin}</div> : null}
                    </td>
                    <td className="py-2 px-3">
                      <span className="capitalize font-medium text-slate-800">
                        {r.transactionType === 'goods'
                          ? 'Goods (>20k)'
                          : r.transactionType === 'services'
                            ? 'Services (>10k)'
                            : 'Exempt'}
                      </span>
                      <div className={`text-[10px] font-medium ${r.whtEligible ? 'text-rose-700' : 'text-slate-500'}`}>
                        {r.taxRemark || (r.whtEligible ? '3% WHT on Before VAT' : 'No WHT')}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-medium tabular-nums">
                      {formatAmount(r.beforeVatAmount ?? r.grossAmount)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700 tabular-nums">
                      {formatAmount(r.vatAmount ?? 0)}
                    </td>
                    <td className="py-2 px-3 text-right font-medium tabular-nums">
                      {formatAmount(r.includingTotal ?? r.grossAmount)}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold tabular-nums text-rose-700">
                      {r.whtAmount > 0 ? `-${formatAmount(r.whtAmount)}` : '0.00'}
                    </td>
                    <td className="py-2 px-3 text-right font-bold tabular-nums text-slate-900">
                      {formatAmount(r.netAmount)}
                    </td>
                    <td className="py-2 px-3">
                      {rowFiles.length > 0 ? (
                        <div className="space-y-1">
                          {rowFiles.map((att) => (
                            <div key={att.id} className="flex items-center gap-1 text-[11px]">
                              <button
                                type="button"
                                onClick={() => void openPreview(att)}
                                className="inline-flex items-center gap-1 text-[var(--portal-navy)] hover:underline truncate max-w-[130px] cursor-pointer"
                                title={`Preview ${att.fileName}`}
                              >
                                <Eye className="h-3 w-3 shrink-0" />
                                <span className="truncate">{att.fileName}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void downloadRequestAttachment(request.id, att)}
                                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                title="Download"
                              >
                                <Download className="h-3 w-3" />
                              </button>
                              {editable ? (
                                <button
                                  type="button"
                                  onClick={() => void removeAttachment(att.id, att.fileName)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Remove file"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                    {editable ? (
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => startEdit(r)}
                          className="text-slate-500 hover:text-[#1b4d78] p-1 cursor-pointer"
                          title="Edit receipt"
                          aria-label={`Edit receipt ${r.receiptNo}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteReceiptMut.mutate(r.id)}
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          title="Remove receipt"
                          aria-label={`Remove receipt ${r.receiptNo}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          No individual receipts recorded yet. Add each invoice/receipt with its own supporting file below to validate ETB 20,000 (Goods) / ETB 10,000 (Services) 3% WHT thresholds.
        </p>
      )}

      {editable ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-3 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-800">
              {editingId ? `Edit Receipt: ${receiptNo}` : 'Record Individual Receipt'}
            </p>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel Edit
              </button>
            ) : null}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="rcpt-no" className="text-xs">Receipt / Inv No. *</Label>
              <Input id="rcpt-no" value={receiptNo} placeholder="e.g. INV-4412" onChange={(e) => setReceiptNo(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rcpt-date" className="text-xs">Receipt Date</Label>
              <Input id="rcpt-date" type="date" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rcpt-rtype" className="text-xs">Receipt Type</Label>
              <Select
                id="rcpt-rtype"
                value={receiptType}
                onChange={(e) => setReceiptType(e.target.value as SettlementReceiptType)}
                options={[
                  { value: 'Receipt with TIN No', label: 'Receipt with TIN No' },
                  { value: 'Non-Receipt', label: 'Non-Receipt (No VAT/WHT)' },
                  { value: 'Per Diem', label: 'Per Diem (No VAT/WHT)' },
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rcpt-vat" className="text-xs">VAT %</Label>
              <Select
                id="rcpt-vat"
                value={String(receiptType === 'Receipt with TIN No' ? vatPercent : 0)}
                disabled={receiptType !== 'Receipt with TIN No'}
                onChange={(e) => setVatPercent(Number(e.target.value))}
                options={[
                  { value: '15', label: '15% VAT Included' },
                  { value: '0', label: '0% (No VAT)' },
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rcpt-vendor" className="text-xs">Vendor / Supplier</Label>
              <Input id="rcpt-vendor" value={vendorName} placeholder="Supplier name" onChange={(e) => setVendorName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rcpt-tin" className="text-xs">Supplier TIN</Label>
              <Input id="rcpt-tin" value={vendorTin} placeholder="10-digit TIN" onChange={(e) => setVendorTin(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rcpt-type" className="text-xs">Purchase Category *</Label>
              <Select
                id="rcpt-type"
                value={receiptType === 'Receipt with TIN No' ? transactionType : 'exempt'}
                disabled={receiptType !== 'Receipt with TIN No'}
                onChange={(e) => setTransactionType(e.target.value as PurchaseTransactionType)}
                options={[
                  { value: 'goods', label: 'Goods (> ETB 20,000 → 3%)' },
                  { value: 'services', label: 'Services (> ETB 10,000 → 3%)' },
                  { value: 'exempt', label: 'Exempt / Non-WHT (0%)' },
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rcpt-amt" className="text-xs">Actual Spent (ETB) *</Label>
              <Input id="rcpt-amt" type="number" min="0" step="0.01" value={grossAmount} placeholder="0.00" onChange={(e) => setGrossAmount(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
              className="sr-only"
              onChange={(e) => {
                const selected = Array.from(e.target.files ?? [])
                const valid: File[] = []
                for (const file of selected) {
                  if (file.size > 10 * 1024 * 1024) {
                    toast.error(`${file.name} exceeds 10 MB.`)
                    continue
                  }
                  valid.push(file)
                }
                if (valid.length) setPendingFiles((prev) => [...prev, ...valid])
                if (fileInputRef.current) fileInputRef.current.value = ''
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#1b4d78]/40 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1b4d78] hover:bg-sky-50 cursor-pointer"
            >
              <Paperclip className="h-3.5 w-3.5" />
              Attach Receipt File
            </button>
            {pendingFiles.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {pendingFiles.map((file, idx) => (
                  <span
                    key={`${file.name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-300 px-2 py-0.5 text-[11px] text-slate-700"
                  >
                    <span className="truncate max-w-[160px]">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">PDF, DOC, DOCX, JPG or PNG · up to 10 MB each</span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex-1 min-w-[200px]">
              <Input value={description} placeholder="Item / service description on receipt (optional)" onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="text-xs font-medium px-2.5 py-1 rounded bg-slate-100 text-slate-800">
              {Number(grossAmount || 0) > 0
                ? liveCalc.eligible
                  ? `Before VAT: ${formatAmount(liveCalc.beforeVatAmount)} · VAT: ${formatAmount(liveCalc.vatAmount)} · 3% WHT: -${formatAmount(liveCalc.whtAmount)} · Net: ${formatAmount(liveCalc.netAmount)}`
                  : `Before VAT: ${formatAmount(liveCalc.beforeVatAmount)} · VAT: ${formatAmount(liveCalc.vatAmount)} · WHT: 0.00`
                : 'Enter amount to compute Before VAT & WHT'}
            </div>
            <Button
              type="button"
              size="sm"
              disabled={!receiptNo.trim() || !(Number(grossAmount) > 0) || saveReceiptMut.isPending}
              onClick={() => saveReceiptMut.mutate()}
            >
              {saveReceiptMut.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : editingId ? (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              ) : (
                <Plus className="mr-1.5 h-3.5 w-3.5" />
              )}
              {editingId ? 'Save Changes' : 'Add Receipt'}
            </Button>
          </div>
        </div>
      ) : null}

      {previewDoc ? (
        <AttachmentViewer
          fileName={previewDoc.fileName}
          fileType={previewDoc.fileType}
          blob={previewBlob}
          loading={previewLoading}
          error={previewError}
          onClose={() => {
            setPreviewDoc(null)
            setPreviewBlob(null)
            setPreviewError('')
          }}
          onDownload={() => void downloadRequestAttachment(request.id, previewDoc)}
        />
      ) : null}
    </div>
  )
}
