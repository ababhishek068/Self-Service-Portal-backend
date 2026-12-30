import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  acknowledgePaymentByCoo,
  acknowledgePaymentByExec,
  authorizePaymentReleaseByCoo,
  authorizePaymentReleaseByExec,
  calculateVoucherTotals,
  completePaymentDisbursement,
  createOrUpdatePaymentVoucher,
  deletePaymentVoucher,
  EXEC_RELEASE_LIMIT_ETB,
  finalApprovePvByCoo,
  finalApprovePvByExec,
  generateNextPaymentRefNo,
  generateNextPvNo,
  loadPaymentVouchers,
  numberToWords,
  preparePvAndSubmitToCoo,
  requiredExecReleaseRole,
  submitPaymentRequestForCooAck,
  submitPaymentVoucher,
  approvePaymentVoucher,
  rejectPaymentVoucher,
} from './paymentVouchers.js'
import {
  acknowledgeExecPaymentGateItem,
  authorizeReleaseExecPaymentGateItem,
  loadLocalExecPaymentGateStore,
  mapBcRowToExecGateItem,
  saveLocalExecPaymentGateStore,
  upsertLocalExecPaymentGateRecord,
} from './execPaymentGate.js'
import {
  calculateReceiptWithholdingTax,
  summarizeReceiptWithholding,
} from './withholdingTax.js'

test('numberToWords converts ETB currency amounts accurately', () => {
  assert.equal(numberToWords(0), 'Zero Ethiopian Birr Only')
  assert.equal(numberToWords(100), 'One Hundred Ethiopian Birr Only')
  assert.equal(numberToWords(1540), 'One Thousand Five Hundred Forty Ethiopian Birr Only')
  assert.equal(
    numberToWords(54805),
    'Fifty-Four Thousand Eight Hundred Five Ethiopian Birr Only',
  )
  assert.equal(
    numberToWords(125000.75),
    'One Hundred Twenty-Five Thousand Ethiopian Birr and 75/100 Cents Only',
  )
})

test('calculateVoucherTotals calculates 15% VAT, 2% WHT, and Net Payable', () => {
  const result = calculateVoucherTotals([
    {
      grossAmount: 10000,
      vatRate: 15,
      whtRate: 2,
    },
    {
      grossAmount: 20000,
      vatRate: 0,
      whtRate: 30,
    },
  ])

  // Line 1: Gross 10,000, VAT 15% = 1,500, WHT 2% = 200, Net = 10000 + 1500 - 200 = 11300
  // Line 2: Gross 20,000, VAT 0% = 0, WHT 30% = 6,000, Net = 20000 + 0 - 6000 = 14000
  assert.equal(result.totalGross, 30000)
  assert.equal(result.totalVat, 1500)
  assert.equal(result.totalWht, 6200)
  assert.equal(result.totalNet, 25300)
  assert.equal(result.lines[0]?.netAmount, 11300)
  assert.equal(result.lines[1]?.netAmount, 14000)
  assert.equal(
    result.amountInWords,
    'Twenty-Five Thousand Three Hundred Ethiopian Birr Only',
  )
})

