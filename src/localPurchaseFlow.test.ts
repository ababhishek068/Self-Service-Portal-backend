import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  assertLocalPurchaseActionAllowed,
  cachedLocalPurchaseAccess,
  classifyVendorQuoteAttachment,
  clearLocalPurchaseAccessCache,
  hasBcLocalPurchaseRole,
  isTechnicalOnlyViewer,
  localPurchaseChainDocumentNos,
  localPurchaseCardEditable,
  localPurchaseEditing,
  localPurchaseNextActions,
  localPurchaseProgress,
  localPurchaseReceived,
  localPurchaseStepWaiting,
  localPurchaseStoreStep,
  normalizeLprVendors,
  parseBcLocalPurchaseRoles,
  redactLocalPurchaseChainForRole,
  redactVendorQuotesForRole,
  resolveLocalPurchaseAccess,
  LOCAL_PURCHASE_ACTIONS,
  type LocalPurchaseChain,
  type LocalPurchaseRole,
} from './localPurchaseFlow.js'
import { canModifyAttachmentsBeforeApproval, requestHasReceivedAnyApproval } from './staffModules.js'
import { isUuidLike, listAttachmentAudit, lookupRecordedAttachmentUploader, recordAttachmentAudit } from './attachmentAudit.js'
import { clearLprReturnNotification, getLprReturnOverlay, listActiveLprReturnsToStore, listPendingLprReturnNotifications, recordLprResubmitFromStore, recordLprReturnToStore } from './lprReturnStore.js'

