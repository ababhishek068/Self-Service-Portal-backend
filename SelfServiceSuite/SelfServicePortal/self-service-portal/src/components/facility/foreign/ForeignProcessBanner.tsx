import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Landmark,
  PackageCheck,
  Scale,
  Ship,
} from 'lucide-react'
import { ProcessTracker, type TrackerStep } from '@/components/shared/ProcessTracker'
import type { ForeignAlert, ForeignFprSummary } from '@/api/endpoints/foreignProcurement'
import type { ProcessStage } from '@/data/processStages'

const STEPS: Array<TrackerStep & { detail: string }> = [
  {
    key: 'fpr-budget',
    badge: '1',
    heading: 'FPR & Budget',
    owner: 'Requester · Ops · Finance · FAD',
    icon: ClipboardList,
    detail: 'Raise direct FPR or link an approved Store Requisition / Local PR; Operations Manager reviews technical need, Finance verifies & reserves budget, and FAD approves.',
  },
  {
    key: 'rfq-eval',
    badge: '2',
    heading: 'RFQ & Evaluation',
    owner: 'Procurement · Technical · FAD',
    icon: Scale,
    detail: 'Issue Foreign RFQ to qualified foreign suppliers, score Technical Compliance (commercial prices hidden from Technical-only viewers), and award winning Proforma.',
  },
  {
    key: 'import-po',
    badge: '3',
    heading: 'Import PO & FX',
    owner: 'Procurement · Finance · FAD / CEO',
    icon: Landmark,
    detail: 'Create BC-linked Import Purchase Order with Incoterms, payment terms & warranty; Finance commits FX, FAD approves (escalates to CEO above threshold).',
  },
  {
    key: 'lc-permits',
    badge: '4',
    heading: 'LC, Permits & Freight',
    owner: 'Finance · Regulatory · Forwarder',
    icon: Ship,
    detail: 'Open Letter of Credit / Bank Guarantee, secure EFDA/NBE/Customs permits, book Sea/Air/Djibouti shipments with BL/AWB & Freight/Insurance, and clear Customs.',
  },
  {
    key: 'grn-landed',
    badge: '5',
    heading: 'GRN & Landed Cost',
    owner: 'Store / Tech QA · Finance',
    icon: PackageCheck,
    detail: 'Record Port/Warehouse GRN & Technical/Pharma QA Inspection, complete 3-Way Invoice Match, collect Freight/Duty/VAT/LC costs & allocate Landed Unit Cost.',
  },
  {
    key: 'fx-closing',
    badge: '6',
    heading: 'FX Pay & Closing',
    owner: 'Finance · Cashier · Audit',
    icon: CheckCircle2,
    detail: 'Settle international payments with realized FX Gain/Loss calculation, track Supplier Claims & Warranty/Installation, and complete period-end reconciliation.',
  },
]

export function foreignProcStage(req: ForeignFprSummary): ProcessStage {
  const s = String(req.status ?? '').trim().toLowerCase()
  if (req.closed || s.includes('closed')) {
    return { index: STEPS.length, state: 'active', caption: 'Closed & Reconciled' }
  }
  if (s.includes('reject')) {
    return { index: 0, state: 'rejected', caption: req.status }
  }
  if (s.includes('cancel')) {
    return { index: 0, state: 'cancelled', caption: req.status }
  }
  if (s === 'draft' || s.includes('returned') || s.includes('pending ops') || s.includes('pending finance') || s.includes('pending fad')) {
    return { index: 0, state: 'active', caption: req.status }
  }
  if (s === 'approved' || s.includes('rfq') || s.includes('eval')) {
    return { index: 1, state: 'active', caption: req.status }
  }
  if (s.includes('po created')) {
    return { index: 2, state: 'active', caption: req.highValueEscalated && !req.ceoApprovedBy ? 'Pending CEO Approval' : req.status }
  }
  if (s.includes('po & fx') || s.includes('po approved') || s.includes('lc') || s.includes('permit') || s.includes('transit') || s.includes('customs')) {
    return { index: 3, state: 'active', caption: req.status }
  }
  if (s.includes('received') || s.includes('inspected') || s.includes('invoiced') || s.includes('landed')) {
    return { index: 4, state: 'active', caption: req.status }
  }
  if (s.includes('paid')) {
    return { index: 5, state: 'active', caption: req.status }
  }
  return { index: 0, state: 'active', caption: req.status }
}

export function ForeignProcessBanner({
  alerts,
  stage,
}: {
  alerts: ForeignAlert[]
  stage?: ProcessStage
}) {
  return (
    <div className="mb-4 space-y-3">
      <ProcessTracker
        title="Foreign Purchase (Import) Process"
        stage={stage}
        steps={STEPS}
        details={
          <ol className="space-y-2 pl-6 marker:font-semibold marker:text-slate-800">
            {STEPS.map((step) => (
              <li key={step.key} className="list-decimal pl-1 leading-relaxed">
                <span className="font-semibold text-slate-900">
                  Phase {step.badge} – {step.heading}:
                </span>{' '}
                {step.detail}
              </li>
            ))}
          </ol>
        }
      />

      {alerts.length > 0 ? (
        <div className="rounded-xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Import Compliance & Logistics Alerts ({alerts.length})</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {alerts.slice(0, 6).map((a, idx) => (
              <li key={`${a.fprNo}-${a.refNo}-${idx}`}>
                <strong>{a.kind.replace(/_/g, ' ')}:</strong> {a.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
