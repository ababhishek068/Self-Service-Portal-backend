/**
 * Local Purchase (LPR → RFQ → PO → pay) portal actions.
 * Mirrors the BC UAT recording + ABH Local Procurement procedures exposed via
 * SOAP PortalLocalPurchaseAction / PortalListVendorQuotes.
 */

export type LocalPurchaseRole =
  | 'operations'
  /** BC 1.0.3.610 / 613: the Store Manager assigns the receiving store and sets up new items. */
  | 'storeManager'
  | 'operationsManager'
  | 'procurement'
  | 'projectProcurement'
  | 'finance'
  | 'fad'
  | 'technical'
  | 'financeChecker'
  /** BC 1.0.3.697: pay-before-delivery step 20 (Create Advance Payment Voucher) & step 22 (post PV). */
  | 'cashier'
  | 'ceo'
  | 'auditor'

export type LocalPurchaseAuth = {
  roles?: string[]
  jobTitle?: string
  department?: string
  departmentName?: string
  userID?: string
  employeeNo?: string
}

const PROCUREMENT: LocalPurchaseRole[] = ['procurement', 'projectProcurement']

/** Actions that call PortalLocalPurchaseAction in Business Central. */
export const LOCAL_PURCHASE_ACTIONS: Record<
  string,
  {
    roles: LocalPurchaseRole[]
    needsPayload?: boolean
    /** Send back, reject, the technical recommendation and a changed winner: the action needs its reason. */
    commentRequired?: boolean
    /**
     * Routine approvals (ABH Operations feedback, Nov 2026; BC 1.0.3.647): the approver may add a
     * comment, but the approval goes through without one.
     */
    commentOptional?: boolean
  }
> = {
  // Owners mirror ABH Local Procurement's TestIs* checks (ABH Local Proc Setup user IDs).
  // Workflow per "ERP & BC – Staff Item-Asset Request to Payment Workflow" (meeting 18 Oct).
  SUBMIT_LPR_OPS: { roles: PROCUREMENT },
  /** Step 7: a Purchase Requisition Subform line (BC 1.0.3.568: every subform column). */
  UPDATE_LPR_LINE: { roles: PROCUREMENT, needsPayload: true },
  /** BC 1.0.3.568: Purchase Requisition Card General fields, New Line and Delete Line. */
  UPDATE_LPR_HEADER: { roles: PROCUREMENT, needsPayload: true },
  ADD_LPR_LINE: { roles: PROCUREMENT, needsPayload: true },
  DELETE_LPR_LINE: { roles: PROCUREMENT, needsPayload: true },
  /** BC 1.0.3.569: Local RFQ card and lines, vendor quote delete, Local PO card and lines, receive quantities. */
  UPDATE_RFQ_HEADER: { roles: PROCUREMENT, needsPayload: true },
  UPDATE_RFQ_LINE: { roles: PROCUREMENT, needsPayload: true },
  ADD_RFQ_LINE: { roles: PROCUREMENT, needsPayload: true },
  DELETE_RFQ_LINE: { roles: PROCUREMENT, needsPayload: true },
  DELETE_VENDOR_QUOTE: { roles: PROCUREMENT, needsPayload: true },
  UPDATE_PO_HEADER: { roles: PROCUREMENT, needsPayload: true },
  UPDATE_PO_LINE: { roles: PROCUREMENT, needsPayload: true },
  ADD_PO_LINE: { roles: PROCUREMENT, needsPayload: true },
  DELETE_PO_LINE: { roles: PROCUREMENT, needsPayload: true },
  UPDATE_PO_RECEIVE: { roles: ['operations'], needsPayload: true },
  APPROVE_LPR_OPS: { roles: ['operationsManager'], commentOptional: true },
  APPROVE_LPR_FAD: { roles: ['fad'], commentOptional: true },
  REJECT_LPR: { roles: ['operationsManager', 'fad'], commentRequired: true },
  CANCEL_LPR: { roles: [...PROCUREMENT, 'operationsManager', 'fad', 'storeManager', 'operations'], commentRequired: true },
  DELETE_LPR: { roles: [...PROCUREMENT, 'storeManager', 'operations'] },
  CONVERT_TO_RFQ: { roles: PROCUREMENT },
  /** BC 1.0.3.588: the RFQ starts as a draft; Procurement prepares it, then submits it. */
  SUBMIT_RFQ_OPS: { roles: PROCUREMENT },
  APPROVE_RFQ_OPS: { roles: ['operationsManager'], commentOptional: true },
  UPSERT_VENDOR_QUOTE: { roles: PROCUREMENT, needsPayload: true },
  AUTO_SELECT_WINNER: { roles: PROCUREMENT },
  SEND_FOR_OPS_REVIEW: { roles: PROCUREMENT },
  SEND_TO_TECHNICAL: { roles: ['operationsManager'], commentOptional: true },
  SEND_FOR_FAD_APPROVAL: { roles: ['operationsManager'], commentOptional: true },
  SUBMIT_TECHNICAL_REVIEW: { roles: ['technical'], commentRequired: true },
  /** UAT-2 (BC 1.0.3.596): changing the winner needs FAD's reason, recorded as the Vendor Selection Reason. */
  SELECT_WINNER_FAD: { roles: ['fad'], commentRequired: true },
  APPROVE_WINNER_FAD_FINAL: { roles: ['fad'], commentOptional: true },
  CREATE_PO: { roles: PROCUREMENT },
  /** BC 1.0.3.597 (UAT-2): the PO starts as a draft; Procurement completes it, then submits it. */
  SUBMIT_PO_OPS: { roles: PROCUREMENT },
  APPROVE_PO_OPS: { roles: ['operationsManager'], commentOptional: true },
  /** BC 1.0.3.592 (UAT-2): Finance reviews the PO between the Operations Manager and FAD. */
  APPROVE_PO_FINANCE: { roles: ['financeChecker'], commentOptional: true },
  /** BC 1.0.3.690: FAD chooses payBeforeDelivery (true = advance, false/omitted = pay after delivery). */
  APPROVE_PO_FAD: { roles: ['fad'], commentOptional: true },
  /** BC 1.0.3.690: Pay before delivery — Procurement enters supplier advance invoice (no. + optional amount). */
  SUBMIT_ADVANCE_INVOICE: { roles: PROCUREMENT, needsPayload: true },
  RESUBMIT_ADVANCE_INVOICE: { roles: PROCUREMENT, needsPayload: true },
  /** BC 1.0.3.697: Pay before delivery step 20 — Cashier posts advance invoice and creates the Payment Voucher. */
  CREATE_ADVANCE_PV: { roles: ['cashier'], commentOptional: true },
  /** BC 1.0.3.690: Pay before delivery step 24 — Finance posts final invoice after GRN (advance deducted). */
  POST_ADVANCE_FINAL_INVOICE: { roles: ['financeChecker'], commentOptional: true },
  /** BC 1.0.3.690: Pay before delivery step 25 — Finance records supplier refund into bank and closes LPR. */
  CLOSE_ADVANCE_WITH_REFUND: { roles: ['financeChecker'], needsPayload: true },
  /** BC 1.0.3.590: G/L account of a Service line, before the Operations Manager approves the PO. */
  SET_SERVICE_GL: { roles: [...PROCUREMENT, 'financeChecker'], needsPayload: true },
  /**
   * BC 1.0.3.613: after FAD approves the PO, the Store Manager assigns the receiving store, sets up
   * the new items (category / VAT, fixed assets) and confirms; only then the store keeper receives.
   */
  ASSIGN_STORE: { roles: ['storeManager'], needsPayload: true },
  CONFIRM_STORE: { roles: ['storeManager'] },
  // Steps 20–21: the Store Keeper receives the goods and records the GRN.
  PREPARE_LOCAL_RECEIVE: { roles: ['operations'] },
  /**
   * Picks the store item, or sets category / VAT (FA: FA cards), per line. The Store Manager's step
   * since BC 1.0.3.613 (the route checks it); on older BC it was the store keeper's.
   */
  SET_RECEIVE_ITEM: { roles: ['storeManager', 'operations'], needsPayload: true },
  POST_LOCAL_RECEIVE: { roles: ['operations'] },
  CREATE_LOCAL_INVOICE: { roles: PROCUREMENT },
  APPROVE_INVOICE_OPS: { roles: ['operationsManager'], commentOptional: true },
  VERIFY_PO_GRN_INVOICE: { roles: ['financeChecker'], commentOptional: true },
  APPROVE_PAYMENT_FAD: { roles: ['fad'], commentOptional: true },
  CLOSE_LPR_AFTER_PAYMENT: { roles: ['financeChecker'], needsPayload: true },
  FIX_LOCAL_CURRENCY: { roles: [...PROCUREMENT, 'financeChecker'] },
  SEND_BACK_RFQ: { roles: ['operationsManager', 'technical', 'fad'], commentRequired: true },
  SEND_BACK_PO: { roles: ['operationsManager', 'financeChecker', 'fad'], commentRequired: true },
  RESUBMIT_PO: { roles: PROCUREMENT },
  /** BC 1.0.3.576: Send Back / Reject at every approval step, always with the approver's comment. */
  SEND_BACK_LPR: { roles: ['operationsManager', 'fad'], commentRequired: true },
  /** Comment-2 CR-1 (BC 1.0.3.698): Return store-linked LPR back to Store Manager without deleting or breaking link. */
  SEND_BACK_LPR_TO_STORE: { roles: [...PROCUREMENT, 'operationsManager', 'fad'], commentRequired: true },
  RESUBMIT_LPR_FROM_STORE: { roles: ['storeManager', 'operations'], commentOptional: true },
  REJECT_RFQ: { roles: ['operationsManager', 'technical', 'fad'], commentRequired: true },
  CANCEL_RFQ: { roles: [...PROCUREMENT, 'operationsManager', 'fad'], commentRequired: true },
  RESUBMIT_RFQ: { roles: PROCUREMENT },
  REJECT_PO: { roles: ['operationsManager', 'financeChecker', 'fad'], commentRequired: true },
  CANCEL_PO: { roles: [...PROCUREMENT, 'operationsManager', 'financeChecker', 'fad'], commentRequired: true },
  SEND_BACK_INVOICE: { roles: ['operationsManager', 'financeChecker', 'fad'], commentRequired: true },
  RESUBMIT_INVOICE: { roles: PROCUREMENT },
}