describe('assertLocalPurchaseActionAllowed', () => {
  it('allows each workflow action for the BC setup role that owns it', () => {
    assert.equal(assertLocalPurchaseActionAllowed(['projectProcurement'], 'SUBMIT_LPR_OPS'), 'SUBMIT_LPR_OPS')
    assert.equal(assertLocalPurchaseActionAllowed(['operationsManager'], 'APPROVE_LPR_OPS', 'Checked'), 'APPROVE_LPR_OPS')
    assert.equal(assertLocalPurchaseActionAllowed(['fad'], 'APPROVE_LPR_FAD', 'Checked'), 'APPROVE_LPR_FAD')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'CONVERT_TO_RFQ'), 'CONVERT_TO_RFQ')
    assert.equal(assertLocalPurchaseActionAllowed(['projectProcurement'], 'CONVERT_TO_RFQ'), 'CONVERT_TO_RFQ')
    assert.equal(assertLocalPurchaseActionAllowed(['operationsManager'], 'APPROVE_RFQ_OPS', 'Checked'), 'APPROVE_RFQ_OPS')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'UPSERT_VENDOR_QUOTE', '', true), 'UPSERT_VENDOR_QUOTE')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'AUTO_SELECT_WINNER'), 'AUTO_SELECT_WINNER')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'SEND_FOR_OPS_REVIEW'), 'SEND_FOR_OPS_REVIEW')
    assert.equal(assertLocalPurchaseActionAllowed(['operationsManager'], 'SEND_TO_TECHNICAL', 'Checked'), 'SEND_TO_TECHNICAL')
    assert.equal(assertLocalPurchaseActionAllowed(['technical'], 'SUBMIT_TECHNICAL_REVIEW', 'change vendor'), 'SUBMIT_TECHNICAL_REVIEW')
    assert.equal(assertLocalPurchaseActionAllowed(['fad'], 'APPROVE_WINNER_FAD_FINAL', 'Checked'), 'APPROVE_WINNER_FAD_FINAL')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'CREATE_PO'), 'CREATE_PO')
    assert.equal(assertLocalPurchaseActionAllowed(['operationsManager'], 'APPROVE_PO_OPS', 'Checked'), 'APPROVE_PO_OPS')
    assert.equal(assertLocalPurchaseActionAllowed(['fad'], 'APPROVE_PO_FAD', 'Checked'), 'APPROVE_PO_FAD')
    assert.equal(assertLocalPurchaseActionAllowed(['operations'], 'POST_LOCAL_RECEIVE'), 'POST_LOCAL_RECEIVE')
    assert.equal(assertLocalPurchaseActionAllowed(['operationsManager'], 'APPROVE_INVOICE_OPS', 'Checked'), 'APPROVE_INVOICE_OPS')
    assert.equal(assertLocalPurchaseActionAllowed(['fad'], 'APPROVE_PAYMENT_FAD', 'Checked'), 'APPROVE_PAYMENT_FAD')
    assert.equal(
      assertLocalPurchaseActionAllowed(['financeChecker'], 'CLOSE_LPR_AFTER_PAYMENT', '', true),
      'CLOSE_LPR_AFTER_PAYMENT',
    )
    // BC 1.0.3.576: Send Back / Reject at every step, and Resubmit after a send back.
    assert.equal(assertLocalPurchaseActionAllowed(['fad'], 'SEND_BACK_LPR', 'Wrong qty'), 'SEND_BACK_LPR')
    assert.equal(assertLocalPurchaseActionAllowed(['operationsManager'], 'REJECT_RFQ', 'Not needed'), 'REJECT_RFQ')
    assert.equal(assertLocalPurchaseActionAllowed(['technical'], 'SEND_BACK_RFQ', 'Spec unclear'), 'SEND_BACK_RFQ')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'RESUBMIT_RFQ'), 'RESUBMIT_RFQ')
    assert.equal(assertLocalPurchaseActionAllowed(['fad'], 'REJECT_PO', 'Too costly'), 'REJECT_PO')
    assert.equal(assertLocalPurchaseActionAllowed(['financeChecker'], 'SEND_BACK_INVOICE', 'GRN mismatch'), 'SEND_BACK_INVOICE')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'RESUBMIT_INVOICE'), 'RESUBMIT_INVOICE')
  })

  it('asks for the service G/L account before the Operations Manager approves (BC 1.0.3.590)', () => {
    const chain: LocalPurchaseChain = {
      lpr: { no: 'ABH-PQ000092', lprStatus: 'Converted to RFQ', createdRfqNo: 'ABH-PQ000093' },
      rfq: { no: 'ABH-PQ000093', flowStage: 'PO Created', createdPoNo: 'ABH-PO000008' },
      po: {
        no: 'ABH-PO000008',
        flowStage: 'Pending Operations Manager PO',
        lines: [{ lineNo: 10000, needsGlAccount: true }],
      },
    }
    const officer = localPurchaseNextActions(chain, ['procurement'])
    assert.deepEqual(officer.filter((action) => action.allowed).map((action) => action.actionCode), ['SET_SERVICE_GL', 'CANCEL_PO'])
    const ops = localPurchaseNextActions(chain, ['operationsManager']).filter((action) => action.allowed)
    assert.deepEqual(ops.map((action) => action.actionCode), ['SEND_BACK_PO', 'REJECT_PO', 'CANCEL_PO'])
    assert.equal(
      localPurchaseNextActions(chain, ['financeChecker']).find((action) => action.actionCode === 'SET_SERVICE_GL')?.allowed,
      true,
    )
  })

  it('asks the store keeper to set the item before Post Receive (needsItemSetup)', () => {
    const chain: LocalPurchaseChain = {
      lpr: { no: 'ABH-PQ000092', lprStatus: 'Converted to RFQ', createdRfqNo: 'ABH-PQ000093' },
      rfq: { no: 'ABH-PQ000093', flowStage: 'PO Created', createdPoNo: 'ABH-PO000008' },
      po: { no: 'ABH-PO000008', flowStage: 'PO Released', lines: [{ lineNo: 10000, needsItemSetup: true }] },
    }
    assert.deepEqual(
      localPurchaseNextActions(chain, ['operations']).filter((action) => action.allowed).map((action) => action.actionCode),
      ['SET_RECEIVE_ITEM', 'PREPARE_LOCAL_RECEIVE'],
    )
  })

  it('BC 1.0.3.613: the Store Manager assigns the store before the store keeper receives', () => {
    const released = (storeAssigned: boolean, needsItemSetup = false): LocalPurchaseChain => ({
      lpr: { no: 'ABH-PQ000092', lprStatus: 'Converted to RFQ', createdRfqNo: 'ABH-PQ000093' },
      rfq: { no: 'ABH-PQ000093', flowStage: 'PO Created', createdPoNo: 'ABH-PO000008' },
      po: { no: 'ABH-PO000008', flowStage: 'PO Released', storeAssigned, lines: [{ lineNo: 10000, needsItemSetup }] },
    })
    const allowedFor = (chain: LocalPurchaseChain, roles: LocalPurchaseRole[]) =>
      localPurchaseNextActions(chain, roles).filter((action) => action.allowed).map((action) => action.actionCode)

    // Not assigned: only the Store Manager has a step; the store keeper waits.
    assert.deepEqual(allowedFor(released(false, true), ['storeManager']), ['ASSIGN_STORE', 'SET_RECEIVE_ITEM', 'CONFIRM_STORE'])
    assert.deepEqual(allowedFor(released(false), ['operations']), [])
    assert.equal(localPurchaseStoreStep(released(false)).waitingForStoreManager, true)
    assert.equal(localPurchaseEditing(released(false), ['operations']).receive, false)
    assert.deepEqual(
      localPurchaseNextActions(released(false), ['operations']).find((action) => action.actionCode === 'ASSIGN_STORE')?.ownerRoles,
      ['storeManager'],
    )

    // Assigned: the store keeper receives; the Store Manager has nothing more to do.
    assert.deepEqual(allowedFor(released(true), ['operations']), ['PREPARE_LOCAL_RECEIVE', 'POST_LOCAL_RECEIVE'])
    assert.deepEqual(allowedFor(released(true), ['storeManager']), [])
    assert.equal(localPurchaseEditing(released(true), ['operations']).receive, true)

    // Only the Store Manager may assign; ASSIGN_STORE needs the store.
    assert.throws(() => assertLocalPurchaseActionAllowed(['operations'], 'ASSIGN_STORE', '', true), /not authorized/)
    assert.throws(() => assertLocalPurchaseActionAllowed(['storeManager'], 'ASSIGN_STORE'), /payload is required/)
    assert.equal(assertLocalPurchaseActionAllowed(['storeManager'], 'confirm_store'), 'CONFIRM_STORE')
  })

  it('takes a comment of up to 250 characters (BC actionComment is Text[250])', () => {
    assert.equal(
      assertLocalPurchaseActionAllowed(['operationsManager'], 'APPROVE_LPR_OPS', 'x'.repeat(250)),
      'APPROVE_LPR_OPS',
    )
    assert.throws(
      () => assertLocalPurchaseActionAllowed(['operationsManager'], 'APPROVE_LPR_OPS', 'x'.repeat(251)),
      /250 characters/,
    )
  })

  it('rejects cross-role, a generic finance title, and missing comment/payload', () => {
    assert.throws(() => assertLocalPurchaseActionAllowed(['procurement'], 'APPROVE_LPR_FAD'), /not authorized/i)
    // A "finance" job title is not a BC setup role.
    assert.throws(() => assertLocalPurchaseActionAllowed(['finance'], 'APPROVE_LPR_FAD'), /not authorized/i)
    assert.throws(() => assertLocalPurchaseActionAllowed(['finance'], 'APPROVE_PAYMENT_FAD'), /not authorized/i)
    // Meeting 18 Oct: the PO and payment approvals moved off Finance Checker / CEO.
    assert.throws(() => assertLocalPurchaseActionAllowed(['financeChecker'], 'APPROVE_PO_OPS'), /not authorized/i)
    assert.throws(() => assertLocalPurchaseActionAllowed(['ceo'], 'APPROVE_PAYMENT_FAD'), /not authorized/i)
    assert.throws(() => assertLocalPurchaseActionAllowed(['procurement'], 'SEND_TO_TECHNICAL'), /not authorized/i)
    // Steps 20–21: the Store Keeper receives — Procurement no longer posts the GRN.
    assert.throws(() => assertLocalPurchaseActionAllowed(['procurement'], 'POST_LOCAL_RECEIVE'), /not authorized/i)
    assert.throws(() => assertLocalPurchaseActionAllowed(['operationsManager'], 'SUBMIT_LPR_OPS'), /not authorized/i)
    assert.throws(() => assertLocalPurchaseActionAllowed(['procurement'], 'UPSERT_VENDOR_QUOTE', '', false), /payload/i)
    assert.throws(() => assertLocalPurchaseActionAllowed(['financeChecker'], 'CLOSE_LPR_AFTER_PAYMENT', '', false), /payload/i)
    assert.throws(() => assertLocalPurchaseActionAllowed(['technical'], 'SUBMIT_TECHNICAL_REVIEW', ''), /comment/i)
  })

  it('needs a comment only to send back, reject, recommend or change the winner (BC 1.0.3.647)', () => {
    // ABH Operations feedback, Nov 2026: a routine approval goes through without a comment.
    const approvals: Array<[Parameters<typeof assertLocalPurchaseActionAllowed>[0], string]> = [
      [['operationsManager'], 'APPROVE_LPR_OPS'],
      [['fad'], 'APPROVE_LPR_FAD'],
      [['operationsManager'], 'APPROVE_RFQ_OPS'],
      [['operationsManager'], 'SEND_TO_TECHNICAL'],
      [['operationsManager'], 'SEND_FOR_FAD_APPROVAL'],
      [['fad'], 'APPROVE_WINNER_FAD_FINAL'],
      [['operationsManager'], 'APPROVE_PO_OPS'],
      [['financeChecker'], 'APPROVE_PO_FINANCE'],
      [['fad'], 'APPROVE_PO_FAD'],
      [['operationsManager'], 'APPROVE_INVOICE_OPS'],
      [['financeChecker'], 'VERIFY_PO_GRN_INVOICE'],
      [['fad'], 'APPROVE_PAYMENT_FAD'],
    ]
    for (const [roles, action] of approvals) {
      assert.equal(assertLocalPurchaseActionAllowed(roles, action), action)
      assert.equal(assertLocalPurchaseActionAllowed(roles, action, '  '), action)
      assert.equal(LOCAL_PURCHASE_ACTIONS[action].commentOptional, true, action)
      assert.notEqual(LOCAL_PURCHASE_ACTIONS[action].commentRequired, true, action)
    }

    // Sending back, rejecting, the technical recommendation and a changed winner keep their reason.
    const withReason: Array<[Parameters<typeof assertLocalPurchaseActionAllowed>[0], string]> = [
      [['operationsManager'], 'SEND_BACK_LPR'],
      [['fad'], 'REJECT_LPR'],
      [['operationsManager'], 'SEND_BACK_RFQ'],
      [['fad'], 'REJECT_RFQ'],
      [['financeChecker'], 'SEND_BACK_PO'],
      [['fad'], 'REJECT_PO'],
      [['operationsManager'], 'SEND_BACK_INVOICE'],
      [['technical'], 'SUBMIT_TECHNICAL_REVIEW'],
      [['fad'], 'SELECT_WINNER_FAD'],
    ]
    for (const [roles, action] of withReason) {
      assert.throws(() => assertLocalPurchaseActionAllowed(roles, action), /comment is required/i, action)
      assert.throws(() => assertLocalPurchaseActionAllowed(roles, action, '  '), /comment is required/i, action)
      assert.equal(assertLocalPurchaseActionAllowed(roles, action, 'Add the brand on line 2'), action)
    }
  })

  it('covers every documented Local Purchase SOAP action', () => {
    const expected = [
      'SUBMIT_LPR_OPS',
      'UPDATE_LPR_LINE',
      'UPDATE_LPR_HEADER',
      'ADD_LPR_LINE',
      'DELETE_LPR_LINE',
      'UPDATE_RFQ_HEADER',
      'UPDATE_RFQ_LINE',
      'ADD_RFQ_LINE',
      'DELETE_RFQ_LINE',
      'DELETE_VENDOR_QUOTE',
      'UPDATE_PO_HEADER',
      'UPDATE_PO_LINE',
      'ADD_PO_LINE',
      'DELETE_PO_LINE',
      'UPDATE_PO_RECEIVE',
      'APPROVE_LPR_OPS',
      'APPROVE_LPR_FAD',
      'REJECT_LPR',
      'CONVERT_TO_RFQ',
      'APPROVE_RFQ_OPS',
      'UPSERT_VENDOR_QUOTE',
      'AUTO_SELECT_WINNER',
      'SEND_FOR_OPS_REVIEW',
      'SEND_TO_TECHNICAL',
      'SEND_FOR_FAD_APPROVAL',
      'SUBMIT_TECHNICAL_REVIEW',
      'SELECT_WINNER_FAD',
      'APPROVE_WINNER_FAD_FINAL',
      'CREATE_PO',
      'APPROVE_PO_OPS',
      'APPROVE_PO_FAD',
      'PREPARE_LOCAL_RECEIVE',
      'CREATE_LOCAL_INVOICE',
      'APPROVE_INVOICE_OPS',
      'VERIFY_PO_GRN_INVOICE',
      'APPROVE_PAYMENT_FAD',
      'CLOSE_LPR_AFTER_PAYMENT',
      'FIX_LOCAL_CURRENCY',
      'POST_LOCAL_RECEIVE',
      'SEND_BACK_RFQ',
      'SEND_BACK_PO',
      'RESUBMIT_PO',
    ]
    for (const action of expected) {
      assert.ok(LOCAL_PURCHASE_ACTIONS[action], `missing ${action}`)
    }
  })
})