test('Payment Voucher lifecycle: create, submit, check, approve, reject, delete', () => {
  // 1. Create Draft
  const draft = createOrUpdatePaymentVoucher(
    {
      payeeName: 'Test Vendor PLC',
      payeeTin: '0011223344',
      paymentMode: 'Bank Transfer',
      bankAccountName: 'Commercial Bank of Ethiopia',
      description: 'Test Office Maintenance',
      lines: [
        {
          description: 'Server room air conditioning service',
          glAccountNo: '52100',
          glAccountName: 'Repairs and Maintenance',
          grossAmount: 5000,
          vatRate: 15,
          whtRate: 2,
        },
      ],
    },
    { name: 'Leah Worku', title: 'Finance Officer' },
  )

  assert.ok(draft.id.startsWith('PV-'))
  assert.equal(draft.status, 'Draft')
  assert.equal(draft.totalGross, 5000)
  assert.equal(draft.totalVat, 750)
  assert.equal(draft.totalWht, 100)
  assert.equal(draft.totalNet, 5650)
  assert.equal(draft.preparedBy.name, 'Leah Worku')

  // 2. Submit for Approval
  const submitted = submitPaymentVoucher(draft.id, {
    name: 'Leah Worku',
    title: 'Finance Officer',
  })
  assert.equal(submitted.status, 'Submitted')

  // Cannot delete submitted voucher
  assert.throws(() => deletePaymentVoucher(draft.id), /Only Draft or Rejected/)

  // 3. Checked by Yohannes (Senior Finance Specialist)
  const checked = approvePaymentVoucher(draft.id, {
    name: 'Yohannes Haile',
    title: 'Senior Finance Specialist',
    step: 'check',
    comments: 'Budget and accounts verified.',
  })
  assert.equal(checked.status, 'Under Review')
  assert.equal(checked.checkedBy?.name, 'Yohannes Haile')

  // 4. Approved by Tesfaye (FAD)
  const approved = approvePaymentVoucher(draft.id, {
    name: 'Tesfaye Abebe',
    title: 'Finance & Administration Director',
    comments: 'Approved for disbursement.',
  })
  assert.equal(approved.status, 'Approved')
  assert.equal(approved.approvedBy?.name, 'Tesfaye Abebe')

  // 5. Reject scenario test
  const draft2 = createOrUpdatePaymentVoucher(
    {
      payeeName: 'Reject Vendor',
      lines: [{ grossAmount: 1000, vatRate: 15, whtRate: 2 }],
    },
    { name: 'Leah Worku', title: 'Finance Officer' },
  )
  submitPaymentVoucher(draft2.id, { name: 'Leah Worku', title: 'Finance Officer' })
  const rejected = rejectPaymentVoucher(draft2.id, {
    name: 'Tesfaye Abebe',
    title: 'FAD',
    reason: 'Invoice copy missing supporting receipt',
  })
  assert.equal(rejected.status, 'Rejected')
  assert.equal(rejected.rejectionReason, 'Invoice copy missing supporting receipt')

  // Can delete rejected voucher
  const deleted = deletePaymentVoucher(draft2.id)
  assert.equal(deleted, true)

  // Reset status to Draft in store so we can clean up
  createOrUpdatePaymentVoucher({ id: draft.id, status: 'Draft' }, { name: 'Admin', title: 'Admin' })
  deletePaymentVoucher(draft.id)
})

test('Receipt-by-receipt 3% WHT validates Goods (>20k) and Services (>10k) thresholds accurately', () => {
  // Goods <= 20,000 -> 0%
  const goodsAt20k = calculateReceiptWithholdingTax({ transactionType: 'goods', grossAmount: 20000 })
  assert.equal(goodsAt20k.whtEligible, false)
  assert.equal(goodsAt20k.whtRate, 0)
  assert.equal(goodsAt20k.whtAmount, 0)
  assert.equal(goodsAt20k.netAmount, 20000)

  // Goods > 20,000 -> 3%
  const goodsAbove20k = calculateReceiptWithholdingTax({ transactionType: 'goods', grossAmount: 25000 })
  assert.equal(goodsAbove20k.whtEligible, true)
  assert.equal(goodsAbove20k.whtRate, 3)
  assert.equal(goodsAbove20k.whtAmount, 750)
  assert.equal(goodsAbove20k.netAmount, 24250)

  // Services <= 10,000 -> 0%
  const servicesAt10k = calculateReceiptWithholdingTax({ transactionType: 'services', grossAmount: 10000 })
  assert.equal(servicesAt10k.whtEligible, false)
  assert.equal(servicesAt10k.whtRate, 0)
  assert.equal(servicesAt10k.whtAmount, 0)

  // Services > 10,000 -> 3%
  const servicesAbove10k = calculateReceiptWithholdingTax({ transactionType: 'services', grossAmount: 15000 })
  assert.equal(servicesAbove10k.whtEligible, true)
  assert.equal(servicesAbove10k.whtRate, 3)
  assert.equal(servicesAbove10k.whtAmount, 450)
  assert.equal(servicesAbove10k.netAmount, 14550)

  // Summary across mixed receipts
  const summary = summarizeReceiptWithholding([
    {
      id: '1',
      surrenderNo: 'IMPS-1',
      receiptNo: 'R-1',
      receiptDate: '2026-12-20',
      vendorName: 'V1',
      vendorTin: '001',
      description: 'Office Printer',
      ...goodsAbove20k,
      verifiedByFinance: true,
      updatedAt: '',
    },
    {
      id: '2',
      surrenderNo: 'IMPS-1',
      receiptNo: 'R-2',
      receiptDate: '2026-12-20',
      vendorName: 'V2',
      vendorTin: '002',
      description: 'IT Maintenance',
      ...servicesAt10k,
      verifiedByFinance: false,
      updatedAt: '',
    },
  ])
  assert.equal(summary.receiptCount, 2)
  assert.equal(summary.eligibleCount, 1)
  assert.equal(summary.totalGross, 35000)
  assert.equal(summary.totalWht, 750)
  assert.equal(summary.totalNet, 34250)
})