/** BC captions from the Local RFQ / Purchase Order ribbons. */
export const LOCAL_PURCHASE_ACTION_LABELS: Record<string, string> = {
  SUBMIT_LPR_OPS: 'Submit to Operations Manager',
  UPDATE_LPR_LINE: 'Save LPR line',
  UPDATE_LPR_HEADER: 'Save LPR card',
  ADD_LPR_LINE: 'Add LPR line',
  DELETE_LPR_LINE: 'Delete LPR line',
  UPDATE_RFQ_HEADER: 'Save Local RFQ',
  UPDATE_RFQ_LINE: 'Save RFQ line',
  ADD_RFQ_LINE: 'Add RFQ line',
  DELETE_RFQ_LINE: 'Delete RFQ line',
  DELETE_VENDOR_QUOTE: 'Delete vendor quote',
  UPDATE_PO_HEADER: 'Save Purchase Order',
  UPDATE_PO_LINE: 'Save PO line',
  ADD_PO_LINE: 'Add PO line',
  DELETE_PO_LINE: 'Delete PO line',
  UPDATE_PO_RECEIVE: 'Save receive quantities',
  APPROVE_LPR_OPS: 'Approve (Operations Manager)',
  APPROVE_LPR_FAD: 'Approve (FAD)',
  REJECT_LPR: 'Reject LPR',
  CANCEL_LPR: 'Cancel LPR',
  DELETE_LPR: 'Delete Draft PR',
  CONVERT_TO_RFQ: 'Convert to RFQ',
  SUBMIT_RFQ_OPS: 'Submit RFQ to Operations Manager',
  APPROVE_RFQ_OPS: 'Approve RFQ (Operations Manager)',
  UPSERT_VENDOR_QUOTE: 'Vendor Quotes (Local RFQ)',
  AUTO_SELECT_WINNER: 'Auto Select Winner',
  SEND_FOR_OPS_REVIEW: 'Send for Operations Manager Review',
  SEND_TO_TECHNICAL: 'Send to Technical (Operations Manager)',
  SEND_FOR_FAD_APPROVAL: 'Send for FAD Approval (no Technical)',
  SUBMIT_TECHNICAL_REVIEW: 'Submit Technical Review',
  SELECT_WINNER_FAD: 'Change Winner (FAD)',
  APPROVE_WINNER_FAD_FINAL: 'Approve Winner (FAD Final)',
  SEND_BACK_RFQ: 'Send back to Procurement',
  CREATE_PO: 'Create Purchase Order',
  SUBMIT_PO_OPS: 'Submit PO to Operations Manager',
  APPROVE_PO_OPS: 'Approve Local PO (Operations Manager)',
  APPROVE_PO_FINANCE: 'Approve Local PO (Finance Review)',
  APPROVE_PO_FAD: 'Approve Local PO (FAD)',
  SET_SERVICE_GL: 'Set service G/L account',
  SEND_BACK_PO: 'Send back PO to Procurement',
  RESUBMIT_PO: 'Resubmit PO to Operations Manager',
  SEND_BACK_LPR: 'Send back to Procurement',
  SEND_BACK_LPR_TO_STORE: 'Return to Store Manager',
  RESUBMIT_LPR_FROM_STORE: 'Resubmit LPR to Procurement',
  REJECT_RFQ: 'Reject RFQ',
  CANCEL_RFQ: 'Cancel RFQ',
  RESUBMIT_RFQ: 'Resubmit RFQ to Operations Manager',
  REJECT_PO: 'Reject PO',
  CANCEL_PO: 'Cancel PO',
  SEND_BACK_INVOICE: 'Send back invoice to Procurement',
  RESUBMIT_INVOICE: 'Resubmit invoice to Operations Manager',
  PREPARE_LOCAL_RECEIVE: 'Prepare Local Receive',
  POST_LOCAL_RECEIVE: 'Post Receive (GRN)',
  ASSIGN_STORE: 'Assign Store',
  CONFIRM_STORE: 'Confirm Store',
  SET_RECEIVE_ITEM: 'Set up the new items',
  FIX_LOCAL_CURRENCY: 'Fix Local Currency',
  CREATE_LOCAL_INVOICE: 'Create Local Invoice',
  APPROVE_INVOICE_OPS: 'Approve Invoice (Operations Manager)',
  VERIFY_PO_GRN_INVOICE: 'Verify PO + GRN + Invoice',
  APPROVE_PAYMENT_FAD: 'Approve Payment (F&A)',
  CLOSE_LPR_AFTER_PAYMENT: 'Pay Vendor & Close LPR',
  SUBMIT_ADVANCE_INVOICE: 'Submit Supplier Advance Invoice',
  RESUBMIT_ADVANCE_INVOICE: 'Resubmit Supplier Advance Invoice',
  CREATE_ADVANCE_PV: 'Create Advance Payment Voucher',
  POST_ADVANCE_FINAL_INVOICE: 'Post Final Invoice (Advance Deducted)',
  CLOSE_ADVANCE_WITH_REFUND: 'Record Supplier Refund & Close LPR',
  ISSUE_AFTER_LPR: 'Issue after LPR receive',
}