/** Demo chain from the UAT recording: ABH-SR000159 → ABH-PQ000092 → ABH-PQ000093 → PO. */
function demoChain(stage: {
  lprStatus?: string
  lprStage?: string
  rfqStage?: string
  poStage?: string
}): LocalPurchaseChain {
  const chain: LocalPurchaseChain = {
    storeRequisitionNo: 'ABH-SR000159',
    lpr: {
      no: 'ABH-PQ000092',
      lprStatus: stage.lprStatus ?? 'Converted to RFQ',
      flowStage: stage.lprStage ?? stage.poStage ?? stage.rfqStage ?? '',
      createdRfqNo: stage.rfqStage ? 'ABH-PQ000093' : '',
    },
  }
  if (stage.rfqStage) {
    chain.rfq = {
      no: 'ABH-PQ000093',
      flowStage: stage.rfqStage,
      createdPoNo: stage.poStage ? 'ABH-PO000008' : '',
    }
  }
  if (stage.poStage) chain.po = { no: 'ABH-PO000008', flowStage: stage.poStage }
  return chain
}

const ALL_ROLES: LocalPurchaseRole[] = [
  'operations',
  'operationsManager',
  'procurement',
  'fad',
  'technical',
  'financeChecker',
  'ceo',
]

function step(chain: LocalPurchaseChain, role: LocalPurchaseRole) {
  const actions = localPurchaseNextActions(chain, [role])
  const mine = actions.filter((action) => action.allowed).map((action) => `${action.actionCode}@${action.documentNo}`)
  const others = ALL_ROLES.filter((other) => other !== role).flatMap((other) =>
    localPurchaseNextActions(chain, [other])
      .filter((action) => action.allowed && !action.ownerRoles.includes(role))
      .map((action) => action.actionCode),
  )
  return { mine, others }
}

