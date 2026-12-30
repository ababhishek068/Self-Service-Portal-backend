import { useState } from 'react'
import { ArrowLeft, CheckCircle2, FileCheck2, Landmark, Paperclip, Plane, ShieldCheck, Ship, Trash2, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { PortalFormCard } from '@/components/shared/PortalFormCard'
import { ForeignProcessBanner, foreignProcStage } from '@/components/facility/foreign/ForeignProcessBanner'
import { readFileAsBase64 } from '@/utils/readFileAsBase64'
import {
  deleteForeignAttachment,
  downloadForeignAttachment,
  fetchForeignAttachmentBlob,
  uploadForeignAttachment,
  type ForeignFprDetailResponse,
  type ForeignVendor,
} from '@/api/endpoints/foreignProcurement'
import { AttachmentViewer } from '@/components/shared/AttachmentViewer'
import { useAttachmentViewer } from '@/hooks/useAttachmentViewer'
import { LprCommentDialog } from '@/components/facility/LprCommentDialog'
import { useConfirm } from '@/components/feedback/ConfirmProvider'
import { useToast } from '@/components/feedback/ToastProvider'
import type { Attachment } from '@/types/erp.types'

type SubTab =
  | 'overview'
  | 'rfq'
  | 'po'
  | 'lc_permits'
  | 'logistics'
  | 'grn'
  | 'finance'
  | 'claims_audit'

function fmt(v: unknown) {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) : '0.00'
}