type ChainDoc = { no?: unknown; flowStage?: unknown; lprStatus?: unknown; createdRfqNo?: unknown; createdPoNo?: unknown }

/** Shape returned by BC PortalLocalPurchaseChain (Portal Procurement Mgt. GetLocalPurchaseChain). */
export type LocalPurchaseChain = {
  documentNo?: string
  storeRequisitionNo?: string
  lpr?: ChainDoc & Record<string, unknown>
  rfq?: ChainDoc & Record<string, unknown>
  po?: ChainDoc & Record<string, unknown>
  receipts?: Array<Record<string, unknown>>
  /** BC 1.0.3.576 ABH LPR Approval Log: every approve / send back / reject with its comment, oldest first. */
  approvalHistory?: Array<Record<string, unknown>>
}

export type LocalPurchaseNextAction = {
  actionCode: string
  label: string
  /** Which document in the chain the action runs on. */
  target: 'lpr' | 'rfq' | 'po' | 'storeRequisition'
  documentNo: string
  /** True when the signed-in user owns this step. */
  allowed: boolean
  ownerRoles: LocalPurchaseRole[]
  /** Send back / reject / technical recommendation / changed winner: the comment box must be filled. */
  commentRequired?: boolean
  /** Routine approval: the comment box is offered, the comment may stay empty. */
  commentOptional?: boolean
}

type StageAction = string | { code: string; roles: LocalPurchaseRole[] }

/**
 * Keyed by BC Flow Stage. BC sends the caption (Format), so both the member name and the
 * caption are listed (e.g. "Pending Ops RFQ" / "Pending Operations Manager RFQ").
 */
const RFQ_OPS_APPROVAL: StageAction[] = [
  'APPROVE_RFQ_OPS',
  { code: 'SEND_BACK_RFQ', roles: ['operationsManager'] },
  { code: 'REJECT_RFQ', roles: ['operationsManager'] },
  { code: 'CANCEL_RFQ', roles: [...PROCUREMENT, 'operationsManager'] },
]
const RFQ_OPS_EVALUATION: StageAction[] = [
  'SEND_TO_TECHNICAL',
  'SEND_FOR_FAD_APPROVAL',
  { code: 'SEND_BACK_RFQ', roles: ['operationsManager'] },
  { code: 'REJECT_RFQ', roles: ['operationsManager'] },
  { code: 'CANCEL_RFQ', roles: [...PROCUREMENT, 'operationsManager'] },
]

const RFQ_STAGE_ACTIONS: Record<string, StageAction[]> = {
  // BC 1.0.3.588 (UAT-2): Convert to RFQ makes a draft; Procurement prepares it, then submits it.
  'RFQ DRAFT': ['SUBMIT_RFQ_OPS', { code: 'CANCEL_RFQ', roles: PROCUREMENT }],
  'PENDING OPS RFQ': RFQ_OPS_APPROVAL,
  'PENDING OPERATIONS MANAGER RFQ': RFQ_OPS_APPROVAL,
  // BC 1.0.3.576: the Operations Manager sent the RFQ back before quotations.
  'RFQ RETURNED': ['RESUBMIT_RFQ', { code: 'CANCEL_RFQ', roles: PROCUREMENT }],
  'RFQ RETURNED TO PROCUREMENT': ['RESUBMIT_RFQ', { code: 'CANCEL_RFQ', roles: PROCUREMENT }],
  'RFQ OPEN': ['UPSERT_VENDOR_QUOTE', 'AUTO_SELECT_WINNER', { code: 'CANCEL_RFQ', roles: PROCUREMENT }],
  'WINNER SELECTED': ['UPSERT_VENDOR_QUOTE', 'AUTO_SELECT_WINNER', 'SEND_FOR_OPS_REVIEW', { code: 'CANCEL_RFQ', roles: PROCUREMENT }],
  'PENDING OPS EVALUATION': RFQ_OPS_EVALUATION,
  'PENDING OPERATIONS MANAGER EVALUATION': RFQ_OPS_EVALUATION,
  'PENDING TECHNICAL': [
    'SUBMIT_TECHNICAL_REVIEW',
    { code: 'SEND_BACK_RFQ', roles: ['technical'] },
    { code: 'REJECT_RFQ', roles: ['technical', 'operationsManager'] },
    { code: 'CANCEL_RFQ', roles: ['operationsManager', 'fad'] },
  ],
  'PENDING FAD FINAL': [
    'SELECT_WINNER_FAD',
    'APPROVE_WINNER_FAD_FINAL',
    { code: 'SEND_BACK_RFQ', roles: ['fad'] },
    { code: 'REJECT_RFQ', roles: ['fad'] },
    { code: 'CANCEL_RFQ', roles: ['fad', ...PROCUREMENT] },
  ],
  'READY FOR PO': [
    'CREATE_PO',
    { code: 'SEND_BACK_RFQ', roles: ['fad'] },
    { code: 'REJECT_RFQ', roles: ['fad'] },
    { code: 'CANCEL_RFQ', roles: [...PROCUREMENT, 'fad'] },
  ],
}

/** Operations Manager approves first, then FAD (BC ApproveLocalPurchaseOrder → ApprovePOAsFad). */
const PO_OPS_APPROVAL: StageAction[] = [
  'APPROVE_PO_OPS',
  { code: 'SEND_BACK_PO', roles: ['operationsManager'] },
  { code: 'REJECT_PO', roles: ['operationsManager'] },
  { code: 'CANCEL_PO', roles: [...PROCUREMENT, 'operationsManager'] },
]
const OPS_INVOICE_CHECK: StageAction[] = ['APPROVE_INVOICE_OPS', { code: 'SEND_BACK_INVOICE', roles: ['operationsManager'] }]
const FAD_PAYMENT_APPROVAL: StageAction[] = ['APPROVE_PAYMENT_FAD', { code: 'SEND_BACK_INVOICE', roles: ['fad'] }]