describe('localPurchaseNextActions — 26-step workflow (meeting 18 Oct)', () => {
  // Stage names are the BC captions (PortalLocalPurchaseChain sends Format(Flow Stage)).
  it('walks SR → LPR (Ops, FAD) → RFQ (Ops) → quotes → evaluation (Ops) → FAD Final → PO (Ops, FAD) → GRN → invoice (Ops, Finance) → F&A pay → close', () => {
    // 7 Procurement Officer prepares the LPR (Draft) and submits it to the Operations Manager (or returns to Store)
    let s = step(demoChain({ lprStatus: 'Draft', lprStage: 'LPR Draft' }), 'procurement')
    assert.deepEqual(s.mine, [
      'UPDATE_LPR_LINE@ABH-PQ000092',
      'SUBMIT_LPR_OPS@ABH-PQ000092',
      'SEND_BACK_LPR_TO_STORE@ABH-PQ000092',
      'CANCEL_LPR@ABH-PQ000092',
    ])
    assert.deepEqual(s.others, [])
    assert.deepEqual(step(demoChain({ lprStatus: 'Draft', lprStage: 'LPR Draft' }), 'operationsManager').mine, [])

    // 8 Operations Manager approves the LPR
    s = step(demoChain({ lprStatus: 'Pending Operations Manager', lprStage: 'Pending Operations Manager' }), 'operationsManager')
    assert.deepEqual(s.mine, [
      'APPROVE_LPR_OPS@ABH-PQ000092',
      'SEND_BACK_LPR@ABH-PQ000092',
      'SEND_BACK_LPR_TO_STORE@ABH-PQ000092',
      'REJECT_LPR@ABH-PQ000092',
      'CANCEL_LPR@ABH-PQ000092',
    ])
    assert.deepEqual(s.others, [])
    assert.deepEqual(
      step(demoChain({ lprStatus: 'Pending Operations Manager', lprStage: 'Pending Operations Manager' }), 'fad').mine,
      [],
    )

    // 9 F&A approves the LPR
    s = step(demoChain({ lprStatus: 'Pending Finance & Admin', lprStage: 'Pending FAD' }), 'fad')
    assert.deepEqual(s.mine, [
      'APPROVE_LPR_FAD@ABH-PQ000092',
      'SEND_BACK_LPR@ABH-PQ000092',
      'SEND_BACK_LPR_TO_STORE@ABH-PQ000092',
      'REJECT_LPR@ABH-PQ000092',
      'CANCEL_LPR@ABH-PQ000092',
    ])
    assert.deepEqual(s.others, [])

    // 10 Procurement prepares the RFQ
    s = step(demoChain({ lprStatus: 'Approved', lprStage: 'Ready for RFQ' }), 'procurement')
    assert.deepEqual(s.mine, ['CONVERT_TO_RFQ@ABH-PQ000092', 'CANCEL_LPR@ABH-PQ000092'])
    // BC 1.0.3.588 (UAT-2): the RFQ is a draft until Procurement submits it to the Operations Manager.
    s = step(demoChain({ rfqStage: 'RFQ Draft' }), 'procurement')
    assert.deepEqual(s.mine, ['SUBMIT_RFQ_OPS@ABH-PQ000093', 'CANCEL_RFQ@ABH-PQ000093'])
    assert.deepEqual(step(demoChain({ rfqStage: 'RFQ Draft' }), 'operationsManager').mine, [])

    // 11 Operations Manager approves the RFQ before quotations
    s = step(demoChain({ rfqStage: 'Pending Operations Manager RFQ' }), 'operationsManager')
    assert.deepEqual(s.mine, [
      'APPROVE_RFQ_OPS@ABH-PQ000093',
      'SEND_BACK_RFQ@ABH-PQ000093',
      'REJECT_RFQ@ABH-PQ000093',
      'CANCEL_RFQ@ABH-PQ000093',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'Pending Operations Manager RFQ' }), 'procurement').mine, ['CANCEL_RFQ@ABH-PQ000093'])
    // Sent back before quotations: Procurement corrects the RFQ and resubmits it
    assert.deepEqual(step(demoChain({ rfqStage: 'RFQ Returned to Procurement' }), 'procurement').mine, [
      'RESUBMIT_RFQ@ABH-PQ000093',
      'CANCEL_RFQ@ABH-PQ000093',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'RFQ Returned to Procurement' }), 'operationsManager').mine, [])

    // 12–13 Procurement: quotes, evaluation (winner), send for Ops review
    s = step(demoChain({ rfqStage: 'RFQ Open' }), 'procurement')
    assert.deepEqual(s.mine, ['UPSERT_VENDOR_QUOTE@ABH-PQ000093', 'AUTO_SELECT_WINNER@ABH-PQ000093', 'CANCEL_RFQ@ABH-PQ000093'])
    s = step(demoChain({ rfqStage: 'Winner Selected' }), 'procurement')
    assert.ok(s.mine.includes('SEND_FOR_OPS_REVIEW@ABH-PQ000093'))
    assert.ok(s.mine.includes('CANCEL_RFQ@ABH-PQ000093'))
    assert.ok(!s.mine.some((code) => code.startsWith('SEND_TO_TECHNICAL')), 'Technical routing is the Ops Manager')
    assert.ok(!s.mine.some((code) => code.startsWith('CREATE_PO')), 'no Create PO before FAD Final')

    // 14 Operations Manager: Technical if required, else FAD; or send back
    s = step(demoChain({ rfqStage: 'Pending Operations Manager Evaluation' }), 'operationsManager')
    assert.deepEqual(s.mine, [
      'SEND_TO_TECHNICAL@ABH-PQ000093',
      'SEND_FOR_FAD_APPROVAL@ABH-PQ000093',
      'SEND_BACK_RFQ@ABH-PQ000093',
      'REJECT_RFQ@ABH-PQ000093',
      'CANCEL_RFQ@ABH-PQ000093',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'Pending Operations Manager Evaluation' }), 'fad').mine, [])

    // 15 Technical (optional)
    s = step(demoChain({ rfqStage: 'Pending Technical' }), 'technical')
    assert.deepEqual(s.mine, ['SUBMIT_TECHNICAL_REVIEW@ABH-PQ000093', 'SEND_BACK_RFQ@ABH-PQ000093', 'REJECT_RFQ@ABH-PQ000093'])

    // 16 FAD final supplier approval
    s = step(demoChain({ rfqStage: 'Pending FAD Final' }), 'fad')
    assert.ok(s.mine.includes('SELECT_WINNER_FAD@ABH-PQ000093'))
    assert.ok(s.mine.includes('APPROVE_WINNER_FAD_FINAL@ABH-PQ000093'))
    assert.ok(s.mine.includes('SEND_BACK_RFQ@ABH-PQ000093'))
    assert.ok(s.mine.includes('REJECT_RFQ@ABH-PQ000093'))
    assert.ok(s.mine.includes('CANCEL_RFQ@ABH-PQ000093'))
    assert.deepEqual(step(demoChain({ rfqStage: 'Pending FAD Final' }), 'operationsManager').mine, [])

    // 17 Procurement prepares the PO
    s = step(demoChain({ rfqStage: 'Ready for PO' }), 'projectProcurement')
    assert.deepEqual(s.mine, ['CREATE_PO@ABH-PQ000093', 'CANCEL_RFQ@ABH-PQ000093'])
    // LPR-UAT-2 Test Issues-3: FAD may still send it back, but the RFQ is not waiting for FAD (bell).
    assert.deepEqual(step(demoChain({ rfqStage: 'Ready for PO' }), 'fad').mine, [
      'SEND_BACK_RFQ@ABH-PQ000093',
      'REJECT_RFQ@ABH-PQ000093',
      'CANCEL_RFQ@ABH-PQ000093',
    ])
    assert.equal(localPurchaseStepWaiting(localPurchaseNextActions(demoChain({ rfqStage: 'Ready for PO' }), ['fad'])), false)
    assert.equal(
      localPurchaseStepWaiting(localPurchaseNextActions(demoChain({ rfqStage: 'Ready for PO' }), ['projectProcurement'])),
      true,
    )
    assert.equal(
      localPurchaseStepWaiting(localPurchaseNextActions(demoChain({ rfqStage: 'Pending FAD Final' }), ['fad'])),
      true,
    )

    // BC 1.0.3.597 (UAT-2): the PO starts as a draft; Procurement completes it and submits it first.
    s = step(demoChain({ rfqStage: 'PO Created', poStage: 'PO Draft' }), 'projectProcurement')
    assert.deepEqual(s.mine, ['SUBMIT_PO_OPS@ABH-PO000008', 'CANCEL_PO@ABH-PO000008'])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'PO Draft' }), 'operationsManager').mine, ['REJECT_PO@ABH-PO000008'])

    // 18 Operations Manager approves the PO, 19 then FAD
    s = step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Operations Manager PO' }), 'operationsManager')
    assert.deepEqual(s.mine, [
      'APPROVE_PO_OPS@ABH-PO000008',
      'SEND_BACK_PO@ABH-PO000008',
      'REJECT_PO@ABH-PO000008',
      'CANCEL_PO@ABH-PO000008',
    ])
    // BC lets FAD send a PO back only from Pending FAD PO, not at the Operations Manager's step.
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Operations Manager PO' }), 'fad').mine, [])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Finance PO' }), 'financeChecker').mine, [])
    // BC 1.0.3.592 (UAT-2): Finance reviews the PO between the Operations Manager and FAD.
    s = step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Finance Review PO' }), 'financeChecker')
    assert.deepEqual(s.mine, [
      'APPROVE_PO_FINANCE@ABH-PO000008',
      'SEND_BACK_PO@ABH-PO000008',
      'REJECT_PO@ABH-PO000008',
      'CANCEL_PO@ABH-PO000008',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Finance Review PO' }), 'fad').mine, [])
    s = step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending FAD PO' }), 'fad')
    assert.deepEqual(s.mine, [
      'APPROVE_PO_FAD@ABH-PO000008',
      'SEND_BACK_PO@ABH-PO000008',
      'REJECT_PO@ABH-PO000008',
      'CANCEL_PO@ABH-PO000008',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending FAD PO' }), 'operationsManager').mine, [])

    // 20–21 Store Keeper receives and records the GRN
    s = step(demoChain({ rfqStage: 'PO Created', poStage: 'PO Released' }), 'operations')
    assert.deepEqual(s.mine, ['PREPARE_LOCAL_RECEIVE@ABH-PO000008', 'POST_LOCAL_RECEIVE@ABH-PO000008'])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'PO Released' }), 'procurement').mine, [
      'FIX_LOCAL_CURRENCY@ABH-PO000008',
    ])

    // Issue after LPR receive (Store Keeper) + 22 Procurement prepares the invoice
    s = step(demoChain({ rfqStage: 'PO Created', poStage: 'Goods Received' }), 'operations')
    assert.deepEqual(s.mine, ['ISSUE_AFTER_LPR@ABH-SR000159'])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Goods Received' }), 'procurement').mine, [
      'CREATE_LOCAL_INVOICE@ABH-PO000008',
    ])

    // 23 Operations Manager checks the invoice, 24 Finance verifies PO + GRN + Invoice
    assert.deepEqual(
      step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Operations Manager Invoice' }), 'operationsManager').mine,
      ['APPROVE_INVOICE_OPS@ABH-PO000008', 'SEND_BACK_INVOICE@ABH-PO000008'],
    )
    assert.deepEqual(
      step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Operations Manager Invoice' }), 'financeChecker').mine,
      [],
    )
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending Invoice Check' }), 'financeChecker').mine, [
      'VERIFY_PO_GRN_INVOICE@ABH-PO000008',
      'SEND_BACK_INVOICE@ABH-PO000008',
    ])
    // An invoice step sent the invoice back: Procurement corrects it and resubmits
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Invoice Returned to Procurement' }), 'procurement').mine, [
      'RESUBMIT_INVOICE@ABH-PO000008',
    ])

    // 25 F&A approves payment, 26 Finance pays and closes
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending F&A Payment Approval' }), 'fad').mine, [
      'APPROVE_PAYMENT_FAD@ABH-PO000008',
      'SEND_BACK_INVOICE@ABH-PO000008',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending F&A Payment Approval' }), 'ceo').mine, [])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Payment Approved' }), 'financeChecker').mine, [
      'CLOSE_LPR_AFTER_PAYMENT@ABH-PO000008',
    ])
    const closed = localPurchaseNextActions(demoChain({ rfqStage: 'PO Created', poStage: 'LPR Closed' }), ALL_ROLES)
    assert.deepEqual(closed.map((action) => action.actionCode), ['ISSUE_AFTER_LPR'])
  })

  it('still maps BC member names (older captions) to the same steps', () => {
    assert.deepEqual(step(demoChain({ rfqStage: 'Pending Ops RFQ' }), 'operationsManager').mine, [
      'APPROVE_RFQ_OPS@ABH-PQ000093',
      'SEND_BACK_RFQ@ABH-PQ000093',
      'REJECT_RFQ@ABH-PQ000093',
      'CANCEL_RFQ@ABH-PQ000093',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'RFQ Returned' }), 'procurement').mine, [
      'RESUBMIT_RFQ@ABH-PQ000093',
      'CANCEL_RFQ@ABH-PQ000093',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Invoice Returned' }), 'procurement').mine, [
      'RESUBMIT_INVOICE@ABH-PO000008',
    ])
    assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage: 'Pending CEO Payment' }), 'fad').mine, [
      'APPROVE_PAYMENT_FAD@ABH-PO000008',
      'SEND_BACK_INVOICE@ABH-PO000008',
    ])
    assert.deepEqual(step(demoChain({ lprStatus: 'Pending Operations', lprStage: 'Pending Operations' }), 'operationsManager').mine, [
      'APPROVE_LPR_OPS@ABH-PQ000092',
      'SEND_BACK_LPR@ABH-PQ000092',
      'SEND_BACK_LPR_TO_STORE@ABH-PQ000092',
      'REJECT_LPR@ABH-PQ000092',
      'CANCEL_LPR@ABH-PQ000092',
    ])
  })

  it('never lets the CEO or Technical run PO steps, nor the Store Keeper approve', () => {
    for (const poStage of ['Pending Operations Manager PO', 'Pending FAD PO', 'PO Released']) {
      for (const role of ['ceo', 'technical'] as LocalPurchaseRole[]) {
        assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage }), role).mine, [])
      }
    }
    for (const poStage of ['Pending Operations Manager PO', 'Pending FAD PO']) {
      assert.deepEqual(step(demoChain({ rfqStage: 'PO Created', poStage }), 'operations').mine, [])
    }
  })

  it('lists chain document numbers for the POST guard', () => {
    const nos = localPurchaseChainDocumentNos(demoChain({ rfqStage: 'PO Created', poStage: 'PO Released' }))
    assert.deepEqual([...new Set(nos)].sort(), ['ABH-PO000008', 'ABH-PQ000092', 'ABH-PQ000093'])
  })

  it('lets the LPR card be edited only where the BC card does', () => {
    const lpr = (lprStatus: string, status: string, createdRfqNo = '') => ({
      storeRequisitionNo: 'ABH-SR000210',
      lpr: { no: 'ABH-PQ000111', lprStatus, status, createdRfqNo },
    })
    assert.equal(localPurchaseCardEditable(lpr('Draft', 'Open')), true)
    assert.equal(localPurchaseCardEditable(lpr('Draft', 'Released')), false)
    assert.equal(localPurchaseCardEditable(lpr('Pending Operations Manager', 'Open')), false)
    assert.equal(localPurchaseCardEditable(lpr('Pending Finance & Admin', 'Open')), false)
    assert.equal(localPurchaseCardEditable(lpr('Approved', 'Released')), true)
    assert.equal(localPurchaseCardEditable(lpr('Approved', 'Released', 'ABH-PQ000112')), false)
    assert.equal(localPurchaseCardEditable(lpr('Converted to RFQ', 'Released', 'ABH-PQ000112')), false)
    assert.equal(localPurchaseCardEditable({}), false)
  })

  it('opens the Local RFQ, PO and receive edits only where BC does, for the owning role', () => {
    const chain = (rfqLocked: boolean | undefined, poStage = '', poLocked?: boolean): LocalPurchaseChain => ({
      lpr: { no: 'ABH-PQ000092', lprStatus: 'Converted to RFQ', status: 'Released', createdRfqNo: 'ABH-PQ000093' },
      rfq: { no: 'ABH-PQ000093', flowStage: 'RFQ Open', linesLocked: rfqLocked, ...(rfqLocked === undefined ? {} : { lines: [] }) },
      ...(poStage
        ? { po: { no: 'ABH-PO000008', flowStage: poStage, linesLocked: poLocked, ...(poLocked === undefined ? {} : { lines: [] }) } }
        : {}),
    })
    const procurement: LocalPurchaseRole[] = ['procurement']
    assert.deepEqual(localPurchaseEditing(chain(false), procurement), { lpr: false, rfq: true, po: false, receive: false })
    assert.equal(localPurchaseEditing(chain(true), procurement).rfq, false)
    // BC before 1.0.3.569 sends no lock state or lines: nothing opens.
    assert.equal(localPurchaseEditing(chain(undefined), procurement).rfq, false)
    assert.equal(localPurchaseEditing(chain(false), ['operationsManager']).rfq, false)
    assert.equal(localPurchaseEditing(chain(true, 'PO Created', false), procurement).po, true)
    assert.equal(localPurchaseEditing(chain(true, 'Pending FAD PO', true), procurement).po, false)
    assert.equal(localPurchaseEditing(chain(true, 'PO Released', true), ['operations']).receive, true)
    assert.equal(localPurchaseEditing(chain(true, 'PO Released', true), procurement).receive, false)
    assert.equal(localPurchaseEditing(chain(true, 'Goods Received', true), ['operations']).receive, false)
  })

  it('reports the BC step on the store requisition, and received only after the GRN', () => {
    const draft = demoChain({ lprStatus: 'Draft', lprStage: 'LPR Draft' })
    draft.lpr = {
      ...draft.lpr,
      processStep: '2. Procurement Officer prepares the LPR, then Submit to Operations Manager',
      assignedProcUserId: 'TSION_GEREMEW',
    }
    assert.deepEqual(localPurchaseProgress(draft), {
      lprNo: 'ABH-PQ000092',
      lprStatus: 'Draft',
      assignedProcUserId: 'TSION_GEREMEW',
      currentDocumentNo: 'ABH-PQ000092',
      flowStage: 'LPR Draft',
      processStep: '2. Procurement Officer prepares the LPR, then Submit to Operations Manager',
      received: false,
    })
    assert.equal(localPurchaseProgress(demoChain({ rfqStage: 'PO Created', poStage: 'PO Released' })).received, false)
    const received = localPurchaseProgress(demoChain({ rfqStage: 'PO Created', poStage: 'Goods Received' }))
    assert.equal(received.received, true)
    assert.equal(received.currentDocumentNo, 'ABH-PO000008')
  })
})