test('Auto Payment Reference No generation and COO 4-step payment control workflow', () => {
  const created = createOrUpdatePaymentVoucher(
    {
      payeeName: 'Office Supplies PLC',
      paymentMode: 'Cheque',
      lines: [
        {
          description: 'Office furniture (Goods > 20k)',
          transactionType: 'goods',
          grossAmount: 30000,
          vatRate: 15,
        },
      ],
    },
    { name: 'Requester', title: 'Procurement' },
  )

  assert.match(created.paymentReferenceNo, /^PAY-REF-\d{4}-\d{4,}$/)
  assert.equal(created.lines[0]?.whtRate, 3)
  assert.equal(created.totalWht, 900)
  assert.notEqual(generateNextPaymentRefNo(), created.paymentReferenceNo)

  // Step 1: Submit for Initial COO Acknowledgment
  const step1 = submitPaymentRequestForCooAck(created.id, { name: 'Requester', title: 'Staff' })
  assert.equal(step1.status, 'Pending COO Acknowledgment')

  // Step 1 -> Step 2: COO Initial Acknowledgment
  const step2 = acknowledgePaymentByCoo(created.id, { name: 'COO User', title: 'Chief Operating Officer' })
  assert.equal(step2.status, 'Acknowledged for PV Prep')
  assert.equal(step2.cooInitialAcknowledgment?.name, 'COO User')

  // Step 2 -> Step 3: Liya prepares PV & submits to COO
  const step3 = preparePvAndSubmitToCoo(created.id, { name: 'Liya', title: 'Payables' })
  assert.equal(step3.status, 'Submitted')

  // Step 3: Final COO PV Approval
  const approved = finalApprovePvByCoo(created.id, { name: 'COO User', title: 'Chief Operating Officer' })
  assert.equal(approved.status, 'Approved')

  // Cannot pay before Exec Release Authorization
  assert.throws(
    () => completePaymentDisbursement(created.id, { name: 'Liya', title: 'Payables' }),
    /Payment Release Authorization/,
  )

  // Step 4: COO authorizes Cheque / Bank Transfer release
  const releaseAuth = authorizePaymentReleaseByCoo(created.id, {
    name: 'COO User',
    title: 'Chief Operating Officer',
    paymentMode: 'Bank Transfer',
  })
  assert.equal(releaseAuth.status, 'Release Authorized')
  assert.equal(releaseAuth.cooReleaseAuthorization?.paymentMode, 'Bank Transfer')

  const paid = completePaymentDisbursement(created.id, { name: 'Liya', title: 'Payables' })
  assert.equal(paid.status, 'Paid')

  // Cleanup
  createOrUpdatePaymentVoucher({ id: created.id, status: 'Draft' }, { name: 'Admin', title: 'Admin' })
  deletePaymentVoucher(created.id)
})