const PO_STAGE_ACTIONS: Record<string, StageAction[]> = {
  // BC 1.0.3.597 (UAT-2): Procurement completes the draft PO (payment, delivery, remarks, lines), then submits it.
  'PO DRAFT': ['SUBMIT_PO_OPS', { code: 'REJECT_PO', roles: ['operationsManager', 'fad'] }, { code: 'CANCEL_PO', roles: PROCUREMENT }],
  'PO CREATED': PO_OPS_APPROVAL,
  'PENDING FINANCE PO': PO_OPS_APPROVAL,
  'PENDING OPERATIONS MANAGER PO': PO_OPS_APPROVAL,
  'PENDING FINANCE REVIEW PO': [
    'APPROVE_PO_FINANCE',
    { code: 'SEND_BACK_PO', roles: ['financeChecker'] },
    { code: 'REJECT_PO', roles: ['financeChecker'] },
    { code: 'CANCEL_PO', roles: [...PROCUREMENT, 'financeChecker'] },
  ],
  'PENDING FAD PO': [
    'APPROVE_PO_FAD',
    { code: 'SEND_BACK_PO', roles: ['fad'] },
    { code: 'REJECT_PO', roles: ['fad'] },
    { code: 'CANCEL_PO', roles: [...PROCUREMENT, 'fad'] },
  ],
  'RETURNED TO PROCUREMENT': ['RESUBMIT_PO', 'FIX_LOCAL_CURRENCY', { code: 'REJECT_PO', roles: ['operationsManager', 'fad'] }, { code: 'CANCEL_PO', roles: PROCUREMENT }],
  'PO RELEASED': ['PREPARE_LOCAL_RECEIVE', 'POST_LOCAL_RECEIVE', 'FIX_LOCAL_CURRENCY'],
  // BC 1.0.3.690 pay-before-delivery stages.
  'PENDING ADVANCE INVOICE': ['SUBMIT_ADVANCE_INVOICE', 'FIX_LOCAL_CURRENCY'],
  'ADVANCE PV CREATED': [],
  'PAID - AWAITING GOODS': ['PREPARE_LOCAL_RECEIVE', 'POST_LOCAL_RECEIVE', 'CLOSE_ADVANCE_WITH_REFUND', 'FIX_LOCAL_CURRENCY'],
  'GOODS RECEIVED': ['CREATE_LOCAL_INVOICE'],
  'PENDING OPS INVOICE': OPS_INVOICE_CHECK,
  'PENDING OPERATIONS MANAGER INVOICE': OPS_INVOICE_CHECK,
  'PENDING INVOICE CHECK': ['VERIFY_PO_GRN_INVOICE', { code: 'SEND_BACK_INVOICE', roles: ['financeChecker'] }],
  'PENDING CEO PAYMENT': FAD_PAYMENT_APPROVAL,
  'PENDING F&A PAYMENT APPROVAL': FAD_PAYMENT_APPROVAL,
  // BC 1.0.3.576: an invoice step sent the invoice back; Procurement corrects it and resubmits.
  'INVOICE RETURNED': ['RESUBMIT_INVOICE'],
  'INVOICE RETURNED TO PROCUREMENT': ['RESUBMIT_INVOICE'],
  'PAYMENT APPROVED': ['CLOSE_LPR_AFTER_PAYMENT'],
}

/** Stages on a pay-before-delivery PO where Store Manager can assign the receiving store (from step 16 onwards). */
const STORE_ASSIGN_PAY_BEFORE_STAGES = new Set([
  'PENDING ADVANCE INVOICE',
  'PENDING OPS INVOICE',
  'PENDING OPERATIONS MANAGER INVOICE',
  'INVOICE RETURNED',
  'INVOICE RETURNED TO PROCUREMENT',
  'PENDING INVOICE CHECK',
  'PENDING CEO PAYMENT',
  'PENDING F&A PAYMENT APPROVAL',
  'PAYMENT APPROVED',
  'ADVANCE PV CREATED',
  'PAID - AWAITING GOODS',
])

/** PO stages before the Operations Manager approves, when BC lets a Service line get its G/L account. */
const SERVICE_GL_PO_STAGES = new Set([
  'PO DRAFT',
  'PO CREATED',
  'PENDING FINANCE PO',
  'PENDING OPERATIONS MANAGER PO',
  'RETURNED TO PROCUREMENT',
])

/** PO stages at which received stock exists for Store Keeper "Issue after LPR receive". */
const RECEIVED_PO_STAGES = new Set([
  'GOODS RECEIVED',
  'PENDING OPS INVOICE',
  'PENDING OPERATIONS MANAGER INVOICE',
  'INVOICE CREATED',
  'PENDING INVOICE CHECK',
  'INVOICE VERIFIED',
  'PENDING CEO PAYMENT',
  'PENDING F&A PAYMENT APPROVAL',
  'PAYMENT APPROVED',
  'LPR CLOSED',
])

function chainText(value: unknown) {
  return String(value ?? '').trim()
}

function stageKey(value: unknown) {
  return chainText(value).toUpperCase().replace(/\s+/g, ' ')
}

/**
 * Whether the LPR card (General and lines) can be edited now — the BC card's rule (Internal
 * Requisitions U, UpdateControls): Draft while Open, or after approval until the RFQ exists.
 * BC also checks that the user is the assigned Procurement Officer.
 */
export function localPurchaseCardEditable(chain: LocalPurchaseChain) {
  const lpr = chain.lpr
  if (!lpr) return false
  const lprStatus = stageKey(lpr.lprStatus)
  const lprStage = stageKey(lpr.flowStage)
  const status = stageKey((lpr as Record<string, unknown>).status)
  if (lprStatus === 'RETURNED TO STORE' || lprStage === 'RETURNED TO STORE') {
    return !chainText(lpr.createdRfqNo) && !chain.rfq
  }
  if (lprStatus === 'DRAFT') return status === '' || status === 'OPEN'
  return (lprStatus === 'APPROVED' || status === 'RELEASED') && !chainText(lpr.createdRfqNo) && !chain.rfq
}

/**
 * Which cards in the chain the signed-in user may edit now, by BC's rule for each card: the LPR
 * (localPurchaseCardEditable), the Local RFQ and the Local PO while BC reports their lines unlocked
 * (BC 1.0.3.569 sends linesLocked; older apps never unlock), and the receive quantities at PO Released.
 * Procurement edits the documents; the Store Keeper enters what is received; the approver at the PO's
 * step (BC poEditingRole) may correct the PO before FAD's final approval. BC checks again on save.
 */
function isPayBeforeDelivery(chain: LocalPurchaseChain) {
  const value = chain.po?.payBeforeDelivery
  return value === true || String(value ?? '').trim().toLowerCase() === 'true'
}