describe('localPurchaseEditing — the approver at the PO step (BC 1.0.3.598)', () => {
  const chainAt = (poEditingRole: string): LocalPurchaseChain => ({
    lpr: { no: 'ABH-PQ000125', lprStatus: 'Converted to RFQ' },
    rfq: { no: 'ABH-PQ000126', flowStage: 'PO Created', createdPoNo: 'ABH-PO000011' },
    po: { no: 'ABH-PO000011', flowStage: 'Pending Finance Review PO', linesLocked: 'true', poEditingRole, lines: [] },
  })

  it('lets the Finance Checker edit at the Finance review, not Procurement', () => {
    assert.equal(localPurchaseEditing(chainAt('financeChecker'), ['financeChecker']).po, true)
    assert.equal(localPurchaseEditing(chainAt('financeChecker'), ['procurement']).po, false)
    assert.equal(localPurchaseEditing(chainAt('financeChecker'), ['fad']).po, false)
  })

  it('locks the PO for everyone once BC sends no editing role', () => {
    assert.equal(localPurchaseEditing(chainAt(''), ['financeChecker']).po, false)
    assert.equal(localPurchaseEditing(chainAt(''), ['fad']).po, false)
  })
})

describe('Local Purchase access from Business Central', () => {
  beforeEach(() => clearLocalPurchaseAccessCache())
  const fadUser = { userID: 'ADMIN', jobTitle: 'Director' }
  const keeper = { userID: 'IT_KEEPER', jobTitle: 'Store Keeper' }

  it('parses the BC roles response and drops unknown names', () => {
    assert.deepEqual(parseBcLocalPurchaseRoles('{"roles":["fad","FinanceChecker","boss"]}'), ['fad', 'financeChecker'])
    assert.deepEqual(parseBcLocalPurchaseRoles('{"roles":["operationsManager","projectProcurement"]}'), [
      'operationsManager',
      'projectProcurement',
    ])
    assert.throws(() => parseBcLocalPurchaseRoles('{"nope":1}'), /invalid/i)
  })

  it('is enabled with BC setup roles when BC has PortalLocalPurchaseRoles', async () => {
    const calls: Array<Record<string, unknown>> = []
    const soap = async (_method: string, params: Record<string, unknown>) => {
      calls.push(params)
      return { returnValue: '{"roles":["fad"]}' }
    }
    const access = await resolveLocalPurchaseAccess(fadUser, soap, 1_000)
    assert.deepEqual(access, { enabled: true, roles: ['fad'] })
    assert.deepEqual(calls, [{ actorUserID: 'ADMIN' }])
    assert.equal(hasBcLocalPurchaseRole(cachedLocalPurchaseAccess(fadUser, 2_000)), true)
  })

  it('stays off (382 behaviour) when BC 1.0.3.310 lacks the method, and caches for a minute', async () => {
    let calls = 0
    const soap = async () => {
      calls += 1
      throw new Error('Business Central SOAP fault: method PortalLocalPurchaseRoles not found')
    }
    const first = await resolveLocalPurchaseAccess(fadUser, soap, 1_000)
    assert.equal(first.enabled, false)
    assert.deepEqual(first.roles, [])
    await resolveLocalPurchaseAccess(fadUser, soap, 30_000)
    assert.equal(calls, 1)
    await resolveLocalPurchaseAccess(fadUser, soap, 70_000)
    assert.equal(calls, 2)
    assert.equal(hasBcLocalPurchaseRole(cachedLocalPurchaseAccess(fadUser, 70_500)), false)
  })

  it('adds the Store Keeper role only while Local Purchase is enabled', async () => {
    const on = await resolveLocalPurchaseAccess(keeper, async () => ({ returnValue: '{"roles":[]}' }), 1_000)
    assert.deepEqual(on.roles, ['operations'])
    assert.equal(hasBcLocalPurchaseRole(on), false)
    clearLocalPurchaseAccessCache()
    const off = await resolveLocalPurchaseAccess(keeper, async () => { throw new Error('missing') }, 1_000)
    assert.deepEqual(off.roles, [])
  })

  it('never asks BC without a linked BC user id', async () => {
    let called = false
    const access = await resolveLocalPurchaseAccess({ userID: '' }, async () => { called = true; return {} }, 1_000)
    assert.equal(access.enabled, false)
    assert.equal(called, false)
  })
})