test('Universal 2-Stage Parallel COO/CEO Gate routes <= 5M to COO and > 5M to CEO across PV, Advances, Salary Advances & Claims', async () => {
  assert.equal(EXEC_RELEASE_LIMIT_ETB, 5_000_000)
  assert.equal(requiredExecReleaseRole(5_000_000), 'COO')
  assert.equal(requiredExecReleaseRole(5_000_001), 'CEO')

  // High-value PV (> 5,000,000 ETB): parallel CEO Ack + COO/CEO Final Approval + CEO-only Release Authorization
  const highPv = createOrUpdatePaymentVoucher(
    {
      payeeName: 'Heavy Equipment PLC',
      paymentMode: 'Bank Transfer',
      lines: [
        {
          description: 'Generator procurement (> 5M ETB)',
          transactionType: 'exempt',
          grossAmount: 6_200_000,
          vatRate: 0,
        },
      ],
    },
    { name: 'Requester', title: 'Procurement' },
  )
  assert.equal(highPv.requiredReleaseRole, 'CEO')

  submitPaymentRequestForCooAck(highPv.id, { name: 'Requester', title: 'Staff' })
  const ceoAcked = acknowledgePaymentByExec(highPv.id, 'CEO', {
    name: 'CEO User',
    title: 'Chief Executive Officer',
  })
  assert.equal(ceoAcked.ceoInitialAcknowledgment?.name, 'CEO User')
  assert.equal(ceoAcked.status, 'Acknowledged for PV Prep')

  preparePvAndSubmitToCoo(highPv.id, { name: 'Liya', title: 'Payables' })
  const ceoApproved = finalApprovePvByExec(highPv.id, 'CEO', {
    name: 'CEO User',
    title: 'Chief Executive Officer',
  })
  assert.equal(ceoApproved.status, 'Approved')

  // COO must be blocked from releasing > 5M ETB
  assert.throws(
    () =>
      authorizePaymentReleaseByExec(highPv.id, 'COO', {
        name: 'COO User',
        title: 'Chief Operating Officer',
        paymentMode: 'Bank Transfer',
      }),
    /CEO Release Authorization is required/,
  )

  const ceoReleased = authorizePaymentReleaseByExec(highPv.id, 'CEO', {
    name: 'CEO User',
    title: 'Chief Executive Officer',
    paymentMode: 'Bank Transfer',
  })
  assert.equal(ceoReleased.status, 'Release Authorized')
  assert.equal(ceoReleased.ceoReleaseAuthorization?.name, 'CEO User')

  createOrUpdatePaymentVoucher({ id: highPv.id, status: 'Draft' }, { name: 'Admin', title: 'Admin' })
  deletePaymentVoucher(highPv.id)

  // Exec Gate for < 50k Employee Advance (Universal gate applies even < 50,000 ETB)
  const smallAdv = upsertLocalExecPaymentGateRecord({
    moduleType: 'imprest',
    docNo: 'IMP-TEST-SMALL',
    employeeNo: 'ABH-001',
    employeeName: 'Test Staff',
    purpose: 'Field transport < 50k',
    requestDate: '2026-12-25',
    status: 'Approved',
    amount: 12_000,
    posted: false,
    source: 'local',
  })
  assert.equal(smallAdv.requiredReleaseRole, 'COO')

  // Cannot authorize release before Stage 1 initial ack
  await assert.rejects(
    () =>
      authorizeReleaseExecPaymentGateItem('imprest', 'IMP-TEST-SMALL', {
        role: 'COO',
        actorUserId: 'COO_USER',
        actorName: 'COO User',
      }),
    /Stage 1 Initial COO\/CEO Acknowledgment/,
  )

  await acknowledgeExecPaymentGateItem('imprest', 'IMP-TEST-SMALL', {
    role: 'CEO',
    actorUserId: 'CEO_USER',
    actorName: 'CEO User',
  })

  // CEO must be blocked from releasing <= 5M ETB advance
  await assert.rejects(
    () =>
      authorizeReleaseExecPaymentGateItem('imprest', 'IMP-TEST-SMALL', {
        role: 'CEO',
        actorUserId: 'CEO_USER',
        actorName: 'CEO User',
      }),
    /COO Release Authorization is required/,
  )

  const smallAdvReleased = await authorizeReleaseExecPaymentGateItem('imprest', 'IMP-TEST-SMALL', {
    role: 'COO',
    actorUserId: 'COO_USER',
    actorName: 'COO User',
  })
  assert.equal(smallAdvReleased.item.releaseAuthorization?.role, 'COO')

  // Exec Gate for > 5M Salary Advance / Staff Claim
  upsertLocalExecPaymentGateRecord({
    moduleType: 'staffClaim',
    docNo: 'CLM-TEST-6M',
    employeeNo: 'ABH-002',
    employeeName: 'Medical Claim Staff',
    purpose: 'Emergency medical > 5M',
    requestDate: '2026-12-25',
    status: 'Approved',
    amount: 5_500_000,
    posted: false,
    source: 'local',
  })
  await acknowledgeExecPaymentGateItem('staffClaim', 'CLM-TEST-6M', {
    role: 'COO',
    actorUserId: 'COO_USER',
    actorName: 'COO User',
  })
  const bigClaimReleased = await authorizeReleaseExecPaymentGateItem('staffClaim', 'CLM-TEST-6M', {
    role: 'CEO',
    actorUserId: 'CEO_USER',
    actorName: 'CEO User',
  })
  assert.equal(bigClaimReleased.item.releaseAuthorization?.role, 'CEO')

  // Cleanup test records from exec-payment-gate store
  const gateStore = loadLocalExecPaymentGateStore()
  delete gateStore['imprest:IMP-TEST-SMALL']
  delete gateStore['staffClaim:CLM-TEST-6M']
  saveLocalExecPaymentGateStore(gateStore)
})