function poStageActionsFor(chain: LocalPurchaseChain, poStage: string): StageAction[] {
  const payBefore = isPayBeforeDelivery(chain)
  if (payBefore) {
    if (poStage === 'PAYMENT APPROVED') return ['CREATE_ADVANCE_PV']
    if (poStage === 'GOODS RECEIVED') return ['POST_ADVANCE_FINAL_INVOICE']
    if (poStage === 'INVOICE RETURNED' || poStage === 'INVOICE RETURNED TO PROCUREMENT') {
      return ['RESUBMIT_ADVANCE_INVOICE']
    }
  }
  return PO_STAGE_ACTIONS[poStage] ?? []
}

export function localPurchaseEditing(chain: LocalPurchaseChain, roles: LocalPurchaseRole[]) {
  const procurement = roles.some((role) => PROCUREMENT.includes(role))
  const unlocked = (doc: Record<string, unknown> | undefined) =>
    Boolean(doc) && String(doc?.linesLocked ?? '').toLowerCase() === 'false' && Array.isArray(doc?.lines)
  // BC 1.0.3.598 (UAT-2): until FAD approves, the approver whose step the PO is at may complete / correct it.
  const poApprover = chainText(chain.po?.poEditingRole) as LocalPurchaseRole
  const poStage = stageKey(chain.po?.flowStage)
  const canReceiveStage = poStage === 'PO RELEASED' || (isPayBeforeDelivery(chain) && poStage === 'PAID - AWAITING GOODS')
  const storeEditor = roles.includes('storeManager') || roles.includes('operations')
  const isReturnedToStore =
    stageKey(chain.lpr?.lprStatus) === 'RETURNED TO STORE' || stageKey(chain.lpr?.flowStage) === 'RETURNED TO STORE'
  return {
    lpr: localPurchaseCardEditable(chain) && (isReturnedToStore ? storeEditor : procurement),
    rfq: procurement && unlocked(chain.rfq) && !chainText(chain.rfq?.createdPoNo),
    po: (procurement && unlocked(chain.po)) || (Boolean(poApprover) && roles.includes(poApprover) && Array.isArray(chain.po?.lines)),
    receive:
      roles.includes('operations') &&
      canReceiveStage &&
      Array.isArray(chain.po?.lines) &&
      localPurchaseStoreStep(chain).assigned,
  }
}

/**
 * BC 1.0.3.613 sends storeAssigned on the PO: until the Store Manager confirms the store, the store
 * keeper cannot receive. On pay-before-delivery POs, Store Manager can assign from step 16 onwards.
 */
export function localPurchaseStoreStep(chain: LocalPurchaseChain) {
  const po = chain.po as Record<string, unknown> | undefined
  const managed = Boolean(po && 'storeAssigned' in po)
  const assigned = !managed || String(po?.storeAssigned).toLowerCase() === 'true'
  const poStage = stageKey(po?.flowStage)
  const payBefore = isPayBeforeDelivery(chain)
  const receiveGateStage = poStage === 'PO RELEASED' || (payBefore && poStage === 'PAID - AWAITING GOODS')
  const assignableStage = poStage === 'PO RELEASED' || (payBefore && STORE_ASSIGN_PAY_BEFORE_STAGES.has(poStage))
  return {
    managed,
    assigned,
    canAssignStore: managed && !assigned && assignableStage,
    waitingForStoreManager: managed && !assigned && receiveGateStage,
  }
}

/** True once the Local PO's goods are received (GRN posted), so the store can issue them. */
export function localPurchaseReceived(chain: LocalPurchaseChain) {
  const poStage = stageKey(chain.po?.flowStage)
  if (isPayBeforeDelivery(chain)) {
    const hasReceipts = (Array.isArray(chain.receipts) && chain.receipts.length > 0) || Number(chain.po?.finalInvoiceCount ?? 0) > 0
    if (poStage === 'GOODS RECEIVED') return true
    if (poStage === 'PAID - AWAITING GOODS' || poStage === 'LPR CLOSED') return hasReceipts
    return false
  }
  return RECEIVED_PO_STAGES.has(poStage)
}

/**
 * Where a store requisition's LPR is now, as on the BC Purchase Requisition Card: LPR Status,
 * Process Step (from template) and the furthest document in the chain (PO, else RFQ, else LPR).
 */
export function localPurchaseProgress(chain: LocalPurchaseChain) {
  const current = chain.po ?? chain.rfq ?? chain.lpr
  return {
    lprNo: chainText(chain.lpr?.no),
    lprStatus: chainText(chain.lpr?.lprStatus),
    assignedProcUserId: chainText(chain.lpr?.assignedProcUserId),
    currentDocumentNo: chainText(current?.no),
    flowStage: chainText(current?.flowStage),
    processStep: chainText(current?.processStep) || chainText(chain.lpr?.processStep),
    received: localPurchaseReceived(chain),
  }
}

/**
 * Next Local Purchase step(s) from BC Full Flow Stage. The current step lives on the
 * furthest document in the chain (PO, else RFQ, else LPR), matching the BC ribbon.
 */