describe('normalizeLprVendors', () => {
  it('reads codeunit and OData vendor rows, skipping blanks and duplicates', () => {
    assert.deepEqual(
      normalizeLprVendors([
        { no: 'ABH-VEN000001', name: ' Alpha Supplies ' },
        { No: 'ABH-VEN000002', Name: 'Beta Trading' },
        { no: 'abh-ven000001', name: 'Duplicate' },
        { no: '', name: 'No number' },
        null,
      ]),
      [
        { no: 'ABH-VEN000001', name: 'Alpha Supplies' },
        { no: 'ABH-VEN000002', name: 'Beta Trading' },
      ],
    )
    assert.deepEqual(normalizeLprVendors(undefined), [])
  })
})

describe('Pay before delivery LPR workflow (BC 1.0.3.690 & 1.0.3.697 Cashier step 20)', () => {
  const payBeforeChain = (
    poStage: string,
    extra: Partial<NonNullable<LocalPurchaseChain['po']>> = {},
    receipts: Array<Record<string, unknown>> = [],
  ): LocalPurchaseChain => ({
    storeRequisitionNo: 'ABH-SR000159',
    lpr: { no: 'ABH-PQ000092', lprStatus: 'Converted to RFQ', createdRfqNo: 'ABH-PQ000093' },
    rfq: { no: 'ABH-PQ000093', flowStage: 'PO Created', createdPoNo: 'ABH-PO000008' },
    po: {
      no: 'ABH-PO000008',
      flowStage: poStage,
      payBeforeDelivery: true,
      storeAssigned: true,
      lines: [{ lineNo: 10000, needsGlAccount: false, needsItemSetup: false }],
      ...extra,
    },
    receipts,
  })

  it('parses cashier role from BC PortalLocalPurchaseRoles', () => {
    assert.deepEqual(parseBcLocalPurchaseRoles('{"roles":["cashier","financeChecker"]}'), [
      'cashier',
      'financeChecker',
    ])
    assert.equal(hasBcLocalPurchaseRole({ enabled: true, roles: ['cashier'] }), true)
  })

  it('walks steps 16-25: advance invoice → Ops → Finance → FAD → Cashier creates PV → COO/Cashier → GRN → Finance final invoice / refund', () => {
    // Step 16: Procurement submits supplier advance invoice; Store Manager can assign store concurrently.
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Pending Advance Invoice', { storeAssigned: false }), ['procurement'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['SUBMIT_ADVANCE_INVOICE', 'FIX_LOCAL_CURRENCY'],
    )
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Pending Advance Invoice', { storeAssigned: false }), ['storeManager'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['ASSIGN_STORE', 'CONFIRM_STORE'],
    )

    // Step 17-19: Ops -> Finance -> FAD, and NOT received yet (no ISSUE_AFTER_LPR!).
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Pending Ops Invoice'), ['operationsManager'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['APPROVE_INVOICE_OPS', 'SEND_BACK_INVOICE'],
    )
    assert.equal(localPurchaseReceived(payBeforeChain('Pending Ops Invoice')), false)

    // Invoice returned -> Procurement resubmits advance invoice.
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Invoice Returned'), ['procurement'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['RESUBMIT_ADVANCE_INVOICE'],
    )

    // Step 18-19: Finance verifies PO = invoice; FAD approves payment.
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Pending Invoice Check'), ['financeChecker'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['VERIFY_PO_GRN_INVOICE', 'SEND_BACK_INVOICE'],
    )
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Pending CEO Payment'), ['fad'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['APPROVE_PAYMENT_FAD', 'SEND_BACK_INVOICE'],
    )

    // Step 20 (BC 1.0.3.697): Cashier creates Advance Payment Voucher; Finance Checker is blocked.
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Payment Approved'), ['cashier'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['CREATE_ADVANCE_PV'],
    )
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Payment Approved'), ['financeChecker'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      [],
    )
    assert.throws(
      () => assertLocalPurchaseActionAllowed(['financeChecker'], 'CREATE_ADVANCE_PV', ''),
      /not authorized/i,
    )
    assert.equal(assertLocalPurchaseActionAllowed(['cashier'], 'CREATE_ADVANCE_PV', ''), 'CREATE_ADVANCE_PV')

    // Steps 21-22: Advance PV Created waits in BC for COO approval & Cashier PV posting.
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Advance PV Created'), ['cashier', 'financeChecker', 'fad'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      [],
    )

    // Step 23: Paid - Awaiting Goods -> Store Keeper receives (and Finance Checker can record refund if short).
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Paid - Awaiting Goods'), ['operations'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['PREPARE_LOCAL_RECEIVE', 'POST_LOCAL_RECEIVE'],
    )
    assert.equal(
      localPurchaseEditing(payBeforeChain('Paid - Awaiting Goods'), ['operations']).receive,
      true,
    )
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Paid - Awaiting Goods'), ['financeChecker'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['CLOSE_ADVANCE_WITH_REFUND', 'FIX_LOCAL_CURRENCY'],
    )
    assert.equal(localPurchaseReceived(payBeforeChain('Paid - Awaiting Goods')), false)

    // Step 24: Goods Received -> Finance Checker posts final invoice (advance deducted), Store Keeper issues GIV.
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Goods Received'), ['financeChecker'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['POST_ADVANCE_FINAL_INVOICE'],
    )
    assert.deepEqual(
      localPurchaseNextActions(payBeforeChain('Goods Received'), ['operations'])
        .filter((a) => a.allowed)
        .map((a) => a.actionCode),
      ['ISSUE_AFTER_LPR'],
    )

    // Partial delivery back at Paid - Awaiting Goods with a prior receipt still allows ISSUE_AFTER_LPR.
    assert.equal(
      localPurchaseReceived(payBeforeChain('Paid - Awaiting Goods', { finalInvoiceCount: 1 }, [{ no: 'GRN-1' }])),
      true,
    )
    // Closed via full refund (0 receipts) does not offer ISSUE_AFTER_LPR.
    assert.equal(localPurchaseReceived(payBeforeChain('LPR Closed', { finalInvoiceCount: 0 }, [])), false)
  })
})

