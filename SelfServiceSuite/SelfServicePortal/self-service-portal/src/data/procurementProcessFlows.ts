/** Category picture of a phase in the process flow (ProcurementProcessBanner maps it to an icon). */
export type ProcurementProcessIcon =
  | 'request'
  | 'approval'
  | 'quotation'
  | 'evaluation'
  | 'order'
  | 'store'
  | 'storeManager'
  | 'receiving'
  | 'accept'
  | 'payment'
  | 'done'

export type ProcurementProcessStep = {
  phase: string
  heading?: string
  icon?: ProcurementProcessIcon
  owner: string
  action: string
  portal?: boolean
  erp?: boolean
}

/** ABH local purchase — "ERP & BC – Staff Item/Asset Request to Payment Workflow" (meeting 18 Oct 2026). */
export const ABH_PURCHASE_REQUEST_PROCESS_TITLE = 'ABH Local Purchase Process (Request to Payment)'

export const ABH_PURCHASE_REQUEST_PROCESS_NOTE =
  'A local purchase starts from an approved store requisition when the item is not in store: the Store Keeper sends Request for LPR and the Store Manager starts the LPR (Local or Foreign, project, procurement officer). The Operations Manager checks the LPR, the RFQ, the quote evaluation, the PO and the invoice; FAD approves the LPR, the final supplier, the PO and the payment. Approvals happen on the LPR in the portal or BC, not in Requests to Approve. The goods go to the requester through the store (GIV) after the GRN.'

/** ABH local purchase steps 7–26 (steps 1–6 are the store requisition). */
export const purchaseRequisitionProcess: ProcurementProcessStep[] = [
  {
    phase: '1',
    heading: 'LPR & Approval',
    icon: 'request',
    owner: 'Procurement Officer → Operations Manager → FAD',
    action:
      'The assigned Procurement Officer (Project Procurement Officer for a project) prepares the LPR — need, quantity, specification, justification — and submits it to the Operations Manager. The Operations Manager approves, then FAD approves.',
    portal: true,
    erp: true,
  },
  {
    phase: '2',
    heading: 'RFQ & Quotations',
    icon: 'quotation',
    owner: 'Procurement → Operations Manager → Procurement',
    action:
      'Procurement converts the LPR to an RFQ. The Operations Manager approves the RFQ. Procurement then enters each vendor quotation with its attachment.',
    portal: true,
    erp: true,
  },
  {
    phase: '3',
    heading: 'Evaluation & Supplier Selection',
    icon: 'evaluation',
    owner: 'Procurement → Operations Manager → Technical (if required) → FAD',
    action:
      'Procurement selects the winner and sends it for Operations Manager review. The Operations Manager sends it to Technical if required, or to FAD. FAD approves the final supplier (or sends it back).',
    portal: true,
    erp: true,
  },
  {
    phase: '4',
    heading: 'Purchase Order',
    icon: 'order',
    owner: 'Procurement → Operations Manager → Finance → FAD',
    action:
      'Procurement creates the PO from the winning quote (the PO totals the quoted amount). The Operations Manager and Finance review the PO, then FAD approves it and chooses Pay after delivery or Pay before delivery (advance).',
    portal: true,
    erp: true,
  },
  {
    phase: '5',
    heading: 'Goods Receiving (GRN) & Issue',
    icon: 'receiving',
    owner: 'Store Manager → Store Keeper → Requester',
    action:
      'The Store Manager assigns the receiving store. The Store Keeper prepares the local receive and posts the GRN into the store, then uses Issue after LPR receive (GIV). On Pay before delivery, GRN happens after the Cashier pays the advance PV.',
    portal: true,
    erp: true,
  },
  {
    phase: '6',
    heading: 'Invoice & Payment',
    icon: 'payment',
    owner: 'Procurement → Operations Manager → Finance → FAD → Cashier → COO',
    action:
      'Pay after delivery: Procurement records the vendor invoice after GRN, Operations Manager approves, Finance verifies PO + GRN + invoice, FAD approves payment, and Finance pays and closes the LPR. Pay before delivery: Procurement enters the supplier advance invoice, Operations Manager / Finance / FAD approve, the Cashier posts the advance and creates the PV, COO approves the PV, the Cashier pays it, then after GRN Finance posts the final invoice (advance deducted) or records any supplier refund.',
    portal: true,
    erp: true,
  },
]