export function localPurchaseNextActions(
  chain: LocalPurchaseChain,
  roles: LocalPurchaseRole[],
): LocalPurchaseNextAction[] {
  const codes: Array<{
    code: string
    target: LocalPurchaseNextAction['target']
    documentNo: string
    roles?: LocalPurchaseRole[]
  }> = []
  const push = (action: StageAction, target: LocalPurchaseNextAction['target'], documentNo: string) =>
    codes.push(typeof action === 'string' ? { code: action, target, documentNo } : { ...action, target, documentNo })
  const lprNo = chainText(chain.lpr?.no)
  const rfqNo = chainText(chain.rfq?.no) || chainText(chain.lpr?.createdRfqNo)
  const poNo = chainText(chain.po?.no) || chainText(chain.rfq?.createdPoNo)
  const poStage = stageKey(chain.po?.flowStage)

  if (poNo && chain.po) {
    // BC 1.0.3.590: a Service line needs its G/L account (Procurement Officer or Finance Checker)
    // before the Operations Manager can approve the PO; until then that approval is not offered.
    const needsGl =
      SERVICE_GL_PO_STAGES.has(poStage) &&
      (Array.isArray(chain.po.lines) ? (chain.po.lines as Array<Record<string, unknown>>) : []).some(
        (line) => String(line.needsGlAccount).toLowerCase() === 'true',
      )
    if (needsGl) push('SET_SERVICE_GL', 'po', poNo)
    // BC refuses Post Receive while a new item has no category, or fixed assets are not registered.
    const canReceiveStage = poStage === 'PO RELEASED' || (isPayBeforeDelivery(chain) && poStage === 'PAID - AWAITING GOODS')
    const needsItemSetup =
      canReceiveStage &&
      (Array.isArray(chain.po.lines) ? (chain.po.lines as Array<Record<string, unknown>>) : []).some(
        (line) => String(line.needsItemSetup).toLowerCase() === 'true',
      )
    const storeStep = localPurchaseStoreStep(chain)
    if (storeStep.waitingForStoreManager) {
      // BC 1.0.3.613: the Store Manager assigns the store, sets up new items and confirms; the
      // store keeper's Prepare / Post Receive wait until then (BC refuses them as well).
      push({ code: 'ASSIGN_STORE', roles: ['storeManager'] }, 'po', poNo)
      if (needsItemSetup) push({ code: 'SET_RECEIVE_ITEM', roles: ['storeManager'] }, 'po', poNo)
      push({ code: 'CONFIRM_STORE', roles: ['storeManager'] }, 'po', poNo)
      push('FIX_LOCAL_CURRENCY', 'po', poNo)
      // On pay-before-delivery at PAID - AWAITING GOODS, Finance can still close with supplier refund.
      if (isPayBeforeDelivery(chain) && poStage === 'PAID - AWAITING GOODS') {
        push('CLOSE_ADVANCE_WITH_REFUND', 'po', poNo)
      }
    } else {
      if (storeStep.canAssignStore) {
        // Pay before delivery: Store Manager can assign store anytime from step 16 onwards alongside advance steps.
        push({ code: 'ASSIGN_STORE', roles: ['storeManager'] }, 'po', poNo)
        push({ code: 'CONFIRM_STORE', roles: ['storeManager'] }, 'po', poNo)
      }
      if (needsItemSetup) push({ code: 'SET_RECEIVE_ITEM', roles: storeStep.managed ? ['storeManager'] : ['operations'] }, 'po', poNo)
      for (const action of poStageActionsFor(chain, poStage)) {
        const code = typeof action === 'string' ? action : action.code
        if (needsGl && code === 'APPROVE_PO_OPS') continue
        if (needsItemSetup && code === 'POST_LOCAL_RECEIVE') continue
        push(action, 'po', poNo)
      }
    }
  } else if (rfqNo && chain.rfq) {
    for (const action of RFQ_STAGE_ACTIONS[stageKey(chain.rfq.flowStage)] ?? []) push(action, 'rfq', rfqNo)
  } else if (lprNo && chain.lpr) {
    const lprStatus = stageKey(chain.lpr.lprStatus)
    const lprStage = stageKey(chain.lpr.flowStage)
    const hasStoreReq = Boolean(chainText(chain.storeRequisitionNo))
    if (lprStatus === 'RETURNED TO STORE' || lprStage === 'RETURNED TO STORE') {
      push('RESUBMIT_LPR_FROM_STORE', 'lpr', lprNo)
      push({ code: 'CANCEL_LPR', roles: ['storeManager', 'operations', ...PROCUREMENT] }, 'lpr', lprNo)
    } else if (lprStatus === 'DRAFT' || lprStage === 'LPR DRAFT') {
      // Step 7: the assigned Procurement Officer prepares the LPR, then sends it to the Operations Manager.
      push('UPDATE_LPR_LINE', 'lpr', lprNo)
      push('SUBMIT_LPR_OPS', 'lpr', lprNo)
      if (hasStoreReq) {
        push({ code: 'SEND_BACK_LPR_TO_STORE', roles: PROCUREMENT }, 'lpr', lprNo)
      } else {
        push({ code: 'DELETE_LPR', roles: PROCUREMENT }, 'lpr', lprNo)
      }
      push({ code: 'CANCEL_LPR', roles: PROCUREMENT }, 'lpr', lprNo)
    } else if (
      lprStatus === 'PENDING OPERATIONS' ||
      lprStatus === 'PENDING OPERATIONS MANAGER' ||
      lprStage === 'PENDING OPERATIONS' ||
      lprStage === 'PENDING OPERATIONS MANAGER'
    ) {
      push('APPROVE_LPR_OPS', 'lpr', lprNo)
      push({ code: 'SEND_BACK_LPR', roles: ['operationsManager'] }, 'lpr', lprNo)
      if (hasStoreReq) {
        push({ code: 'SEND_BACK_LPR_TO_STORE', roles: ['operationsManager'] }, 'lpr', lprNo)
      }
      push({ code: 'REJECT_LPR', roles: ['operationsManager'] }, 'lpr', lprNo)
      push({ code: 'CANCEL_LPR', roles: ['operationsManager', ...PROCUREMENT] }, 'lpr', lprNo)
    } else if (lprStatus === 'PENDING FINANCE' || lprStatus === 'PENDING FINANCE & ADMIN' || lprStage === 'PENDING FAD') {
      push('APPROVE_LPR_FAD', 'lpr', lprNo)
      push({ code: 'SEND_BACK_LPR', roles: ['fad'] }, 'lpr', lprNo)
      if (hasStoreReq) {
        push({ code: 'SEND_BACK_LPR_TO_STORE', roles: ['fad'] }, 'lpr', lprNo)
      }
      push({ code: 'REJECT_LPR', roles: ['fad'] }, 'lpr', lprNo)
      push({ code: 'CANCEL_LPR', roles: ['fad', ...PROCUREMENT] }, 'lpr', lprNo)
    } else if (!rfqNo && (lprStatus === 'APPROVED' || lprStage === 'READY FOR RFQ')) {
      codes.push({ code: 'CONVERT_TO_RFQ', target: 'lpr', documentNo: lprNo })
      push({ code: 'REJECT_LPR', roles: ['operationsManager', 'fad'] }, 'lpr', lprNo)
      push({ code: 'CANCEL_LPR', roles: [...PROCUREMENT, 'operationsManager', 'fad'] }, 'lpr', lprNo)
    } else if (!hasStoreReq && !rfqNo && (lprStatus === 'CANCELLED' || lprStatus === 'REJECTED' || lprStage === 'CANCELLED' || lprStage === 'REJECTED')) {
      push({ code: 'DELETE_LPR', roles: [...PROCUREMENT, 'storeManager', 'operations'] }, 'lpr', lprNo)
    }
  }

  const storeReqNo = chainText(chain.storeRequisitionNo)
  if (storeReqNo && localPurchaseReceived(chain)) {
    codes.push({ code: 'ISSUE_AFTER_LPR', target: 'storeRequisition', documentNo: storeReqNo })
  }

  return codes.map(({ code, target, documentNo, roles: stageRoles }) => {
    const rule =
      code === 'ISSUE_AFTER_LPR' ? LOCAL_PURCHASE_STORE_ACTIONS.ISSUE_AFTER_LPR : LOCAL_PURCHASE_ACTIONS[code]
    const ownerRoles = stageRoles ?? rule?.roles ?? []
    return {
      actionCode: code,
      label: LOCAL_PURCHASE_ACTION_LABELS[code] ?? code,
      target,
      documentNo,
      ownerRoles,
      allowed: ownerRoles.some((role) => roles.includes(role)),
      commentRequired: Boolean((rule as { commentRequired?: boolean } | undefined)?.commentRequired),
      commentOptional: Boolean((rule as { commentOptional?: boolean } | undefined)?.commentOptional),
    }
  })
}