describe('LPR Operation Team attachment visibility & Technical Team price redaction', () => {
  it('detects technical-only evaluators separately from commercial approvers', () => {
    assert.equal(isTechnicalOnlyViewer(['technical']), true)
    assert.equal(isTechnicalOnlyViewer(['operationsManager']), false)
    assert.equal(isTechnicalOnlyViewer(['procurement']), false)
    assert.equal(isTechnicalOnlyViewer(['operationsManager', 'technical']), false)
    assert.equal(isTechnicalOnlyViewer(['fad']), false)
  })

  it('classifies supporting technical docs vs financial quotations (including legacy files)', () => {
    assert.equal(classifyVendorQuoteAttachment('Supporting Technical Document — datasheet.pdf'), 'technical')
    assert.equal(classifyVendorQuoteAttachment('Technical Specification — brochure.pdf'), 'technical')
    assert.equal(classifyVendorQuoteAttachment('Financial Quotation — quote.pdf'), 'financial')
    // Legacy vendor quote uploads default to financial so prices never leak to Technical Team.
    assert.equal(classifyVendorQuoteAttachment('Vendor quote — quote.pdf'), 'financial')
  })

  it('hides quoted prices and financial quotations from Technical-only viewers while keeping them for Operations Manager', () => {
    const sampleQuotes = {
      rfqNo: 'ABH-PQ000130',
      quotes: [
        {
          rfqNo: 'ABH-PQ000130',
          lineNo: 10000,
          vendorNo: 'V001',
          vendorName: 'Ethio Tech PLC',
          vendorQuoteNo: 'Q-101',
          quotedAmount: 50000,
          vatPercent: 15,
          vatAmount: 7500,
          totalAmount: 57500,
          leadTimeDays: 5,
          quoteDate: '2026-12-10',
          rank: 1,
          selected: true,
          notes: 'Meets ISO spec',
          lines: [
            {
              rfqLineNo: 10000,
              description: 'Laptop i7',
              specification: '16GB RAM, 512GB SSD',
              unitOfMeasure: 'PCS',
              quantity: 2,
              unitPrice: 25000,
              lineAmount: 50000,
              remarks: '',
            },
          ],
          attachments: 2,
          attachmentFiles: [
            {
              id: '1',
              fileName: 'price-quote.pdf',
              fileType: 'application/pdf',
              size: 1024,
              description: 'Financial Quotation — price-quote.pdf',
              category: 'financial',
              uploadedAt: '2026-12-10',
            },
            {
              id: '2',
              fileName: 'tech-spec.pdf',
              fileType: 'application/pdf',
              size: 2048,
              description: 'Supporting Technical Document — tech-spec.pdf',
              category: 'technical',
              uploadedAt: '2026-12-10',
            },
          ],
        },
      ],
    }

    // Operations Manager sees both prices and all attachments (Financial + Technical)
    const opsQuotes = redactVendorQuotesForRole(sampleQuotes, ['operationsManager']) as {
      hidePricing?: boolean
      quotes: Array<Record<string, unknown>>
    }
    assert.equal(opsQuotes.hidePricing, undefined)
    assert.equal(opsQuotes.quotes[0].quotedAmount, 50000)
    assert.equal(opsQuotes.quotes[0].totalAmount, 57500)
    assert.equal((opsQuotes.quotes[0].attachmentFiles as unknown[]).length, 2)

    // Technical Team sees vendor name, specs, and technical attachment ONLY — zero prices or financial quotes
    const techQuotes = redactVendorQuotesForRole(sampleQuotes, ['technical']) as {
      hidePricing?: boolean
      quotes: Array<Record<string, unknown>>
    }
    assert.equal(techQuotes.hidePricing, true)
    assert.equal(techQuotes.quotes[0].vendorName, 'Ethio Tech PLC')
    assert.equal('quotedAmount' in techQuotes.quotes[0], false)
    assert.equal('vatAmount' in techQuotes.quotes[0], false)
    assert.equal('totalAmount' in techQuotes.quotes[0], false)
    const techLines = techQuotes.quotes[0].lines as Array<Record<string, unknown>>
    assert.equal(techLines[0].specification, '16GB RAM, 512GB SSD')
    assert.equal('unitPrice' in techLines[0], false)
    assert.equal('lineAmount' in techLines[0], false)
    const techFiles = techQuotes.quotes[0].attachmentFiles as Array<Record<string, unknown>>
    assert.equal(techFiles.length, 1)
    assert.equal(techFiles[0].fileName, 'tech-spec.pdf')
    assert.equal(techQuotes.quotes[0].attachments, 1)
  })

  it('redacts selectionReason and line prices in the chain for Technical-only viewers', () => {
    const chain: LocalPurchaseChain = {
      rfq: {
        no: 'ABH-PQ000130',
        flowStage: 'Pending Technical',
        selectionReason: 'Auto winner: lowest total incl. VAT 57500 (quoted 50000 + VAT 7500); shortest lead time 5 days.',
        amountIncludingVat: 57500,
        amountExclVat: 50000,
        lines: [{ lineNo: 10000, bcDescription: 'Laptop i7', directUnitCost: 25000, lineAmount: 50000 }],
      },
    }
    const techChain = redactLocalPurchaseChainForRole(chain, ['technical'])
    assert.equal(techChain.rfq?.selectionReason, 'Hidden during technical evaluation')
    assert.equal('amountIncludingVat' in (techChain.rfq ?? {}), false)
    const techRfqLines = (techChain.rfq?.lines as Array<Record<string, unknown>>) ?? []
    assert.equal('directUnitCost' in techRfqLines[0], false)
    assert.equal('lineAmount' in techRfqLines[0], false)

    const opsChain = redactLocalPurchaseChainForRole(chain, ['operationsManager'])
    assert.match(String(opsChain.rfq?.selectionReason), /57500/)
    assert.equal(opsChain.rfq?.amountIncludingVat, 57500)
  })
})