export const ABH_PURCHASE_REQUEST_PROCESS_FLOWS = [
  'LPR (Procurement Officer) → Operations Manager → FAD → RFQ → Operations Manager → Vendor Quotes → Evaluation (Operations Manager, Technical if required) → FAD Final Supplier',
  'Pay after delivery: PO → Ops → Finance → FAD → Store Assign → GRN & GIV → Invoice → Ops → Finance Verify → FAD Payment → Finance Pay & Close',
  'Pay before delivery: PO → Ops → Finance → FAD (Pay before delivery) → Advance Invoice → Ops → Finance → FAD → Cashier Create PV → COO Approve PV → Cashier Pay PV → GRN & GIV → Finance Final Invoice (or Supplier Refund)',
] as const

/** ABH Store Requisition Process — as on the BC store pages (meeting 20 Oct 2026). */
export const ABH_STORE_REQUISITION_PROCESS_TITLE = 'Store Requisition Process'

export const storeRequisitionProcess: ProcurementProcessStep[] = [
  {
    phase: '1',
    heading: 'Requisition',
    icon: 'request',
    owner: 'Staff',
    action:
      'Choose the issuing store (and the project, when it is for a project), then add what you need with the unit of measure and quantity. Send it for approval.',
    portal: true,
    erp: true,
  },
  {
    phase: '2',
    heading: 'Review & Approval',
    icon: 'approval',
    owner: 'Supervisor → Dept Head → Division Head → Finance & Administration',
    action:
      'The request goes through the Business Central approvals. It can be approved, rejected, or returned for correction.',
    portal: true,
    erp: true,
  },
  {
    phase: '3',
    heading: 'Store Keeper',
    icon: 'store',
    owner: 'Store Keeper',
    action:
      'Item in store: add the item to issue and submit to the Store Manager. No item or similar item in store: Request for LPR — the request goes to the Store Manager with the employee details.',
    portal: true,
    erp: true,
  },
  {
    phase: '4',
    heading: 'Store Manager',
    icon: 'storeManager',
    owner: 'Store Manager',
    action:
      'Item in store: Accept Item (Store Manager) — no voucher yet. Not in store: Start Local Purchase (LPR) — Local or Foreign, project, then the procurement officer.',
    portal: true,
    erp: true,
  },
  {
    phase: '5',
    heading: 'Accept the Item',
    icon: 'accept',
    owner: 'Requester',
    action:
      'Open the Item Borrowing Form, check it, then Accept Item (the goods issue voucher is created and the request goes In Transit) or Decline Item (the store can offer another item or close the request).',
    portal: true,
    erp: true,
  },
  {
    phase: '6',
    heading: 'Confirm Receipt',
    icon: 'done',
    owner: 'Requester',
    action:
      'When you have the item, Confirm Receipt. The Item Borrowing Form and the Store Issuance Voucher (GIV) stay available.',
    portal: true,
    erp: true,
  },
]

export const ABH_STORE_REQUISITION_PROCESS_NOTE =
  'Item in store: Store Requisition → Approval → Store Keeper adds the item and submits → Store Manager accepts → requester accepts the Item Borrowing Form (GIV, In Transit) → Confirm Receipt. Item not in store: Store Keeper Request for LPR → Store Manager Start Local Purchase (LPR) → local purchase → GRN → Issue after LPR receive (GIV) → Confirm Receipt.'

export const ABH_STORE_REQUISITION_PROCESS_FLOWS = [
  'Item in store: Store Requisition → Approval → Store Keeper: Add Item & Submit → Store Manager: Accept Item → Requester: Item Borrowing Form → Accept Item (GIV) → Confirm Receipt',
  'Item not in store: Store Keeper: Request for LPR → Store Manager: Start Local Purchase (LPR) → LPR → RFQ → PO → GRN → Issue after LPR receive (GIV) → Requester: Confirm Receipt',
] as const