/** Send back and reject: offered to an approver, but never the step a document is waiting for. */
const LOCAL_PURCHASE_RETURN_ACTIONS = new Set([
  'SEND_BACK_LPR',
  'SEND_BACK_LPR_TO_STORE',
  'REJECT_LPR',
  'CANCEL_LPR',
  'DELETE_LPR',
  'SEND_BACK_RFQ',
  'REJECT_RFQ',
  'CANCEL_RFQ',
  'SEND_BACK_PO',
  'REJECT_PO',
  'CANCEL_PO',
  'SEND_BACK_INVOICE',
])

/**
 * Whether the user's actions on a document are a step waiting for them: at least one is not a
 * send back or reject. FAD may still send an RFQ back at Ready for PO, but the RFQ waits for
 * Procurement's Create Purchase Order there, not for FAD (LPR-UAT-2 Test Issues-3).
 */
export function localPurchaseStepWaiting(actions: Array<Pick<LocalPurchaseNextAction, 'actionCode' | 'allowed'>>) {
  return actions.some((action) => action.allowed && !LOCAL_PURCHASE_RETURN_ACTIONS.has(action.actionCode))
}

/** Document numbers that belong to the chain (guards POST documentNo against unrelated docs). */
export function localPurchaseChainDocumentNos(chain: LocalPurchaseChain): string[] {
  return [chain.lpr?.no, chain.rfq?.no, chain.po?.no, chain.lpr?.createdRfqNo, chain.rfq?.createdPoNo]
    .map((value) => chainText(value).toUpperCase())
    .filter(Boolean)
}

/**
 * Store-requisition process actions for Local Purchase: the Store Keeper confirms the item is
 * unavailable (step 5), the Store Manager starts the LPR with the project (step 6).
 */
export const LOCAL_PURCHASE_STORE_ACTIONS = {
  REQUEST_FOR_LPR: { roles: ['operations'] as LocalPurchaseRole[] },
  START_LPR: { roles: ['operations'] as LocalPurchaseRole[] },
  ISSUE_AFTER_LPR: { roles: ['operations'] as LocalPurchaseRole[] },
}

const BC_ROLE_NAMES = new Set<LocalPurchaseRole>([
  'operationsManager',
  'procurement',
  'projectProcurement',
  'fad',
  'technical',
  'financeChecker',
  'cashier',
  'ceo',
  'auditor',
])

/** Store Keeper detection — the same rule 382 uses for store-process actions. */
export function isStoreOperator(authUser: LocalPurchaseAuth) {
  const text = [...(authUser.roles ?? []), authUser.jobTitle, authUser.department, authUser.departmentName]
    .map((value) => String(value ?? '').trim().toLowerCase())
    .filter(Boolean)
    .join(' ')
  return /(^|[^a-z])(operations?|ops|store|storekeeper|warehouse|inventory)([^a-z]|$)/.test(text)
}

/** Parse BC PortalLocalPurchaseRoles: {"roles":["fad",...]} — unknown names are dropped. */
export function parseBcLocalPurchaseRoles(returnValue: unknown): LocalPurchaseRole[] {
  const roles = parseSoapJson(returnValue).roles
  if (!Array.isArray(roles)) {
    throw Object.assign(new Error('Business Central returned an invalid Local Purchase roles response.'), {
      status: 502,
      code: 'LPR_ROLES_INVALID',
    })
  }
  const known = [...BC_ROLE_NAMES]
  return [...new Set(roles.map((role) => known.find((name) => name.toLowerCase() === String(role).trim().toLowerCase())))].filter(
    (role): role is LocalPurchaseRole => Boolean(role),
  )
}

export type LocalPurchaseAccess = {
  /** False when the installed BC app has no Local Purchase portal methods (e.g. 1.0.3.310). */
  enabled: boolean
  /** BC ABH Local Proc Setup roles + 'operations' for Store Keepers. */
  roles: LocalPurchaseRole[]
  reason?: string
}

type SoapCall = (method: string, params: Record<string, unknown>) => Promise<{ returnValue?: unknown }>

const ACCESS_TTL_MS = 60_000
const accessCache = new Map<string, { at: number; access: LocalPurchaseAccess }>()

/**
 * Whether Local Purchase is live in BC and which LPR roles BC grants this user. BC is the
 * authority (ABH Local Proc Setup); the portal never infers LPR roles from job titles.
 * Any failure keeps Local Purchase off, so the portal behaves exactly as 1.0.3.382.
 */
export async function resolveLocalPurchaseAccess(
  authUser: LocalPurchaseAuth,
  soap: SoapCall,
  now = Date.now(),
): Promise<LocalPurchaseAccess> {
  const userId = String(authUser.userID ?? '').trim()
  const key = userId.toUpperCase()
  const cached = accessCache.get(key)
  if (cached && now - cached.at < ACCESS_TTL_MS) return withStoreRole(cached.access, authUser)
  let access: LocalPurchaseAccess
  if (!userId) {
    access = { enabled: false, roles: [], reason: 'No Business Central user is linked to this employee.' }
  } else {
    try {
      const result = await soap('PortalLocalPurchaseRoles', { actorUserID: userId })
      access = { enabled: true, roles: parseBcLocalPurchaseRoles(result.returnValue) }
    } catch (error) {
      access = {
        enabled: false,
        roles: [],
        reason: error instanceof Error ? error.message : String(error),
      }
    }
  }
  accessCache.set(key, { at: now, access })
  return withStoreRole(access, authUser)
}

/** Last resolved access without calling BC (list filters); null when not resolved yet. */
export function cachedLocalPurchaseAccess(authUser: LocalPurchaseAuth, now = Date.now()) {
  const cached = accessCache.get(String(authUser.userID ?? '').trim().toUpperCase())
  if (!cached || now - cached.at >= ACCESS_TTL_MS) return null
  return withStoreRole(cached.access, authUser)
}

export function clearLocalPurchaseAccessCache() {
  accessCache.clear()
}

function withStoreRole(access: LocalPurchaseAccess, authUser: LocalPurchaseAuth): LocalPurchaseAccess {
  if (!access.enabled || !isStoreOperator(authUser) || access.roles.includes('operations')) return access
  return { ...access, roles: [...access.roles, 'operations'] }
}

/** True when BC grants this user any LPR role (Operations Manager, Procurement, FAD, Technical, Finance Checker, CEO, Auditor). */
export function hasBcLocalPurchaseRole(access: LocalPurchaseAccess | null) {
  return Boolean(access?.enabled && access.roles.some((role) => BC_ROLE_NAMES.has(role)))
}

/** BC takes the approver's comment as Text[250] (actionComment; the LPR Approval Log keeps it). */
export const LOCAL_PURCHASE_COMMENT_MAX = 250