export function ForeignFprDetailView({
  detail,
  vendors,
  busy,
  onBack,
  onAction,
  onRefresh,
}: {
  detail: ForeignFprDetailResponse
  vendors: ForeignVendor[]
  busy: boolean
  onBack: () => void
  onAction: (actionCode: string, payload?: Record<string, unknown>, comment?: string) => Promise<void>
  onRefresh: () => void
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const req = detail.request
  const [subTab, setSubTab] = useState<SubTab>('overview')
  const [actionComment, setActionComment] = useState('')
  const [pendingCommentAction, setPendingCommentAction] = useState<{
    actionCode: string
    title: string
    label: string
    required: boolean
    payload?: Record<string, unknown>
    danger?: boolean
  } | null>(null)
  const [dialogComment, setDialogComment] = useState('')
  const [budgetAvailable, setBudgetAvailable] = useState(String(req.budgetAvailableLcy || ''))

  // Line form
  const [lineForm, setLineForm] = useState({
    itemType: '0',
    itemNo: '',
    description: '',
    technicalSpec: '',
    hsCode: '',
    countryOfOrigin: '',
    unitOfMeasure: 'PCS',
    quantity: '1',
    estimatedUnitCostFcy: '0',
    medicalPharmaFlag: false,
  })

  // Quote form
  const [quoteForm, setQuoteForm] = useState({
    vendorNo: req.preferredVendorNo || vendors[0]?.vendorNo || '',
    vendorName: '',
    proformaInvoiceNo: '',
    currencyCode: req.currencyCode || 'USD',
    exchangeRate: String(req.exchangeRate || 1),
    incoterms: '6',
    fobAmountFcy: '0',
    freightAmountFcy: '0',
    insuranceAmountFcy: '0',
    leadTimeDays: '30',
    warrantyMonths: '12',
    paymentMethod: '0',
    technicalCompliant: true,
    technicalScore: '90',
    commercialScore: '85',
    technicalNotes: '',
    negotiationHistory: '',
  })

  // PO form
  const [poForm, setPoForm] = useState({
    paymentMethod: '0',
    deliveryPort: 'Djibouti Port / Modjo Dry Port',
    paymentTerms: 'Irrevocable LC at sight',
    freightTerms: 'CIF Djibouti',
    insuranceTerms: '110% All Risks Marine Insurance',
    warrantyMonths: '12',
    afterSalesTerms: 'Installation, commissioning & 12-month warranty',
    fxCommitmentRef: `FX-${req.no}`,
    amendAmountFcy: '',
  })

  // LC & Permit forms
  const [lcForm, setLcForm] = useState({
    instrumentType: '0',
    lcNo: '',
    issuingBank: 'Commercial Bank of Ethiopia',
    advisingBank: '',
    amountFcy: String(req.estimatedTotalFcy || 0),
    issueDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    latestShipmentDate: '',
    status: '2',
    bankChargesLcy: '0',
    terms: '',
    docsVerified: true,
  })
  const [permitForm, setPermitForm] = useState({
    permitType: '0',
    permitNo: '',
    issuingAuthority: 'EFDA / MOTI / NBE',
    productRegNo: '',
    pharmaMedicalRef: '',
    issueDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    complianceVerified: true,
    status: '2',
    notes: '',
  })

  // Shipment & Customs forms
  const [shpForm, setShpForm] = useState({
    forwarderName: 'Ethiopian Shipping & Logistics (ESLSE)',
    shipmentMode: '0',
    bookingRef: '',
    blAwbNo: '',
    commercialInvoiceNo: '',
    packingListNo: '',
    certOfOriginNo: '',
    insurancePolicyNo: '',
    portOfLoading: '',
    portOfDischarge: 'Djibouti / Bole Cargo',
    partialShipment: false,
    shipmentSequence: '1',
    currencyCode: req.currencyCode || 'USD',
    freightCostFcy: '0',
    insuranceCostFcy: '0',
    etd: '',
    eta: '',
    ata: '',
    status: '2',
    delayNote: '',
  })
  const [custForm, setCustForm] = useState({
    shipmentNo: String(detail.shipments[0]?.shipmentNo ?? ''),
    declarationNo: '',
    clearingAgent: '',
    customsValuationLcy: '0',
    importDutyLcy: '0',
    exciseSurtaxLcy: '0',
    customsVatLcy: '0',
    withholdingTaxLcy: '0',
    portHandlingLcy: '0',
    demurrageLcy: '0',
    receiptNo: '',
    cleared: true,
  })

  // GRN & Inspection form
  const [grnForm, setGrnForm] = useState({
    shipmentNo: String(detail.shipments[0]?.shipmentNo ?? ''),
    grnNo: '',
    receivingLocation: 'MAIN',
    itemNo: String(detail.lines[0]?.itemNo ?? ''),
    description: String(detail.lines[0]?.description ?? req.description),
    orderedQty: String(detail.lines[0]?.quantity ?? 1),
    receivedQty: String(detail.lines[0]?.quantity ?? 1),
    acceptedQty: String(detail.lines[0]?.quantity ?? 1),
    rejectedQty: '0',
    batchNo: '',
    serialNo: '',
    expiryDate: '',
    packagingVerified: true,
    techSpecCompliant: true,
    pharmaMedVerified: true,
    inspectionStatus: '1',
    discrepancyNotes: '',
  })

  // Finance 3-way match, Landed cost, Payment
  const poAmtFcy = Number(detail.purchaseOrders[0]?.amountFcy ?? req.estimatedTotalFcy ?? 0)
  const [invForm, setInvForm] = useState({
    shipmentNo: String(detail.shipments[0]?.shipmentNo ?? ''),
    vendorInvoiceNo: '',
    poAmountFcy: String(poAmtFcy),
    grnAmountFcy: String(poAmtFcy),
    invoiceAmountFcy: String(poAmtFcy),
    qtyVariance: '0',
    discrepancyNotes: '',
  })
  const [costForm, setCostForm] = useState({
    costType: '0',
    allocationMethod: '0',
    amountLcy: '0',
    description: '',
  })
  const [payForm, setPayForm] = useState({
    paymentStage: '2',
    paymentMethod: '0',
    bankAccountNo: '',
    bankTransactionRef: '',
    paymentExchangeRate: String(req.exchangeRate || 1),
    amountFcy: String(poAmtFcy),
    bankChargesLcy: '0',
    notes: '',
  })

  // Claim & Warranty
  const [claimForm, setClaimForm] = useState({
    recordKind: '0',
    itemNo: String(detail.lines[0]?.itemNo ?? ''),
    serialBatchNo: '',
    claimType: '0',
    claimAmountFcy: '0',
    debitCreditNoteNo: '',
    replacementRef: '',
    warrantyStartDate: '',
    warrantyEndDate: '',
    installationDate: '',
    commissionedBy: '',
    trainingCompleted: false,
    afterSalesScore: '5',
    status: '0',
    notes: '',
  })

  const [attDesc, setAttDesc] = useState('')
  const [attBusy, setAttBusy] = useState(false)
  const viewer = useAttachmentViewer((att: Attachment) => fetchForeignAttachmentBlob(req.no, att))

  const runWithCommentCheck = async (
    actionCode: string,
    commentRequired?: boolean,
    label?: string,
    extraPayload?: Record<string, unknown>,
  ) => {
    if (actionCode === 'DELETE_FPR') {
      const yes = await confirm({
        title: 'Delete Draft Foreign Purchase Request',
        message: `Permanently delete ${req.no}? This cannot be undone.`,
        confirmLabel: 'Delete Draft',
        cancelLabel: 'Keep',
        tone: 'danger',
      })
      if (!yes) return
      await onAction('DELETE_FPR', {}, '')
      return
    }
    const payload =
      actionCode === 'VERIFY_BUDGET_FINANCE'
        ? { budgetAvailableLcy: Number(budgetAvailable || 0), ...(extraPayload ?? {}) }
        : { ...(extraPayload ?? {}) }
    const commentOptionalActions = new Set([
      'APPROVE_OPS',
      'VERIFY_BUDGET_FINANCE',
      'APPROVE_FAD',
      'APPROVE_PO_FINANCE',
      'APPROVE_PO_FAD',
      'APPROVE_PO_CEO',
      'CLOSE_FPR',
    ])
    const needsPopup = Boolean(commentRequired) || commentOptionalActions.has(actionCode)
    if (needsPopup && !actionComment.trim()) {
      setDialogComment('')
      setPendingCommentAction({
        actionCode,
        title: label || actionCode.replace(/_/g, ' '),
        label:
          actionCode.includes('REJECT') || actionCode.includes('CANCEL') || actionCode.includes('RETURN')
            ? 'Reason / Comment'
            : commentRequired
              ? 'Comment / Justification'
              : 'Comment (optional)',
        required: Boolean(commentRequired),
        payload,
        danger: actionCode.includes('REJECT') || actionCode.includes('CANCEL') || actionCode.includes('RETURN'),
      })
      return
    }
    await onAction(actionCode, payload, actionComment)
    setActionComment('')
  }

  const handleUploadAtt = async (file: File | undefined) => {
    if (!file) return
    setAttBusy(true)
    try {
      const contentBase64 = await readFileAsBase64(file)
      await uploadForeignAttachment(req.no, {
        fileName: file.name,
        contentBase64,
        description: attDesc.trim() || file.name,
      })
      setAttDesc('')
      toast.success(`Attached "${file.name}".`)
      onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Attachment upload failed', 'Attachments')
    } finally {
      setAttBusy(false)
    }
  }

  const handleDeleteAtt = async (att: Attachment) => {
    setAttBusy(true)
    try {
      await deleteForeignAttachment(req.no, att.id)
      toast.success(`Removed "${att.fileName}".`)
      onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete attachment', 'Attachments')
    } finally {
      setAttBusy(false)
    }
  }

  const forwarderVendors = vendors.filter((v) => String(v.vendorGroup).toLowerCase().includes('forwarder'))
  const clearingVendors = vendors.filter((v) => String(v.vendorGroup).toLowerCase().includes('clearing'))
  const isTechOnly = Boolean(detail.isTechnicalOnly)

  const SUB_TABS: Array<{ id: SubTab; label: string }> = [
    { id: 'overview', label: '1. FPR, Lines & Docs' },
    { id: 'rfq', label: '2. RFQ & Evaluation' },
    ...(!isTechOnly ? [{ id: 'po' as SubTab, label: '3. Import PO & FX' }] : []),
    { id: 'lc_permits', label: '4. LC & Import Permits' },
    { id: 'logistics', label: '5. Shipments & Customs' },
    { id: 'grn', label: '6. GRN & Tech QA' },
    ...(!isTechOnly ? [{ id: 'finance' as SubTab, label: '7. 3-Way Match, Landed Cost & Pay' }] : []),
    { id: 'claims_audit', label: '8. Claims, Warranty & Audit' },
  ]

  return (
    <div className="space-y-4">
      <LprCommentDialog
        open={pendingCommentAction !== null}
        title={pendingCommentAction?.title ?? ''}
        documentNo={req.no}
        label={pendingCommentAction?.label ?? 'Comment / Reason'}
        required={pendingCommentAction?.required ?? true}
        value={dialogComment}
        busy={busy}
        danger={Boolean(pendingCommentAction?.danger)}
        onChange={setDialogComment}
        onCancel={() => {
          setPendingCommentAction(null)
          setDialogComment('')
        }}
        onConfirm={() => {
          if (!pendingCommentAction) return
          if (pendingCommentAction.required && !dialogComment.trim()) return
          const target = pendingCommentAction
          const comment = dialogComment.trim()
          setPendingCommentAction(null)
          setDialogComment('')
          void onAction(target.actionCode, target.payload ?? {}, comment)
        }}
      />
      {viewer.viewed ? (
        <AttachmentViewer
          fileName={viewer.viewed.attachment.fileName}
          fileType={viewer.viewed.attachment.fileType}
          blob={viewer.viewed.blob}
          loading={viewer.viewed.loading}
          error={viewer.viewed.error}
          onClose={viewer.close}
          onDownload={() => void downloadForeignAttachment(req.no, viewer.viewed!.attachment)}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={onBack}>
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Foreign Purchase List
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={req.closed ? 'green' : req.status.toLowerCase().includes('reject') || req.status.toLowerCase().includes('cancel') ? 'red' : 'blue'}>
            {req.status}
          </Badge>
          {req.closed ? (
            <Badge variant="green">
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Closed & Reconciled
            </Badge>
          ) : null}
        </div>
      </div>

      <ForeignProcessBanner alerts={[]} stage={foreignProcStage(req)} />

      <PortalFormCard title={`${req.no} — ${req.description}`} allowOverflow>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            <strong>{req.currencyCode} {fmt(req.estimatedTotalFcy)}</strong> (ETB {fmt(req.estimatedTotalLcy)})
            {req.linkedLocalPrNo ? ` · Local PR: ${req.linkedLocalPrNo}` : ''}
            {req.linkedStoreReqNo ? ` · Store Req: ${req.linkedStoreReqNo}` : ''}
            {req.createdPoNo ? ` · Foreign PO: ${req.createdPoNo}` : ''}
            {req.activeStageNote ? ` · ${req.activeStageNote}` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={actionComment}
              onChange={(e) => setActionComment(e.target.value)}
              placeholder="Approval / return / selection comment…"
              className="w-64"
            />
            {(detail.allowedActions ?? [])
              .filter((a) => ['SUBMIT_FPR', 'APPROVE_OPS', 'VERIFY_BUDGET_FINANCE', 'APPROVE_FAD', 'RETURN_FPR', 'REJECT_FPR', 'CANCEL_FPR', 'DELETE_FPR', 'ISSUE_RFQ', 'CLOSE_FPR'].includes(a.actionCode))
              .map((act) => (
                <Button
                  key={act.actionCode}
                  type="button"
                  size="sm"
                  className="rounded-full"
                  variant={
                    act.actionCode === 'DELETE_FPR'
                      ? 'destructive'
                      : act.actionCode.includes('REJECT') || act.actionCode.includes('RETURN') || act.actionCode === 'CANCEL_FPR'
                        ? 'outline'
                        : 'default'
                  }
                  disabled={busy}
                  onClick={() => void runWithCommentCheck(act.actionCode, act.commentRequired, act.label)}
                >
                  {act.label}
                </Button>
              ))}
          </div>
        </div>
      </PortalFormCard>

      <div className="flex flex-wrap gap-1.5 pb-1">
        {SUB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              subTab === t.id
                ? 'bg-[var(--portal-navy)] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="p-4 lg:col-span-8 space-y-4">
            <div className="grid gap-2 text-xs sm:grid-cols-3">
              <div><span className="text-slate-500">Requester:</span> <strong>{req.requesterName || req.requesterUserId}</strong></div>
              <div><span className="text-slate-500">Priority:</span> <strong>{req.priority}</strong></div>
              <div><span className="text-slate-500">Budget Type:</span> <strong>{req.budgetType} {req.projectNo ? `(${req.projectNo})` : ''}</strong></div>
              <div><span className="text-slate-500">Currency / Rate:</span> <strong>{req.currencyCode} @ {req.exchangeRate}</strong></div>
              <div><span className="text-slate-500">Budget Verified:</span> <strong>{req.budgetVerified ? 'Yes' : 'Pending'}</strong></div>
              <div><span className="text-slate-500">Required Delivery:</span> <strong>{req.requiredDeliveryDate || '—'}</strong></div>
            </div>
            <div className="rounded bg-slate-50 p-2.5 text-xs">
              <p><strong>Import Justification:</strong> {req.importJustification || '—'}</p>
              {req.technicalSpecSummary ? <p className="mt-1"><strong>Technical Summary:</strong> {req.technicalSpecSummary}</p> : null}
              {req.returnRejectReason ? <p className="mt-1 text-rose-700"><strong>Return / Reject Reason:</strong> {req.returnRejectReason}</p> : null}
            </div>

            {req.status === 'Pending Finance Review' ? (
              <div className="flex flex-wrap items-end gap-2 rounded border border-teal-200 bg-teal-50/40 p-3">
                <div>
                  <Label className="text-xs">Verified Available Budget (ETB)</Label>
                  <Input
                    type="number"
                    value={budgetAvailable}
                    onChange={(e) => setBudgetAvailable(e.target.value)}
                    className="h-8 w-48"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void runWithCommentCheck('VERIFY_BUDGET_FINANCE', false, 'Verify Budget & Approve (Finance)')}
                >
                  Verify Budget & Approve (Finance)
                </Button>
              </div>
            ) : null}

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                Import Lines & Landed Unit Cost ({detail.lines.length})
              </h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description & Spec</TableHead>
                    <TableHead>HS / Origin</TableHead>
                    <TableHead>Qty / UOM</TableHead>
                    <TableHead>Est. FCY</TableHead>
                    <TableHead>Landed ETB</TableHead>
                    <TableHead>Final Unit ETB</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.lines.map((l) => (
                    <TableRow key={String(l.lineNo)}>
                      <TableCell>
                        <div className="font-medium text-slate-900">{String(l.description ?? '')}</div>
                        <div className="text-xs text-slate-500">{String(l.itemType ?? '')} {l.technicalSpec ? `· ${String(l.technicalSpec)}` : ''}</div>
                      </TableCell>
                      <TableCell>{String(l.hsCode || '—')} / {String(l.countryOfOrigin || '—')}</TableCell>
                      <TableCell>{String(l.quantity ?? 0)} {String(l.unitOfMeasure ?? '')}</TableCell>
                      <TableCell className="tabular-nums">{fmt(l.estimatedAmountFcy)}</TableCell>
                      <TableCell className="tabular-nums">{fmt(l.allocatedLandedLcy)}</TableCell>
                      <TableCell className="font-semibold tabular-nums">{fmt(l.finalUnitLandedLcy)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {['Draft', 'Returned', 'Returned for Revision'].includes(req.status) ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-800">Add Import Line Item</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Select
                    value={lineForm.itemType}
                    onChange={(e) => setLineForm({ ...lineForm, itemType: e.target.value })}
                    options={[
                      { value: '0', label: 'Item' },
                      { value: '1', label: 'Fixed Asset' },
                      { value: '2', label: 'Service' },
                      { value: '3', label: 'Medical / Pharma' },
                    ]}
                  />
                  <Input placeholder="Item / Equipment Name *" value={lineForm.description} onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })} />
                  <Input placeholder="HS Code" value={lineForm.hsCode} onChange={(e) => setLineForm({ ...lineForm, hsCode: e.target.value })} />
                  <Input placeholder="Origin (e.g. DE)" value={lineForm.countryOfOrigin} onChange={(e) => setLineForm({ ...lineForm, countryOfOrigin: e.target.value })} />
                  <Input placeholder="UOM (PCS/SET)" value={lineForm.unitOfMeasure} onChange={(e) => setLineForm({ ...lineForm, unitOfMeasure: e.target.value })} />
                  <Input type="number" placeholder="Qty" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} />
                  <Input type="number" placeholder="Est. Unit FCY" value={lineForm.estimatedUnitCostFcy} onChange={(e) => setLineForm({ ...lineForm, estimatedUnitCostFcy: e.target.value })} />
                  <Input placeholder="Technical Spec" value={lineForm.technicalSpec} onChange={(e) => setLineForm({ ...lineForm, technicalSpec: e.target.value })} />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || !lineForm.description.trim()}
                  onClick={() =>
                    void onAction('ADD_LINE', {
                      ...lineForm,
                      itemType: Number(lineForm.itemType),
                      quantity: Number(lineForm.quantity || 1),
                      estimatedUnitCostFcy: Number(lineForm.estimatedUnitCostFcy || 0),
                    })
                  }
                >
                  Add Line to FPR
                </Button>
              </div>
            ) : null}
          </Card>

          <Card className="p-4 lg:col-span-4 space-y-3">
            <div className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-teal-700" />
              <h4 className="text-sm font-semibold text-slate-900">Supporting Documents</h4>
            </div>
            <div className="space-y-2">
              <Input
                value={attDesc}
                onChange={(e) => setAttDesc(e.target.value)}
                placeholder="Document description (Proforma, Spec, EFDA…)"
                className="h-8 text-xs"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-teal-600 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100">
                <Upload className="h-3.5 w-3.5" />
                {attBusy ? 'Uploading…' : 'Attach Document'}
                <input
                  type="file"
                  className="sr-only"
                  disabled={attBusy}
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    void handleUploadAtt(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
            {detail.attachments.length === 0 ? (
              <p className="text-xs text-slate-500">No documents attached in Business Central yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded border border-slate-200 text-xs">
                {detail.attachments.map((att) => {
                  const meta = [
                    att.description && att.description !== att.fileName ? att.description : '',
                    att.attachedBy ? `By ${att.attachedBy}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                  return (
                    <li key={att.id} className="flex items-center justify-between gap-2 px-2.5 py-2">
                      <div className="min-w-0">
                        <button type="button" onClick={() => void viewer.view(att)} className="block max-w-full truncate text-left font-medium text-teal-800 hover:underline">
                          {att.fileName}
                        </button>
                        {meta ? <p className="truncate text-[11px] text-slate-500">{meta}</p> : null}
                      </div>
                      <Button type="button" size="sm" variant="ghost" onClick={() => void handleDeleteAtt(att)} className="shrink-0 text-rose-600">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {subTab === 'rfq' ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="p-4 lg:col-span-5 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">Register Foreign Quote / Proforma Invoice</h4>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Vendor No. *</Label>
                <Input value={quoteForm.vendorNo} onChange={(e) => setQuoteForm({ ...quoteForm, vendorNo: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <Label className="text-xs">Vendor Name</Label>
                <Input value={quoteForm.vendorName} onChange={(e) => setQuoteForm({ ...quoteForm, vendorName: e.target.value })} placeholder="Auto from profile if blank" />
              </div>
              <div>
                <Label className="text-xs">Proforma Invoice No.</Label>
                <Input value={quoteForm.proformaInvoiceNo} onChange={(e) => setQuoteForm({ ...quoteForm, proformaInvoiceNo: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Incoterms</Label>
                <Select
                  value={quoteForm.incoterms}
                  onChange={(e) => setQuoteForm({ ...quoteForm, incoterms: e.target.value })}
                  options={[
                    { value: '1', label: 'EXW' },
                    { value: '4', label: 'FOB' },
                    { value: '5', label: 'CFR' },
                    { value: '6', label: 'CIF' },
                    { value: '8', label: 'CIP' },
                    { value: '11', label: 'DDP' },
                  ]}
                />
              </div>
              <div>
                <Label className="text-xs">FOB / Goods (FCY)</Label>
                <Input type="number" value={quoteForm.fobAmountFcy} onChange={(e) => setQuoteForm({ ...quoteForm, fobAmountFcy: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Freight (FCY)</Label>
                <Input type="number" value={quoteForm.freightAmountFcy} onChange={(e) => setQuoteForm({ ...quoteForm, freightAmountFcy: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Insurance (FCY)</Label>
                <Input type="number" value={quoteForm.insuranceAmountFcy} onChange={(e) => setQuoteForm({ ...quoteForm, insuranceAmountFcy: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Lead Time (Days)</Label>
                <Input type="number" value={quoteForm.leadTimeDays} onChange={(e) => setQuoteForm({ ...quoteForm, leadTimeDays: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Tech Score (0–100)</Label>
                <Input type="number" value={quoteForm.technicalScore} onChange={(e) => setQuoteForm({ ...quoteForm, technicalScore: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Commercial Score (0–100)</Label>
                <Input type="number" value={quoteForm.commercialScore} onChange={(e) => setQuoteForm({ ...quoteForm, commercialScore: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={quoteForm.technicalCompliant} onChange={(e) => setQuoteForm({ ...quoteForm, technicalCompliant: e.target.checked })} />
              <span>Passes Technical Specification & Regulatory Compliance</span>
            </label>
            <Input placeholder="Negotiation History / Notes" value={quoteForm.negotiationHistory} onChange={(e) => setQuoteForm({ ...quoteForm, negotiationHistory: e.target.value })} />
            <Button
              type="button"
              size="sm"
              disabled={busy || !quoteForm.vendorNo.trim()}
              onClick={() =>
                void onAction('UPSERT_QUOTE', {
                  ...quoteForm,
                  incoterms: Number(quoteForm.incoterms),
                  paymentMethod: Number(quoteForm.paymentMethod),
                  exchangeRate: Number(quoteForm.exchangeRate || 1),
                  fobAmountFcy: Number(quoteForm.fobAmountFcy || 0),
                  freightAmountFcy: Number(quoteForm.freightAmountFcy || 0),
                  insuranceAmountFcy: Number(quoteForm.insuranceAmountFcy || 0),
                  leadTimeDays: Number(quoteForm.leadTimeDays || 0),
                  warrantyMonths: Number(quoteForm.warrantyMonths || 0),
                  technicalScore: Number(quoteForm.technicalScore || 0),
                  commercialScore: Number(quoteForm.commercialScore || 0),
                })
              }
            >
              Register Quote & Evaluation
            </Button>
          </Card>

          <Card className="p-4 lg:col-span-7 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">Quotation Comparison & Evaluation Matrix ({detail.quotes.length})</h4>
            {detail.quotes.length === 0 ? (
              <p className="text-xs text-slate-500">Issue RFQ and register foreign vendor quotes / proforma invoices.</p>
            ) : (
              <div className="space-y-2">
                {detail.quotes.map((q) => (
                  <div key={String(q.entryNo)} className={`rounded-lg border p-3 text-xs ${q.selectedWinner ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900">{String(q.vendorName)}</span> ({String(q.vendorNo)}) · Proforma: {String(q.proformaInvoiceNo || '—')}
                        <p className="text-slate-600">
                          {q.commercialRedacted ? (
                            <span className="italic text-amber-700">Commercial pricing restricted (Technical evaluation view)</span>
                          ) : (
                            <>
                              {String(q.currencyCode)} {fmt(q.totalAmountFcy)} ({String(q.incoterms)}) ·{' '}
                            </>
                          )}
                          Lead: {String(q.leadTimeDays)}d · Weighted Score: <strong>{String(q.totalWeightedScore)}</strong> · {q.technicalCompliant ? 'Tech Compliant' : 'Non-Compliant'}
                        </p>
                      </div>
                      {q.selectedWinner ? (
                        <span className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white">Selected Winner</span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            void runWithCommentCheck(
                              'SELECT_WINNER',
                              true,
                              `Select Winner (${String(q.vendorName)})`,
                              { quoteEntryNo: Number(q.entryNo) },
                            )
                          }}
                        >
                          Select Winner
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {subTab === 'po' ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="p-4 lg:col-span-6 space-y-3">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-teal-700" />
              <h4 className="text-sm font-semibold text-slate-900">Import Purchase Order & Finance FX Commitment</h4>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Payment Method</Label>
                <Select
                  value={poForm.paymentMethod}
                  onChange={(e) => setPoForm({ ...poForm, paymentMethod: e.target.value })}
                  options={[
                    { value: '0', label: 'Letter of Credit (LC)' },
                    { value: '1', label: 'Telegraphic Transfer (TT)' },
                    { value: '2', label: 'Advance Payment' },
                    { value: '3', label: 'Cash Against Documents (CAD)' },
                  ]}
                />
              </div>
              <div>
                <Label className="text-xs">Delivery Port</Label>
                <Input value={poForm.deliveryPort} onChange={(e) => setPoForm({ ...poForm, deliveryPort: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Payment Terms</Label>
                <Input value={poForm.paymentTerms} onChange={(e) => setPoForm({ ...poForm, paymentTerms: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Freight Terms</Label>
                <Input value={poForm.freightTerms} onChange={(e) => setPoForm({ ...poForm, freightTerms: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Insurance Terms</Label>
                <Input value={poForm.insuranceTerms} onChange={(e) => setPoForm({ ...poForm, insuranceTerms: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Warranty (Months)</Label>
                <Input type="number" value={poForm.warrantyMonths} onChange={(e) => setPoForm({ ...poForm, warrantyMonths: e.target.value })} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={busy || Boolean(req.createdPoNo)}
                onClick={() => void onAction('CREATE_PO', { ...poForm, paymentMethod: Number(poForm.paymentMethod), warrantyMonths: Number(poForm.warrantyMonths || 12) })}
              >
                Create Import PO (BC Linked)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || !req.createdPoNo}
                onClick={() =>
                  void runWithCommentCheck('APPROVE_PO_FINANCE', false, 'Finance Verify & Commit FX', {
                    fxCommitmentRef: poForm.fxCommitmentRef,
                  })
                }
              >
                Finance Verify & Commit FX
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy || !req.createdPoNo}
                onClick={() => void runWithCommentCheck('APPROVE_PO_FAD', false, 'FAD Approve Import PO')}
              >
                FAD Approve Import PO
              </Button>
              {req.highValueEscalated || (detail.allowedActions ?? []).some((a) => a.actionCode === 'APPROVE_PO_CEO') ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy || !req.createdPoNo || Boolean(req.ceoApprovedBy)}
                  onClick={() => void runWithCommentCheck('APPROVE_PO_CEO', false, 'CEO Approve High-Value PO')}
                >
                  CEO Approve High-Value PO
                </Button>
              ) : null}
            </div>
            {req.createdPoNo ? (
              <div className="flex items-end gap-2 border-t pt-3">
                <div className="flex-1">
                  <Label className="text-xs">Amend PO Amount FCY (optional)</Label>
                  <Input type="number" value={poForm.amendAmountFcy} onChange={(e) => setPoForm({ ...poForm, amendAmountFcy: e.target.value })} placeholder="New amount FCY" />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    void runWithCommentCheck(
                      'AMEND_PO',
                      true,
                      'Amend Import Purchase Order',
                      { amountFcy: Number(poForm.amendAmountFcy || 0) },
                    )
                  }}
                >
                  Amend PO
                </Button>
              </div>
            ) : null}
          </Card>
          <Card className="p-4 lg:col-span-6 space-y-2 text-xs">
            <h4 className="text-sm font-semibold text-slate-900">Import PO Summary ({detail.purchaseOrders.length})</h4>
            {detail.purchaseOrders.map((po) => (
              <div key={String(po.poNo)} className="rounded border border-slate-200 p-3 space-y-1">
                <p className="font-semibold text-slate-900">{String(po.poNo)} {po.bcPurchaseOrderNo ? `(BC Order: ${String(po.bcPurchaseOrderNo)})` : ''}</p>
                <p>Vendor: {String(po.vendorName)} · {String(po.currencyCode)} {fmt(po.amountFcy)} (ETB {fmt(po.amountLcy)})</p>
                <p>Incoterms: {String(po.incoterms)} · Port: {String(po.deliveryPort)} · Payment: {String(po.paymentMethod)}</p>
                <p>
                  Finance FX Committed: <strong>{po.financeChecked ? `Yes (${String(po.fxCommitmentRef)})` : 'No'}</strong> · FAD Approved: <strong>{po.fadApproved ? 'Yes' : 'No'}</strong> · Amendments: {String(po.amendmentNo ?? 0)}
                  {req.highValueEscalated ? (
                    <> · CEO Approval: <strong>{req.ceoApprovedBy ? `Approved (${req.ceoApprovedBy})` : 'Pending'}</strong></>
                  ) : null}
                </p>
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {subTab === 'lc_permits' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-700" />
              <h4 className="text-sm font-semibold text-slate-900">Letter of Credit (LC) & Bank Guarantee</h4>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select value={lcForm.instrumentType} onChange={(e) => setLcForm({ ...lcForm, instrumentType: e.target.value })} options={[{ value: '0', label: 'Letter of Credit (LC)' }, { value: '1', label: 'Bank Guarantee' }, { value: '2', label: 'Standby LC' }]} />
              <Input placeholder="LC / BG No. *" value={lcForm.lcNo} onChange={(e) => setLcForm({ ...lcForm, lcNo: e.target.value })} />
              <Input placeholder="Issuing Bank" value={lcForm.issuingBank} onChange={(e) => setLcForm({ ...lcForm, issuingBank: e.target.value })} />
              <Input type="number" placeholder="Amount FCY" value={lcForm.amountFcy} onChange={(e) => setLcForm({ ...lcForm, amountFcy: e.target.value })} />
              <div><Label className="text-[11px]">Issue Date</Label><Input type="date" value={lcForm.issueDate} onChange={(e) => setLcForm({ ...lcForm, issueDate: e.target.value })} /></div>
              <div><Label className="text-[11px]">Expiry Date</Label><Input type="date" value={lcForm.expiryDate} onChange={(e) => setLcForm({ ...lcForm, expiryDate: e.target.value })} /></div>
              <Input type="number" placeholder="Bank Charges (ETB)" value={lcForm.bankChargesLcy} onChange={(e) => setLcForm({ ...lcForm, bankChargesLcy: e.target.value })} />
              <Select value={lcForm.status} onChange={(e) => setLcForm({ ...lcForm, status: e.target.value })} options={[{ value: '1', label: 'Submitted' }, { value: '2', label: 'Opened / Active' }, { value: '3', label: 'Amended / Extended' }]} />
            </div>
            <Button type="button" size="sm" disabled={busy || !lcForm.lcNo.trim()} onClick={() => void onAction('UPSERT_LC', { ...lcForm, instrumentType: Number(lcForm.instrumentType), status: Number(lcForm.status), amountFcy: Number(lcForm.amountFcy || 0), bankChargesLcy: Number(lcForm.bankChargesLcy || 0) })}>
              Save LC / Bank Guarantee
            </Button>
            {detail.lcs.map((lc) => (
              <div key={String(lc.entryNo)} className="rounded border border-slate-200 p-2 text-xs">
                <strong>{String(lc.lcNo)}</strong> ({String(lc.instrumentType)}) · {String(lc.issuingBank)} · {String(lc.currencyCode)} {fmt(lc.amountFcy)} · Exp: {String(lc.expiryDate || '—')} · <strong>{String(lc.status)}</strong>
              </div>
            ))}
          </Card>

          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-teal-700" />
              <h4 className="text-sm font-semibold text-slate-900">Import Permits & Regulatory Compliance (EFDA / NBE)</h4>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select value={permitForm.permitType} onChange={(e) => setPermitForm({ ...permitForm, permitType: e.target.value })} options={[{ value: '0', label: 'Import Permit' }, { value: '1', label: 'EFDA Medical Reg.' }, { value: '2', label: 'Pharma Import Approval' }, { value: '3', label: 'Standards Cert.' }, { value: '4', label: 'Duty Exemption' }]} />
              <Input placeholder="Permit / License No. *" value={permitForm.permitNo} onChange={(e) => setPermitForm({ ...permitForm, permitNo: e.target.value })} />
              <Input placeholder="Authority (EFDA / NBE)" value={permitForm.issuingAuthority} onChange={(e) => setPermitForm({ ...permitForm, issuingAuthority: e.target.value })} />
              <Input placeholder="Product / Pharma Reg. No." value={permitForm.productRegNo} onChange={(e) => setPermitForm({ ...permitForm, productRegNo: e.target.value })} />
              <div><Label className="text-[11px]">Issue Date</Label><Input type="date" value={permitForm.issueDate} onChange={(e) => setPermitForm({ ...permitForm, issueDate: e.target.value })} /></div>
              <div><Label className="text-[11px]">Expiry Date</Label><Input type="date" value={permitForm.expiryDate} onChange={(e) => setPermitForm({ ...permitForm, expiryDate: e.target.value })} /></div>
            </div>
            <Button type="button" size="sm" disabled={busy || !permitForm.permitNo.trim()} onClick={() => void onAction('UPSERT_PERMIT', { ...permitForm, permitType: Number(permitForm.permitType), status: Number(permitForm.status) })}>
              Save Import Permit
            </Button>
            {detail.permits.map((p) => (
              <div key={String(p.entryNo)} className="rounded border border-slate-200 p-2 text-xs">
                <strong>{String(p.permitNo)}</strong> ({String(p.permitType)}) · {String(p.issuingAuthority)} · Exp: {String(p.expiryDate || '—')} · <strong>{String(p.status)}</strong>
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {subTab === 'logistics' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Ship className="h-4 w-4 text-teal-700" />
              <h4 className="text-sm font-semibold text-slate-900">Freight Forwarder & Shipment Tracking</h4>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {forwarderVendors.length > 0 ? (
                <Select
                  value={forwarderVendors.some((v) => v.vendorName === shpForm.forwarderName) ? shpForm.forwarderName : ''}
                  onChange={(e) => {
                    if (e.target.value) setShpForm({ ...shpForm, forwarderName: e.target.value })
                  }}
                  options={[
                    { value: '', label: '-- Pick Forwarder from Directory --' },
                    ...forwarderVendors.map((v) => ({ value: v.vendorName, label: `${v.vendorName} (${v.vendorNo})` })),
                  ]}
                />
              ) : null}
              <Input placeholder="Freight Forwarder *" value={shpForm.forwarderName} onChange={(e) => setShpForm({ ...shpForm, forwarderName: e.target.value })} />
              <Select value={shpForm.shipmentMode} onChange={(e) => setShpForm({ ...shpForm, shipmentMode: e.target.value })} options={[{ value: '0', label: 'Sea Freight' }, { value: '1', label: 'Air Freight' }, { value: '2', label: 'Land / Djibouti' }, { value: '3', label: 'Courier' }]} />
              <Input placeholder="BL / AWB No." value={shpForm.blAwbNo} onChange={(e) => setShpForm({ ...shpForm, blAwbNo: e.target.value })} />
              <Input placeholder="Commercial Inv. No." value={shpForm.commercialInvoiceNo} onChange={(e) => setShpForm({ ...shpForm, commercialInvoiceNo: e.target.value })} />
              <Input placeholder="Packing List No." value={shpForm.packingListNo} onChange={(e) => setShpForm({ ...shpForm, packingListNo: e.target.value })} />
              <Input placeholder="Cert. of Origin No." value={shpForm.certOfOriginNo} onChange={(e) => setShpForm({ ...shpForm, certOfOriginNo: e.target.value })} />
              <Input placeholder="Port of Loading" value={shpForm.portOfLoading} onChange={(e) => setShpForm({ ...shpForm, portOfLoading: e.target.value })} />
              <Input placeholder="Port of Discharge" value={shpForm.portOfDischarge} onChange={(e) => setShpForm({ ...shpForm, portOfDischarge: e.target.value })} />
              <div><Label className="text-[11px]">Freight Cost ({shpForm.currencyCode})</Label><Input type="number" value={shpForm.freightCostFcy} onChange={(e) => setShpForm({ ...shpForm, freightCostFcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">Insurance Cost ({shpForm.currencyCode})</Label><Input type="number" value={shpForm.insuranceCostFcy} onChange={(e) => setShpForm({ ...shpForm, insuranceCostFcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">ETA</Label><Input type="date" value={shpForm.eta} onChange={(e) => setShpForm({ ...shpForm, eta: e.target.value })} /></div>
              <Select value={shpForm.status} onChange={(e) => setShpForm({ ...shpForm, status: e.target.value })} options={[{ value: '0', label: 'Booked' }, { value: '2', label: 'In Transit' }, { value: '3', label: 'Arrived at Port' }, { value: '6', label: 'Delivered' }, { value: '7', label: 'Delayed / Exception' }]} />
            </div>
            <Input placeholder="Delay / Exception Note (if any)" value={shpForm.delayNote} onChange={(e) => setShpForm({ ...shpForm, delayNote: e.target.value })} />
            <Button type="button" size="sm" disabled={busy || !shpForm.forwarderName.trim()} onClick={() => void onAction('UPSERT_SHIPMENT', { ...shpForm, shipmentMode: Number(shpForm.shipmentMode), status: Number(shpForm.status), shipmentSequence: Number(shpForm.shipmentSequence || 1), freightCostFcy: Number(shpForm.freightCostFcy || 0), insuranceCostFcy: Number(shpForm.insuranceCostFcy || 0) })}>
              Save Shipment Record
            </Button>
            {detail.shipments.map((s) => (
              <div key={String(s.shipmentNo)} className="rounded border border-slate-200 p-2 text-xs">
                <strong>{String(s.shipmentNo)}</strong> · {String(s.forwarderName)} ({String(s.shipmentMode)}) · BL/AWB: {String(s.blAwbNo || '—')}
                {Number(s.freightCostFcy ?? 0) > 0 || Number(s.insuranceCostFcy ?? 0) > 0
                  ? ` · Freight: ${fmt(s.freightCostFcy)} · Ins: ${fmt(s.insuranceCostFcy)}`
                  : ''} · <strong>{String(s.status)}</strong>
              </div>
            ))}
          </Card>

          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Plane className="h-4 w-4 text-teal-700" />
              <h4 className="text-sm font-semibold text-slate-900">Customs Clearance & Import Duty / Tax</h4>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Declaration No. *" value={custForm.declarationNo} onChange={(e) => setCustForm({ ...custForm, declarationNo: e.target.value })} />
              {clearingVendors.length > 0 ? (
                <Select
                  value={clearingVendors.some((v) => v.vendorName === custForm.clearingAgent) ? custForm.clearingAgent : ''}
                  onChange={(e) => {
                    if (e.target.value) setCustForm({ ...custForm, clearingAgent: e.target.value })
                  }}
                  options={[
                    { value: '', label: '-- Pick Clearing Agent --' },
                    ...clearingVendors.map((v) => ({ value: v.vendorName, label: `${v.vendorName} (${v.vendorNo})` })),
                  ]}
                />
              ) : null}
              <Input placeholder="Clearing Agent / Broker" value={custForm.clearingAgent} onChange={(e) => setCustForm({ ...custForm, clearingAgent: e.target.value })} />
              <div><Label className="text-[11px]">Import Duty (ETB)</Label><Input type="number" value={custForm.importDutyLcy} onChange={(e) => setCustForm({ ...custForm, importDutyLcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">Import VAT (ETB)</Label><Input type="number" value={custForm.customsVatLcy} onChange={(e) => setCustForm({ ...custForm, customsVatLcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">Excise / Surtax (ETB)</Label><Input type="number" value={custForm.exciseSurtaxLcy} onChange={(e) => setCustForm({ ...custForm, exciseSurtaxLcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">Port & Handling (ETB)</Label><Input type="number" value={custForm.portHandlingLcy} onChange={(e) => setCustForm({ ...custForm, portHandlingLcy: e.target.value })} /></div>
              <Input placeholder="Customs Receipt No." value={custForm.receiptNo} onChange={(e) => setCustForm({ ...custForm, receiptNo: e.target.value })} />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={custForm.cleared} onChange={(e) => setCustForm({ ...custForm, cleared: e.target.checked })} /> Customs Cleared</label>
            </div>
            <Button type="button" size="sm" disabled={busy || !custForm.declarationNo.trim()} onClick={() => void onAction('UPSERT_CUSTOMS', { ...custForm, customsValuationLcy: Number(custForm.customsValuationLcy || 0), importDutyLcy: Number(custForm.importDutyLcy || 0), exciseSurtaxLcy: Number(custForm.exciseSurtaxLcy || 0), customsVatLcy: Number(custForm.customsVatLcy || 0), withholdingTaxLcy: Number(custForm.withholdingTaxLcy || 0), portHandlingLcy: Number(custForm.portHandlingLcy || 0), demurrageLcy: Number(custForm.demurrageLcy || 0) })}>
              Save Customs Clearance
            </Button>
            {detail.customs.map((c) => (
              <div key={String(c.entryNo)} className="rounded border border-slate-200 p-2 text-xs">
                <strong>Dec #{String(c.declarationNo)}</strong> · {String(c.clearingAgent)} · Total Duty/Tax: <strong>ETB {fmt(c.totalCustomsCostLcy)}</strong> · {c.cleared ? 'Cleared' : 'Pending'}
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {subTab === 'grn' ? (
        <Card className="p-4 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">Goods Receiving (GRN) & Technical / Pharma Quality Inspection</h4>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Input placeholder="GRN No." value={grnForm.grnNo} onChange={(e) => setGrnForm({ ...grnForm, grnNo: e.target.value })} />
            <Input placeholder="Location (MAIN/AMS)" value={grnForm.receivingLocation} onChange={(e) => setGrnForm({ ...grnForm, receivingLocation: e.target.value })} />
            <Input placeholder="Item Description" value={grnForm.description} onChange={(e) => setGrnForm({ ...grnForm, description: e.target.value })} />
            <Select value={grnForm.inspectionStatus} onChange={(e) => setGrnForm({ ...grnForm, inspectionStatus: e.target.value })} options={[{ value: '1', label: 'Accepted & Passed' }, { value: '2', label: 'Partial / Conditional' }, { value: '3', label: 'Quarantined / Hold' }, { value: '4', label: 'Rejected' }]} />
            <div><Label className="text-[11px]">Received Qty</Label><Input type="number" value={grnForm.receivedQty} onChange={(e) => setGrnForm({ ...grnForm, receivedQty: e.target.value })} /></div>
            <div><Label className="text-[11px]">Accepted Qty</Label><Input type="number" value={grnForm.acceptedQty} onChange={(e) => setGrnForm({ ...grnForm, acceptedQty: e.target.value })} /></div>
            <Input placeholder="Batch / Lot No." value={grnForm.batchNo} onChange={(e) => setGrnForm({ ...grnForm, batchNo: e.target.value })} />
            <div><Label className="text-[11px]">Expiry Date</Label><Input type="date" value={grnForm.expiryDate} onChange={(e) => setGrnForm({ ...grnForm, expiryDate: e.target.value })} /></div>
          </div>
          <Button type="button" size="sm" disabled={busy} onClick={() => void onAction('RECORD_GRN_INSPECTION', { ...grnForm, orderedQty: Number(grnForm.orderedQty || 0), receivedQty: Number(grnForm.receivedQty || 0), acceptedQty: Number(grnForm.acceptedQty || 0), rejectedQty: Number(grnForm.rejectedQty || 0), inspectionStatus: Number(grnForm.inspectionStatus) })}>
            Record GRN & Inspection
          </Button>
          {detail.inspections.map((g) => (
            <div key={String(g.entryNo)} className="rounded border border-slate-200 p-2 text-xs">
              <strong>{String(g.grnNo)}</strong> · {String(g.description)} · Recv {String(g.receivedQty)} / Acc {String(g.acceptedQty)} · Batch: {String(g.batchNo || '—')} · <strong>{String(g.inspectionStatus)}</strong>
            </div>
          ))}
        </Card>
      ) : null}

      {subTab === 'finance' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-4 space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-900">1. Foreign Invoice & 3-Way Match</h4>
            <Input placeholder="Commercial Invoice No. *" value={invForm.vendorInvoiceNo} onChange={(e) => setInvForm({ ...invForm, vendorInvoiceNo: e.target.value })} />
            <div className="grid grid-cols-3 gap-1.5">
              <div><Label className="text-[11px]">PO FCY</Label><Input type="number" value={invForm.poAmountFcy} onChange={(e) => setInvForm({ ...invForm, poAmountFcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">GRN FCY</Label><Input type="number" value={invForm.grnAmountFcy} onChange={(e) => setInvForm({ ...invForm, grnAmountFcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">Inv FCY</Label><Input type="number" value={invForm.invoiceAmountFcy} onChange={(e) => setInvForm({ ...invForm, invoiceAmountFcy: e.target.value })} /></div>
            </div>
            <Button type="button" size="sm" disabled={busy || !invForm.vendorInvoiceNo.trim()} onClick={() => void onAction('RECORD_INVOICE_MATCH', { ...invForm, poAmountFcy: Number(invForm.poAmountFcy || 0), grnAmountFcy: Number(invForm.grnAmountFcy || 0), invoiceAmountFcy: Number(invForm.invoiceAmountFcy || 0), qtyVariance: Number(invForm.qtyVariance || 0) })}>
              Verify 3-Way Match
            </Button>
            {detail.invoices.map((i) => (
              <div key={String(i.entryNo)} className="rounded border p-2 text-xs">
                <strong>{String(i.vendorInvoiceNo)}</strong> · {String(i.currencyCode)} {fmt(i.invoiceAmountFcy)} · {i.threeWayMatchOk ? '3-Way Match OK' : `Variance: ${fmt(i.priceVarianceFcy)}`}
              </div>
            ))}
          </Card>

          <Card className="p-4 space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-900">2. Landed Cost Collection & Allocation</h4>
            <Select value={costForm.costType} onChange={(e) => setCostForm({ ...costForm, costType: e.target.value })} options={[{ value: '0', label: 'International Freight' }, { value: '1', label: 'Marine Insurance' }, { value: '2', label: 'Customs Duty' }, { value: '3', label: 'Import VAT' }, { value: '5', label: 'Port & Handling' }, { value: '6', label: 'Clearing Agent Fee' }, { value: '7', label: 'Bank / LC Charges' }, { value: '8', label: 'Inland Transport' }]} />
            <Select value={costForm.allocationMethod} onChange={(e) => setCostForm({ ...costForm, allocationMethod: e.target.value })} options={[{ value: '0', label: 'Allocate By Value' }, { value: '1', label: 'Allocate By Quantity' }, { value: '2', label: 'Allocate By Weight' }, { value: '3', label: 'Equal Split' }]} />
            <Input type="number" placeholder="Cost Amount (ETB)" value={costForm.amountLcy} onChange={(e) => setCostForm({ ...costForm, amountLcy: e.target.value })} />
            <Input placeholder="Cost Reference / Notes" value={costForm.description} onChange={(e) => setCostForm({ ...costForm, description: e.target.value })} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={busy || Number(costForm.amountLcy) <= 0} onClick={() => void onAction('ADD_LANDED_COST', { ...costForm, costType: Number(costForm.costType), allocationMethod: Number(costForm.allocationMethod), amountLcy: Number(costForm.amountLcy || 0) })}>
                Add Cost
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={busy || (detail.shipments.length === 0 && detail.customs.length === 0 && detail.lcs.length === 0)} onClick={() => void onAction('COLLECT_IMPORT_COSTS', {})}>
                Collect from Shipments & Customs
              </Button>
              <Button type="button" size="sm" disabled={busy || detail.landedCosts.length === 0} onClick={() => void onAction('ALLOCATE_LANDED_COST', {})}>
                Allocate to Items
              </Button>
            </div>
            {detail.landedCosts.map((c) => (
              <div key={String(c.entryNo)} className="rounded border p-2 text-xs">
                <strong>{String(c.costType)}</strong> · ETB {fmt(c.amountLcy)} ({String(c.allocationMethod)}) · {c.allocated ? 'Allocated' : 'Pending'}
              </div>
            ))}
          </Card>

          <Card className="p-4 space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-900">3. Foreign Payment & FX Gain/Loss</h4>
            <Select value={payForm.paymentStage} onChange={(e) => setPayForm({ ...payForm, paymentStage: e.target.value })} options={[{ value: '0', label: 'Advance Payment' }, { value: '1', label: 'Partial Payment' }, { value: '2', label: 'LC Settlement' }, { value: '3', label: 'Final Balance' }, { value: '4', label: 'Bank Charges' }]} />
            <Input placeholder="SWIFT / Bank Ref. *" value={payForm.bankTransactionRef} onChange={(e) => setPayForm({ ...payForm, bankTransactionRef: e.target.value })} />
            <div className="grid grid-cols-2 gap-1.5">
              <div><Label className="text-[11px]">Amount FCY</Label><Input type="number" value={payForm.amountFcy} onChange={(e) => setPayForm({ ...payForm, amountFcy: e.target.value })} /></div>
              <div><Label className="text-[11px]">Settlement Rate</Label><Input type="number" value={payForm.paymentExchangeRate} onChange={(e) => setPayForm({ ...payForm, paymentExchangeRate: e.target.value })} /></div>
            </div>
            <Button type="button" size="sm" disabled={busy || !payForm.bankTransactionRef.trim()} onClick={() => void onAction('RECORD_PAYMENT', { ...payForm, paymentStage: Number(payForm.paymentStage), paymentMethod: Number(payForm.paymentMethod), paymentExchangeRate: Number(payForm.paymentExchangeRate || 1), amountFcy: Number(payForm.amountFcy || 0), bankChargesLcy: Number(payForm.bankChargesLcy || 0) })}>
              Record FX Payment
            </Button>
            {detail.payments.map((p) => (
              <div key={String(p.entryNo)} className="rounded border p-2 text-xs">
                <strong>{String(p.bankTransactionRef)}</strong> · {String(p.currencyCode)} {fmt(p.amountFcy)} (ETB {fmt(p.amountLcy)}) · FX Gain/(Loss): <strong>ETB {fmt(p.fxGainLossLcy)}</strong>
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {subTab === 'claims_audit' ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="p-4 lg:col-span-6 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">Supplier Claims, Debit Notes, Warranty & Installation</h4>
            <div className="grid grid-cols-2 gap-2">
              <Select value={claimForm.recordKind} onChange={(e) => setClaimForm({ ...claimForm, recordKind: e.target.value })} options={[{ value: '0', label: 'Claim / Return / Debit Note' }, { value: '1', label: 'Warranty & Installation' }]} />
              <Select value={claimForm.claimType} onChange={(e) => setClaimForm({ ...claimForm, claimType: e.target.value })} options={[{ value: '0', label: 'Damaged Goods' }, { value: '1', label: 'Shortage' }, { value: '2', label: 'Non-Conforming' }, { value: '5', label: 'Debit Note' }]} />
              <Input placeholder="Debit / Credit Note No." value={claimForm.debitCreditNoteNo} onChange={(e) => setClaimForm({ ...claimForm, debitCreditNoteNo: e.target.value })} />
              <Input type="number" placeholder="Claim Amount FCY" value={claimForm.claimAmountFcy} onChange={(e) => setClaimForm({ ...claimForm, claimAmountFcy: e.target.value })} />
              <div><Label className="text-[11px]">Warranty Start</Label><Input type="date" value={claimForm.warrantyStartDate} onChange={(e) => setClaimForm({ ...claimForm, warrantyStartDate: e.target.value })} /></div>
              <div><Label className="text-[11px]">Warranty End</Label><Input type="date" value={claimForm.warrantyEndDate} onChange={(e) => setClaimForm({ ...claimForm, warrantyEndDate: e.target.value })} /></div>
              <div><Label className="text-[11px]">Installation Date</Label><Input type="date" value={claimForm.installationDate} onChange={(e) => setClaimForm({ ...claimForm, installationDate: e.target.value })} /></div>
              <Input placeholder="Commissioned Engineer" value={claimForm.commissionedBy} onChange={(e) => setClaimForm({ ...claimForm, commissionedBy: e.target.value })} />
            </div>
            <Textarea rows={2} placeholder="Claim / spare parts / training notes" value={claimForm.notes} onChange={(e) => setClaimForm({ ...claimForm, notes: e.target.value })} />
            <Button type="button" size="sm" disabled={busy} onClick={() => void onAction('UPSERT_CLAIM_WARRANTY', { ...claimForm, recordKind: Number(claimForm.recordKind), claimType: Number(claimForm.claimType), claimAmountFcy: Number(claimForm.claimAmountFcy || 0), afterSalesScore: Number(claimForm.afterSalesScore || 5), status: Number(claimForm.status) })}>
              Save Claim / Warranty Record
            </Button>
            {detail.claims.map((c) => (
              <div key={String(c.entryNo)} className="rounded border p-2 text-xs">
                <strong>{String(c.recordKind)}</strong> · {String(c.claimType)} · {String(c.notes || '—')}
              </div>
            ))}
          </Card>

          <Card className="p-4 lg:col-span-6 space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">Complete Audit Trail ({detail.auditLog.length})</h4>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
              {detail.auditLog.map((a) => (
                <div key={String(a.entryNo)} className="py-2">
                  <p className="font-medium text-slate-900">
                    [{String(a.documentKind)}] {String(a.action)} — <span className="text-teal-700">{String(a.stage)}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    By {String(a.actorName)} · {String(a.actionAt)} {a.comment ? `· "${String(a.comment)}"` : ''}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