describe('LPR Store return workflow & pre-approval attachments', () => {
  it('offers SEND_BACK_LPR_TO_STORE only when storeRequisitionNo is present across Procurement, Ops Manager, and FAD', () => {
    assert.throws(
      () => assertLocalPurchaseActionAllowed(['procurement'], 'SEND_BACK_LPR_TO_STORE', ''),
      /comment is required/i,
    )
    assert.equal(
      assertLocalPurchaseActionAllowed(['operationsManager'], 'SEND_BACK_LPR_TO_STORE', 'Wrong spec on item'),
      'SEND_BACK_LPR_TO_STORE',
    )
    assert.equal(
      assertLocalPurchaseActionAllowed(['storeManager'], 'RESUBMIT_LPR_FROM_STORE'),
      'RESUBMIT_LPR_FROM_STORE',
    )

    const draftWithStore: LocalPurchaseChain = {
      storeRequisitionNo: 'ABH-SR000246',
      lpr: { no: 'ABH-PQ000137', lprStatus: 'Draft', flowStage: 'LPR Draft' },
    }
    const draftActions = localPurchaseNextActions(draftWithStore, ['procurement'])
    assert.equal(
      draftActions.some((a) => a.actionCode === 'SEND_BACK_LPR_TO_STORE' && a.allowed && a.commentRequired),
      true,
    )

    const draftWithoutStore: LocalPurchaseChain = {
      lpr: { no: 'ABH-PQ000138', lprStatus: 'Draft', flowStage: 'LPR Draft' },
    }
    assert.equal(
      localPurchaseNextActions(draftWithoutStore, ['procurement']).some((a) => a.actionCode === 'SEND_BACK_LPR_TO_STORE'),
      false,
    )

    const opsChain: LocalPurchaseChain = {
      storeRequisitionNo: 'ABH-SR000246',
      lpr: { no: 'ABH-PQ000137', lprStatus: 'Pending Operations', flowStage: 'Pending Operations Manager' },
    }
    assert.equal(
      localPurchaseNextActions(opsChain, ['operationsManager']).some(
        (a) => a.actionCode === 'SEND_BACK_LPR_TO_STORE' && a.allowed,
      ),
      true,
    )

    const returnedChain: LocalPurchaseChain = {
      storeRequisitionNo: 'ABH-SR000246',
      lpr: { no: 'ABH-PQ000137', lprStatus: 'Returned to Store', flowStage: 'Returned to Store' },
    }
    const storeManagerActions = localPurchaseNextActions(returnedChain, ['storeManager'])
    assert.equal(
      storeManagerActions.some((a) => a.actionCode === 'RESUBMIT_LPR_FROM_STORE' && a.allowed),
      true,
    )
    assert.equal(localPurchaseStepWaiting(storeManagerActions), true)
    assert.equal(localPurchaseEditing(returnedChain, ['storeManager']).lpr, true)
    assert.equal(localPurchaseEditing(returnedChain, ['procurement']).lpr, false)
  })

  it('allows attachment modification in Pending Approval before any approval, and locks once approved', () => {
    const pendingZeroApprovals = [
      { status: 'Pending Approval', actorName: 'Supervisor' },
      { status: 'Pending', actorName: 'HR' },
    ]
    const pendingAfterStep1 = [
      { status: 'Approved', actorName: 'Supervisor' },
      { status: 'Pending Approval', actorName: 'HR' },
    ]
    assert.equal(requestHasReceivedAnyApproval(pendingZeroApprovals), false)
    assert.equal(canModifyAttachmentsBeforeApproval('Pending Approval', pendingZeroApprovals), true)
    assert.equal(requestHasReceivedAnyApproval(pendingAfterStep1), true)
    assert.equal(canModifyAttachmentsBeforeApproval('Pending Approval', pendingAfterStep1), false)
    assert.equal(canModifyAttachmentsBeforeApproval('Approved', pendingAfterStep1), false)
    assert.equal(canModifyAttachmentsBeforeApproval('Draft', []), true)
    assert.equal(canModifyAttachmentsBeforeApproval('Returned', pendingAfterStep1), true)
  })

  it('tracks attachment uploader Full Name (excluding GUIDs), audit log, and Store return lifecycle', () => {
    assert.equal(isUuidLike('b989387f-e40e-4d1a-b2c9-9f25a619e98c'), true)
    assert.equal(isUuidLike('Tsion Geremew'), false)

    const testDoc = `TEST-PQ-${Date.now()}`
    recordAttachmentAudit({
      tableId: 38,
      docNo: testDoc,
      attachmentId: '99',
      action: 'Uploaded',
      fileName: 'spec.pdf',
      description: 'Technical Spec',
      actorEmployeeNo: 'ABH-100',
      actorName: 'Tsion Geremew',
      actorUserId: 'TSION_GEREMEW',
    })
    recordAttachmentAudit({
      tableId: 38,
      docNo: testDoc,
      attachmentId: '100',
      action: 'Replaced',
      fileName: 'spec-v2.pdf',
      replacedFileName: 'spec.pdf',
      description: 'Technical Spec v2',
      actorEmployeeNo: 'ABH-101',
      actorName: 'Kalkidan Dejene',
      actorUserId: 'KALKIDAN',
    })
    const uploader = lookupRecordedAttachmentUploader(38, testDoc, 0, '100', 'spec-v2.pdf')
    assert.equal(uploader?.actorName, 'Kalkidan Dejene')
    const trail = listAttachmentAudit(38, testDoc)
    assert.equal(trail.length, 2)
    assert.equal(trail[0].action, 'Replaced')
    assert.equal(trail[1].action, 'Uploaded')

    const testLpr = `TEST-LPR-${Date.now()}`
    recordLprReturnToStore({
      lprNo: testLpr,
      storeRequisitionNo: 'ABH-SR-TEST',
      returnedByUserId: 'KALKIDAN',
      returnedByName: 'Kalkidan Dejene',
      returnedByRole: 'operationsManager',
      comment: 'Please clarify unit specification.',
    })
    assert.equal(getLprReturnOverlay(testLpr)?.active, true)
    assert.equal(listActiveLprReturnsToStore().some((r) => r.lprNo === testLpr), true)

    recordLprResubmitFromStore({
      lprNo: testLpr,
      actorUserId: 'STOREMGR',
      actorName: 'Abebe Store Manager',
      comment: 'Updated unit to PCS',
    })
    assert.equal(getLprReturnOverlay(testLpr)?.active, false)
    assert.equal(getLprReturnOverlay(testLpr)?.history.length, 2)
    assert.equal(listPendingLprReturnNotifications().some((r) => r.lprNo === testLpr), false)

    const nativeLpr = `TEST-NATIVE-LPR-${Date.now()}`
    recordLprReturnToStore({
      lprNo: nativeLpr,
      storeRequisitionNo: 'ABH-SR-NATIVE',
      returnedByUserId: 'TESFAYE',
      returnedByName: 'Tesfaye Abebe',
      returnedByRole: 'fad',
      comment: 'Check item specification with requester.',
      bcNativeApplied: true,
    })
    assert.equal(getLprReturnOverlay(nativeLpr)?.active, false)
    assert.equal(listPendingLprReturnNotifications().some((r) => r.lprNo === nativeLpr), true)
    clearLprReturnNotification(nativeLpr)
    assert.equal(listPendingLprReturnNotifications().some((r) => r.lprNo === nativeLpr), false)
  })

  it('offers DELETE_LPR before approval for unlinked drafts and CANCEL_* with required comment across stages', () => {
    const unlinkedDraft: LocalPurchaseChain = {
      lpr: { no: 'ABH-PQ-UNLINKED', lprStatus: 'Draft', flowStage: 'LPR Draft' },
    }
    const unlinkedActions = localPurchaseNextActions(unlinkedDraft, ['procurement'])
    assert.equal(unlinkedActions.some((a) => a.actionCode === 'DELETE_LPR' && a.allowed), true)
    assert.equal(unlinkedActions.some((a) => a.actionCode === 'CANCEL_LPR' && a.allowed && a.commentRequired), true)
    assert.throws(
      () => assertLocalPurchaseActionAllowed(['procurement'], 'CANCEL_LPR', ''),
      /comment is required for CANCEL_LPR/i,
    )
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'CANCEL_LPR', 'Duplicate request'), 'CANCEL_LPR')
    assert.equal(assertLocalPurchaseActionAllowed(['procurement'], 'DELETE_LPR', ''), 'DELETE_LPR')
  })
})