export function assertLocalPurchaseActionAllowed(
  roles: LocalPurchaseRole[],
  actionCode: string,
  actionComment = '',
  hasPayload = false,
) {
  const action = actionCode.trim().toUpperCase()
  const rule = LOCAL_PURCHASE_ACTIONS[action]
  if (!rule) {
    throw Object.assign(new Error(`Unknown Local Purchase action ${action}.`), {
      status: 422,
      code: 'UNKNOWN_LPR_ACTION',
    })
  }
  if (!rule.roles.some((role) => roles.includes(role))) {
    throw Object.assign(
      new Error(`Your role is not authorized to perform ${action}.`),
      { status: 403, code: 'LPR_ACTION_FORBIDDEN' },
    )
  }
  if (rule.commentRequired && !actionComment.trim()) {
    throw Object.assign(new Error(`A comment is required for ${action}.`), {
      status: 422,
      code: 'LPR_ACTION_COMMENT_REQUIRED',
    })
  }
  if (actionComment.trim().length > LOCAL_PURCHASE_COMMENT_MAX) {
    throw Object.assign(new Error(`Keep the comment to ${LOCAL_PURCHASE_COMMENT_MAX} characters.`), {
      status: 422,
      code: 'LPR_ACTION_COMMENT_TOO_LONG',
    })
  }
  if (rule.needsPayload && !hasPayload) {
    throw Object.assign(new Error(`payload is required for ${action}.`), {
      status: 422,
      code: 'LPR_ACTION_PAYLOAD_REQUIRED',
    })
  }
  return action
}

export function parseSoapJson(returnValue: unknown): Record<string, unknown> {
  if (returnValue && typeof returnValue === 'object' && !Array.isArray(returnValue)) {
    return returnValue as Record<string, unknown>
  }
  const raw = String(returnValue ?? '').trim()
  if (!raw) return {}
  try {
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return { raw }
  }
}

/** BC vendors for the vendor-quote Vendor No. lookup: codeunit rows ({no, name}) or OData rows ({No, Name}). */
export function normalizeLprVendors(rows: unknown): Array<{ no: string; name: string }> {
  const seen = new Set<string>()
  const vendors: Array<{ no: string; name: string }> = []
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') continue
    const record = row as Record<string, unknown>
    const no = String(record.no ?? record.No ?? '').trim()
    if (!no || seen.has(no.toUpperCase())) continue
    seen.add(no.toUpperCase())
    vendors.push({ no, name: String(record.name ?? record.Name ?? '').trim() })
  }
  return vendors
}

export type VendorQuoteAttachmentCategory = 'financial' | 'technical'

const COMMERCIAL_PRICE_VIEWER_ROLES = new Set<LocalPurchaseRole>([
  'procurement',
  'projectProcurement',
  'operationsManager',
  'fad',
  'finance',
  'financeChecker',
  'cashier',
  'ceo',
  'auditor',
])

/**
 * Technical evaluators inspect technical compliance without seeing vendor quoted prices or
 * financial quotations. Users who also hold Procurement / Operations Manager / FAD / Finance
 * roles keep full commercial visibility.
 */
export function isTechnicalOnlyViewer(roles: LocalPurchaseRole[]): boolean {
  return roles.includes('technical') && !roles.some((role) => COMMERCIAL_PRICE_VIEWER_ROLES.has(role))
}

/**
 * Classify a vendor quote attachment as 'technical' or 'financial'.
 * Legacy untagged files ("Vendor quote — ...") default to 'financial' so prices never leak to Technical Team.
 */
export function classifyVendorQuoteAttachment(
  description = '',
  explicitCategory?: string,
): VendorQuoteAttachmentCategory {
  const cat = String(explicitCategory ?? '').trim().toLowerCase()
  if (cat === 'technical') return 'technical'
  if (cat === 'financial') return 'financial'
  const text = String(description ?? '').trim()
  if (/^(?:\[technical\]|supporting technical\b|technical(?:\s+spec|\s+doc|\s+proposal|\s+evaluation|\s+compliance|\s+submission|\s*[-—:]))/i.test(text)) {
    return 'technical'
  }
  return 'financial'
}

const PRICE_LINE_KEYS = [
  'directUnitCost',
  'estimatedUnitPrice',
  'estimatedTotalPrice',
  'unitCost',
  'lineAmount',
  'amount',
  'invDiscountAmount',
] as const

function stripLinePrices(lines: unknown): unknown {
  if (!Array.isArray(lines)) return lines
  return lines.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry
    const copy = { ...(entry as Record<string, unknown>) }
    for (const key of PRICE_LINE_KEYS) delete copy[key]
    return copy
  })
}

function stripDocPrices(doc: Record<string, unknown> | undefined, redactSelectionReason = false): Record<string, unknown> | undefined {
  if (!doc || typeof doc !== 'object') return doc
  const copy: Record<string, unknown> = { ...doc }
  delete copy.amountIncludingVat
  delete copy.amountExclVat
  delete copy.advanceInvoiceAmount
  if (redactSelectionReason && copy.selectionReason) {
    copy.selectionReason = 'Hidden during technical evaluation'
  }
  if (Array.isArray(copy.lines)) {
    copy.lines = stripLinePrices(copy.lines)
  }
  return copy
}

/** Redact commercial/quoted pricing and selection amounts from the LPR chain for technical-only evaluators. */
export function redactLocalPurchaseChainForRole(
  chain: LocalPurchaseChain,
  roles: LocalPurchaseRole[],
): LocalPurchaseChain {
  if (!isTechnicalOnlyViewer(roles)) return chain
  return {
    ...chain,
    lpr: stripDocPrices(chain.lpr as Record<string, unknown> | undefined) as LocalPurchaseChain['lpr'],
    rfq: stripDocPrices(chain.rfq as Record<string, unknown> | undefined, true) as LocalPurchaseChain['rfq'],
    po: stripDocPrices(chain.po as Record<string, unknown> | undefined) as LocalPurchaseChain['po'],
  }
}

/**
 * Redact quoted amounts, line unit prices, and financial quotation attachments from vendor quotes
 * when viewed by a Technical-only user.
 */
export function redactVendorQuotesForRole(
  quotesPayload: Record<string, unknown>,
  roles: LocalPurchaseRole[],
): Record<string, unknown> {
  if (!isTechnicalOnlyViewer(roles)) return quotesPayload
  const rawQuotes = Array.isArray(quotesPayload.quotes) ? quotesPayload.quotes : []
  const quotes = rawQuotes.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry
    const q = { ...(entry as Record<string, unknown>) }
    delete q.quotedAmount
    delete q.vatPercent
    delete q.vatAmount
    delete q.totalAmount
    if (Array.isArray(q.lines)) {
      q.lines = q.lines.map((line) => {
        if (!line || typeof line !== 'object') return line
        const l = { ...(line as Record<string, unknown>) }
        delete l.unitPrice
        delete l.lineAmount
        return l
      })
    }
    if (Array.isArray(q.attachmentFiles)) {
      const technicalFiles = q.attachmentFiles.filter((file) => {
        if (!file || typeof file !== 'object') return false
        const f = file as Record<string, unknown>
        return classifyVendorQuoteAttachment(String(f.description ?? ''), String(f.category ?? '')) === 'technical'
      })
      q.attachmentFiles = technicalFiles
      q.attachments = technicalFiles.length
    } else {
      q.attachments = 0
    }
    return q
  })
  return { ...quotesPayload, quotes, hidePricing: true }
}