test('Settlement V2 VAT + 3% WHT on Before VAT formula matches summery and perdime.xlsx', () => {
  // Receipt with TIN No + 15% VAT on Actual Spent 23,000 for Goods -> Before VAT = 20,000 (not > 20,000 -> 0 WHT!)
  const borderGoods = calculateReceiptWithholdingTax({
    receiptType: 'Receipt with TIN No',
    vatPercent: 15,
    transactionType: 'goods',
    grossAmount: 23_000,
  })
  assert.equal(borderGoods.beforeVatAmount, 20_000)
  assert.equal(borderGoods.vatAmount, 3_000)
  assert.equal(borderGoods.includingTotal, 23_000)
  assert.equal(borderGoods.whtEligible, false)
  assert.equal(borderGoods.whtAmount, 0)
  assert.equal(borderGoods.netAmount, 23_000)

  // Receipt with TIN No + 15% VAT on Actual Spent 34,500 Goods -> Before VAT = 30,000 (> 20k) -> 3% of 30,000 = 900 -> Net = 33,600
  const vatGoods = calculateReceiptWithholdingTax({
    receiptType: 'Receipt with TIN No',
    vatPercent: 15,
    transactionType: 'goods',
    grossAmount: 34_500,
  })
  assert.equal(vatGoods.beforeVatAmount, 30_000)
  assert.equal(vatGoods.vatAmount, 4_500)
  assert.equal(vatGoods.includingTotal, 34_500)
  assert.equal(vatGoods.whtEligible, true)
  assert.equal(vatGoods.whtAmount, 900)
  assert.equal(vatGoods.netAmount, 33_600)

  // Per Diem & Non-Receipt -> 0 VAT and 0 WHT
  const perDiem = calculateReceiptWithholdingTax({
    receiptType: 'Per Diem',
    vatPercent: 15,
    transactionType: 'services',
    grossAmount: 18_000,
  })
  assert.equal(perDiem.vatPercent, 0)
  assert.equal(perDiem.vatAmount, 0)
  assert.equal(perDiem.whtAmount, 0)
  assert.equal(perDiem.netAmount, 18_000)
})

test('BC 1.0.3.731 Exec Gate maps underscored OData fields including linked PV No. and Fully Paid', () => {
  const mapped = mapBcRowToExecGateItem('imprest', {
    No: 'IMP-00099',
    EmployeeNo: 'ABH-010',
    EmployeeName: 'Zerihun Sisay',
    TotalNetAmount: 30_000,
    Status: 'Approved',
    Exec_Initial_Acknowledged: true,
    Exec_Initial_Ack_By: 'COO_USER',
    Exec_Initial_Ack_At: '2026-12-28T08:00:00Z',
    Exec_Release_Authorized: true,
    Exec_Release_Auth_By: 'COO_USER',
    Exec_Release_Auth_At: '2026-12-28T09:00:00Z',
    Exec_Authority: 'COO',
    Payment_Voucher_No: 'PV-00045',
    Fully_Paid: true,
  })
  assert.ok(mapped)
  assert.equal(mapped.docNo, 'IMP-00099')
  assert.equal(mapped.requiredReleaseRole, 'COO')
  assert.equal(mapped.initialAck?.actorUserId, 'COO_USER')
  assert.equal(mapped.releaseAuthorization?.role, 'COO')
  assert.equal(mapped.linkedPvNo, 'PV-00045')
  assert.equal(mapped.fullyPaid, true)
})
