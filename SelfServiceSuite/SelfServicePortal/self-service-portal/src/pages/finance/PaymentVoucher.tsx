import { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileText,
  Plus,
  Search,
  Clock,
  Printer,
  Trash2,
  Save,
  Send,
  Receipt,
  Eye,
  X,
  DollarSign,
  ShieldCheck,
  Upload,
  Download,
} from 'lucide-react'
import {
  fetchPaymentVouchers,
  fetchPaymentControlAccess,
  fetchNextPaymentRefNo,
  savePaymentVoucher,
  submitPaymentVoucher,
  submitPaymentRequestForCoo,
  preparePvAndSubmitToCoo,
  deletePaymentVoucher,
  uploadPaymentVoucherAttachment,
  deletePaymentVoucherAttachment,
  downloadPaymentVoucherAttachment,
  type PaymentVoucher,
  type PaymentVoucherLine,
  type PaymentMode,
  type PayeeType,
  type PurchaseTransactionType,
} from '@/api/endpoints/paymentVoucher'
import { CooPaymentDesk } from '@/components/finance/CooPaymentDesk'
import { readFileAsBase64 } from '@/utils/readFileAsBase64'
import { useToast } from '@/components/feedback/ToastProvider'

function lineWhtFor(line: Partial<PaymentVoucherLine>) {
  const g = Math.max(0, Number(line.grossAmount || 0))
  const tx = line.transactionType
  if (tx === 'goods') {
    const rate = g > 20_000 ? 3 : 0
    return { rate, amount: rate ? Math.round(g * 0.03 * 100) / 100 : 0, badge: g > 20_000 ? '3% (>20k Goods)' : '0% (≤20k Goods)' }
  }
  if (tx === 'services') {
    const rate = g > 10_000 ? 3 : 0
    return { rate, amount: rate ? Math.round(g * 0.03 * 100) / 100 : 0, badge: g > 10_000 ? '3% (>10k Services)' : '0% (≤10k Services)' }
  }
  if (tx === 'exempt') {
    return { rate: 0, amount: 0, badge: '0% Exempt' }
  }
  const wRate = Number(line.whtRate ?? 0)
  return { rate: wRate, amount: wRate > 0 ? Math.round(g * (wRate / 100) * 100) / 100 : 0, badge: `${wRate}%` }
}

export function PaymentVoucherPage({ initialTab = 'registry' }: { initialTab?: 'registry' | 'coo' }) {
  const toast = useToast()
  const queryClient = useQueryClient()

  const [activeTab, setActiveTab] = useState<'registry' | 'coo' | 'form' | 'print'>(initialTab)
  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const [selectedVoucher, setSelectedVoucher] = useState<PaymentVoucher | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pvNo, setPvNo] = useState('')
  const [paymentReferenceNo, setPaymentReferenceNo] = useState('')
  const [sourceRequestType, setSourceRequestType] = useState('Direct Payment')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [payeeType, setPayeeType] = useState<PayeeType>('Vendor')
  const [payeeName, setPayeeName] = useState('')
  const [payeeTin, setPayeeTin] = useState('')
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Bank Transfer')
  const [bankAccountName, setBankAccountName] = useState('Commercial Bank of Ethiopia')
  const [bankAccountNo, setBankAccountNo] = useState('')
  const [chequeOrRefNo, setChequeOrRefNo] = useState('')
  const [description, setDescription] = useState('')
  const [projectName, setProjectName] = useState('')
  const [attUploading, setAttUploading] = useState(false)
  const [lines, setLines] = useState<Array<Partial<PaymentVoucherLine>>>([
    {
      lineNo: 1,
      description: '',
      transactionType: 'goods',
      glAccountNo: '54100',
      glAccountName: 'Operational Expense',
      divisionCode: 'ADM',
      grossAmount: 0,
      vatRate: 15,
      whtRate: 0,
    },
  ])

  const { data: vouchers = [], isLoading } = useQuery({
    queryKey: ['paymentVouchers', filterStatus, searchQuery],
    queryFn: () => fetchPaymentVouchers({ status: filterStatus, search: searchQuery }),
  })
  const { data: access } = useQuery({
    queryKey: ['finance', 'payment-vouchers', 'access'],
    queryFn: fetchPaymentControlAccess,
    staleTime: 60_000,
  })
  const { data: nextRefPreview } = useQuery({
    queryKey: ['finance', 'payment-vouchers', 'next-ref', vouchers.length],
    queryFn: fetchNextPaymentRefNo,
    enabled: activeTab === 'form' && !editingId,
  })

  const saveMutation = useMutation({
    mutationFn: (payload: any) => savePaymentVoucher(payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
      toast.success(`Payment Voucher ${saved.pvNo} saved successfully.`)
      setActiveTab('registry')
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save Payment Voucher.')
    },
  })

  const submitMutation = useMutation({
    mutationFn: (id: string) => submitPaymentVoucher(id),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
      toast.success(`Payment Voucher ${updated.pvNo} submitted for approval.`)
      if (selectedVoucher?.id === updated.id) setSelectedVoucher(updated)
      setActiveTab('registry')
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to submit Payment Voucher.')
    },
  })

  const submitForCooAckMutation = useMutation({
    mutationFn: (id: string) => submitPaymentRequestForCoo(id),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
      toast.success(`Request ${updated.pvNo} (${updated.paymentReferenceNo}) submitted for Initial COO Acknowledgment.`)
      setActiveTab('coo')
    },
    onError: (err: any) => toast.error(err.message || 'Failed to submit for COO acknowledgment.'),
  })

  const prepareForFinalCooMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: any }) => preparePvAndSubmitToCoo(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
      toast.success(`PV ${updated.pvNo} (${updated.paymentReferenceNo}) prepared & submitted for Final COO Approval.`)
      setActiveTab('coo')
    },
    onError: (err: any) => toast.error(err.message || 'Failed to submit prepared PV to COO.'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deletePaymentVoucher(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
      toast.success('Payment Voucher draft deleted.')
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to delete Payment Voucher.')
    },
  })

  // Calculations
  const calculatedSummary = useMemo(() => {
    let gross = 0
    let vat = 0
    let wht = 0
    let net = 0

    lines.forEach((l) => {
      const g = Number(l.grossAmount || 0)
      const vRate = Number(l.vatRate || 0)
      const wCalc = lineWhtFor(l)
      const vAmt = vRate > 0 ? Math.round(g * (vRate / 100) * 100) / 100 : 0
      const wAmt = wCalc.amount
      const nAmt = Math.max(0, Math.round((g + vAmt - wAmt) * 100) / 100)

      gross += g
      vat += vAmt
      wht += wAmt
      net += nAmt
    })

    return {
      gross: Math.round(gross * 100) / 100,
      vat: Math.round(vat * 100) / 100,
      wht: Math.round(wht * 100) / 100,
      net: Math.round(net * 100) / 100,
    }
  }, [lines])

  // Overall statistics
  const stats = useMemo(() => {
    const totalCount = vouchers.length
    const totalDisbursed = vouchers
      .filter((v) => v.status === 'Approved' || v.status === 'Paid')
      .reduce((sum, v) => sum + (v.totalNet || 0), 0)
    const pendingCount = vouchers.filter((v) =>
      ['Pending COO Acknowledgment', 'Acknowledged for PV Prep', 'Submitted', 'Under Review', 'Approved'].includes(v.status),
    ).length
    const totalTax = vouchers.reduce(
      (sum, v) => sum + (v.totalVat || 0) + (v.totalWht || 0),
      0,
    )

    return {
      totalCount,
      totalDisbursed: totalDisbursed.toLocaleString('en-US', { minimumFractionDigits: 2 }),
      pendingCount,
      totalTax: totalTax.toLocaleString('en-US', { minimumFractionDigits: 2 }),
    }
  }, [vouchers])

  const openNewForm = () => {
    setEditingId(null)
    setPvNo('')
    setPaymentReferenceNo('')
    setSourceRequestType('Direct Payment')
    setDate(new Date().toISOString().slice(0, 10))
    setPayeeType('Vendor')
    setPayeeName('')
    setPayeeTin('')
    setPaymentMode('Bank Transfer')
    setBankAccountName('Commercial Bank of Ethiopia')
    setBankAccountNo('')
    setChequeOrRefNo('')
    setDescription('')
    setProjectName('')
    setLines([
      {
        lineNo: 1,
        description: '',
        transactionType: 'goods',
        glAccountNo: '54100',
        glAccountName: 'Operational Expense',
        divisionCode: 'ADM',
        grossAmount: 0,
        vatRate: 15,
        whtRate: 0,
      },
    ])
    setActiveTab('form')
  }

  const openEditForm = (v: PaymentVoucher) => {
    setEditingId(v.id)
    setPvNo(v.pvNo)
    setPaymentReferenceNo(v.paymentReferenceNo || '')
    setSourceRequestType(v.sourceRequestType || 'Direct Payment')
    setDate(v.date)
    setPayeeType(v.payeeType)
    setPayeeName(v.payeeName)
    setPayeeTin(v.payeeTin || '')
    setPaymentMode(v.paymentMode)
    setBankAccountName(v.bankAccountName || '')
    setBankAccountNo(v.bankAccountNo || '')
    setChequeOrRefNo(v.chequeOrRefNo || '')
    setDescription(v.description || '')
    setProjectName(v.projectName || '')
    setLines(v.lines && v.lines.length > 0 ? v.lines : [{ lineNo: 1, transactionType: 'goods', grossAmount: 0, vatRate: 15, whtRate: 0 }])
    setActiveTab('form')
  }

  const openPrintView = (v: PaymentVoucher) => {
    setSelectedVoucher(v)
    setActiveTab('print')
  }

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        lineNo: prev.length + 1,
        description: '',
        transactionType: 'goods',
        glAccountNo: '52000',
        glAccountName: 'Field & Travel Expenses',
        divisionCode: 'ADM',
        grossAmount: 0,
        vatRate: 15,
        whtRate: 0,
      },
    ])
  }

  const handleRemoveLine = (idx: number) => {
    if (lines.length <= 1) return
    setLines((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleLineChange = (idx: number, field: string, val: any) => {
    setLines((prev) =>
      prev.map((l, i) => (i === idx ? { ...l, [field]: val } : l)),
    )
  }

  const buildFormPayload = (statusOverride?: PaymentVoucher['status']) => ({
    id: editingId || undefined,
    pvNo: pvNo || undefined,
    workflowType: 'coo_4step' as const,
    sourceRequestType,
    date,
    payeeType,
    payeeName,
    payeeTin,
    paymentMode,
    bankAccountName,
    bankAccountNo,
    chequeOrRefNo,
    description,
    projectName,
    ...(statusOverride ? { status: statusOverride } : {}),
    lines: lines.map((l, i) => {
      const wCalc = lineWhtFor(l)
      const g = Number(l.grossAmount || 0)
      const vAmt = Number(l.vatRate || 0) > 0 ? Math.round(g * (Number(l.vatRate || 0) / 100) * 100) / 100 : 0
      return {
        ...l,
        lineNo: i + 1,
        whtRate: wCalc.rate,
        vatAmount: vAmt,
        whtAmount: wCalc.amount,
        netAmount: Math.max(0, Math.round((g + vAmt - wCalc.amount) * 100) / 100),
      }
    }),
  })

  const handleSaveForm = (mode: 'draft' | 'cooAck' | 'prepareCoo') => {
    if (!payeeName.trim()) {
      toast.error('Please enter the Payee / Beneficiary name.')
      return
    }
    if (mode === 'prepareCoo' && editingId) {
      prepareForFinalCooMutation.mutate({ id: editingId, payload: buildFormPayload() })
      return
    }
    const statusTarget: PaymentVoucher['status'] =
      mode === 'cooAck' ? 'Pending COO Acknowledgment' : mode === 'prepareCoo' ? 'Submitted' : 'Draft'
    saveMutation.mutate(buildFormPayload(statusTarget))
  }

  const editingVoucherObj = useMemo(
    () => (editingId ? vouchers.find((v) => v.id === editingId) ?? null : null),
    [editingId, vouchers],
  )

  const handleUploadFormAttachment = async (file?: File) => {
    if (!file || !editingId) return
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Attachment size must be under 10 MB.')
      return
    }
    setAttUploading(true)
    try {
      const contentBase64 = await readFileAsBase64(file)
      await uploadPaymentVoucherAttachment(editingId, {
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        size: file.size,
        contentBase64,
        description: file.name,
      })
      await queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] })
      toast.success(`Attached "${file.name}". COO can review it directly.`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to attach supporting document.')
    } finally {
      setAttUploading(false)
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ABH Header Banner */}
      <div
        className="rounded-2xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden"
        style={{
          background: 'linear-gradient(105deg, #26225b 0%, #1b4d78 58%, #047a80 100%)',
        }}
      >
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/20 text-white backdrop-blur-sm">
                Finance & Invoicing
              </span>
              <span className="text-xs text-white/80">Ethiopian Ministry of Revenue Standard</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 text-white">
              Payment Vouchers (የክፍያ ማዘዣ)
            </h1>
            <p className="text-sm text-white/80 mt-1 max-w-2xl">
              Sequential Payment Reference Numbers, 3% WHT validation (&gt;ETB 20k Goods / &gt;ETB 10k Services), and Parallel COO/CEO Control (Initial Ack → Liya PV Prep → Final COO/CEO Approval → Release Auth ≤ 5M COO / &gt; 5M CEO).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('registry')}
              className={`px-3.5 py-2 rounded-xl font-semibold text-xs transition-all cursor-pointer ${
                activeTab === 'registry'
                  ? 'bg-white text-[#26225b] shadow'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              PV Registry
            </button>
            {Boolean(access?.canActAsCoo || access?.canActAsCeo || access?.canPreparePv || access?.isFad) ? (
              <button
                type="button"
                onClick={() => setActiveTab('coo')}
                className={`px-3.5 py-2 rounded-xl font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'coo'
                    ? 'bg-white text-[#26225b] shadow'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Executive Desk (COO / CEO)
              </button>
            ) : null}
            <button
              type="button"
              onClick={openNewForm}
              className="px-4 py-2 rounded-xl bg-teal-500 text-white font-semibold text-xs hover:bg-teal-400 shadow transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Payment Request / PV
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Bar */}
      {activeTab === 'registry' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-3 rounded-lg bg-indigo-50 text-indigo-600">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Vouchers</p>
              <p className="text-lg font-bold text-slate-900">{stats.totalCount}</p>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-3 rounded-lg bg-emerald-50 text-emerald-600">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Disbursed (ETB)</p>
              <p className="text-lg font-bold text-slate-900">{stats.totalDisbursed}</p>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-3 rounded-lg bg-amber-50 text-amber-600">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">In Review / Approval</p>
              <p className="text-lg font-bold text-slate-900">{stats.pendingCount}</p>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-3 rounded-lg bg-cyan-50 text-cyan-600">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">VAT & WHT Deducted (ETB)</p>
              <p className="text-lg font-bold text-slate-900">{stats.totalTax}</p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 0: DEDICATED COO PAYMENT DESK */}
      {activeTab === 'coo' && (
        <CooPaymentDesk
          vouchers={vouchers}
          access={access}
          onEditVoucher={openEditForm}
          onPrintVoucher={openPrintView}
        />
      )}

      {/* TAB 1: REGISTRY (LIST VIEW) */}
      {activeTab === 'registry' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Controls bar */}
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3 bg-slate-50/50">
            <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              {[
                'all',
                'pending coo acknowledgment',
                'acknowledged for pv prep',
                'draft',
                'submitted',
                'approved',
                'release authorized',
                'paid',
              ].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer whitespace-nowrap ${
                    filterStatus === st
                      ? 'bg-[#1b4d78] text-white shadow-sm'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search PV#, Payee, Cheque..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#1b4d78]"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[980px]">
              <thead>
                <tr className="bg-slate-100/75 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4 w-32">PV Number</th>
                  <th className="py-3 px-4 w-24">Date</th>
                  <th className="py-3 px-4">Payee / Beneficiary</th>
                  <th className="py-3 px-4 w-44">Payment Mode & Ref</th>
                  <th className="py-3 px-4 text-right w-28">Gross (ETB)</th>
                  <th className="py-3 px-4 text-right w-24">VAT (15%)</th>
                  <th className="py-3 px-4 text-right w-24">WHT Deducted</th>
                  <th className="py-3 px-4 text-right w-32">Net Payable</th>
                  <th className="py-3 px-4 text-center w-28">Status</th>
                  <th className="py-3 px-4 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLoading ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500">
                      Loading payment vouchers...
                    </td>
                  </tr>
                ) : vouchers.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500">
                      No payment vouchers found. Click "New Payment Voucher" to create one.
                    </td>
                  </tr>
                ) : (
                  vouchers.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-semibold text-[#1b4d78]">
                        <button
                          onClick={() => openPrintView(v)}
                          className="hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          {v.pvNo}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{v.date}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{v.payeeName}</div>
                        {v.payeeTin && (
                          <div className="text-[10px] text-slate-500">TIN: {v.payeeTin}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <span className="font-medium">{v.paymentMode}</span>
                        <div className="text-[10px] font-mono text-slate-600">
                          Ref: {v.paymentReferenceNo || v.chequeOrRefNo || 'Auto'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-medium tabular-nums whitespace-nowrap">
                        {(v.totalGross || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-600 tabular-nums whitespace-nowrap">
                        {(v.totalVat || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-right text-rose-600 tabular-nums whitespace-nowrap">
                        {(v.totalWht || 0) > 0 ? `-${(v.totalWht).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '0.00'}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {(v.totalNet || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            v.status === 'Approved' || v.status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : v.status === 'Under Review' || v.status === 'Submitted'
                              ? 'bg-amber-100 text-amber-800'
                              : v.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            title="Print / View Voucher"
                            onClick={() => openPrintView(v)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {(v.status === 'Draft' || v.status === 'Acknowledged for PV Prep' || v.status === 'Rejected') && (
                            <>
                              <button
                                title="Edit / Prepare PV"
                                onClick={() => openEditForm(v)}
                                className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600 cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {v.status === 'Draft' ? (
                                <button
                                  title="Step 1: Submit Request for Initial COO Acknowledgment"
                                  onClick={() => submitForCooAckMutation.mutate(v.id)}
                                  className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-700 cursor-pointer"
                                >
                                  <ShieldCheck className="w-4 h-4" />
                                </button>
                              ) : null}
                              <button
                                title="Submit Prepared PV to COO"
                                onClick={() =>
                                  v.status === 'Acknowledged for PV Prep'
                                    ? prepareForFinalCooMutation.mutate({ id: v.id })
                                    : submitMutation.mutate(v.id)
                                }
                                className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600 cursor-pointer"
                              >
                                <Send className="w-4 h-4" />
                              </button>
                              {v.status === 'Draft' || v.status === 'Rejected' ? (
                                <button
                                  title="Delete Draft"
                                  onClick={() => deleteMutation.mutate(v.id)}
                                  className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              ) : null}
                            </>
                          )}
                          {(v.status === 'Pending COO Acknowledgment' || v.status === 'Submitted' || v.status === 'Under Review' || v.status === 'Approved' || v.status === 'Release Authorized') && (
                            <button
                              title="Open in COO Payment Desk"
                              onClick={() => setActiveTab('coo')}
                              className="px-2 py-1 rounded-md bg-[#1b4d78] text-white text-[11px] font-semibold hover:bg-[#153e61] cursor-pointer"
                            >
                              COO Desk
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: FORM (CREATE / EDIT) */}
      {activeTab === 'form' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? `Edit Payment Voucher (${pvNo})` : 'Prepare New Payment Voucher (የክፍያ ማዘዣ)'}
              </h2>
              <p className="text-xs text-slate-500">
                Enter vendor/payee details, paying bank account, and distribution accounting lines.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleSaveForm('draft')}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => handleSaveForm('cooAck')}
                className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Step 1: Send for Initial COO Ack
              </button>
              <button
                type="button"
                onClick={() => handleSaveForm('prepareCoo')}
                className="px-4 py-2 rounded-xl bg-[#1b4d78] text-white text-xs font-semibold hover:bg-[#153e61] flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Step 3: Submit Prepared PV to COO
              </button>
            </div>
          </div>

          {/* Section 1: Header Information */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Voucher Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payee Category
              </label>
              <select
                value={payeeType}
                onChange={(e) => setPayeeType(e.target.value as PayeeType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              >
                <option value="Vendor">Vendor / Supplier</option>
                <option value="Employee">Employee (Staff)</option>
                <option value="Other">Other Organization</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payee / Beneficiary Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Ethio Telecom Enterprise"
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Taxpayer Identification Number (TIN)
              </label>
              <input
                type="text"
                placeholder="10-digit Ethiopian TIN"
                value={payeeTin}
                onChange={(e) => setPayeeTin(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              >
                <option value="Bank Transfer">Bank Transfer (Electronic)</option>
                <option value="Cheque">Bank Cheque</option>
                <option value="Cash">Cash Voucher</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paying Bank Account
              </label>
              <input
                type="text"
                placeholder="e.g. CBE - Main Branch / Awash Bank"
                value={bankAccountName}
                onChange={(e) => setBankAccountName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Reference No. (Auto-Generated Sequential)
              </label>
              <input
                type="text"
                readOnly
                value={paymentReferenceNo || nextRefPreview || 'Auto-assigned on save (PAY-REF-YYYY-NNNN)'}
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-mono font-semibold text-slate-700 cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cheque / Bank Transfer Slip No. (Optional)
              </label>
              <input
                type="text"
                placeholder="Entered at payment release (if applicable)"
                value={chequeOrRefNo}
                onChange={(e) => setChequeOrRefNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Source / Payment Category
              </label>
              <select
                value={sourceRequestType}
                onChange={(e) => setSourceRequestType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              >
                <option value="Direct Payment">Direct Payment / Invoice</option>
                <option value="Advance Payment">Advance Payment Request</option>
                <option value="Staff Claim">Staff Claim / Reimbursement</option>
                <option value="Medical Claim">Medical Claim</option>
                <option value="Local Purchase">Local Purchase Payment</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Project / Description / Assignment Purpose
              </label>
              <input
                type="text"
                placeholder="Activity description or project reference (e.g. Safaricom survey supplies)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:ring-1 focus:ring-[#1b4d78]"
              />
            </div>
          </div>

          {/* Supporting Documents (Visible in COO Review) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-800">Supporting Documents (Reviewed by COO)</h3>
                <p className="text-[11px] text-slate-500">
                  {editingId
                    ? 'Attach proformas, invoices, receipts, or request approvals for COO review.'
                    : 'Save Draft first, then upload supporting documents here or from the COO Payment Desk.'}
                </p>
              </div>
              {editingId ? (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100">
                  <Upload className="h-3.5 w-3.5" />
                  {attUploading ? 'Uploading…' : 'Attach Supporting Doc'}
                  <input
                    type="file"
                    className="sr-only"
                    disabled={attUploading}
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      void handleUploadFormAttachment(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
              ) : null}
            </div>
            {editingVoucherObj?.attachments && editingVoucherObj.attachments.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {editingVoucherObj.attachments.map((att) => (
                  <div key={att.id} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs">
                    <button
                      type="button"
                      onClick={() => void downloadPaymentVoucherAttachment(editingVoucherObj.id, att)}
                      className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      {att.fileName}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deletePaymentVoucherAttachment(editingVoucherObj.id, att.id).then(() =>
                          queryClient.invalidateQueries({ queryKey: ['paymentVouchers'] }),
                        )
                      }
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      title="Remove attachment"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Section 2: Accounting Lines */}
          <div className="space-y-3 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Accounting & Budget Distribution Lines
              </h3>
              <button
                type="button"
                onClick={handleAddLine}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-600" />
                Add Distribution Line
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-xs">
              <table className="w-full text-left border-collapse text-xs min-w-[920px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-3">Description / Narration</th>
                    <th className="py-2.5 px-3 w-32">G/L Account</th>
                    <th className="py-2.5 px-3 w-24 text-center">Division</th>
                    <th className="py-2.5 px-3 w-36 text-right">Gross (ETB)</th>
                    <th className="py-2.5 px-3 w-28 text-center">VAT Rate</th>
                    <th className="py-2.5 px-3 w-44">WHT Rule / Category</th>
                    <th className="py-2.5 px-3 w-36 text-right">Net (ETB)</th>
                    <th className="py-2.5 px-3 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lines.map((l, idx) => {
                    const gross = Number(l.grossAmount || 0)
                    const vRate = Number(l.vatRate || 0)
                    const wCalc = lineWhtFor(l)
                    const vAmt = vRate > 0 ? Math.round(gross * (vRate / 100) * 100) / 100 : 0
                    const net = Math.max(0, Math.round((gross + vAmt - wCalc.amount) * 100) / 100)

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3 text-slate-400 font-medium text-center">{idx + 1}</td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder="Line narration"
                            value={l.description || ''}
                            onChange={(e) => handleLineChange(idx, 'description', e.target.value)}
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder="e.g. 54100"
                            value={l.glAccountNo || ''}
                            onChange={(e) => handleLineChange(idx, 'glAccountNo', e.target.value)}
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder="ADM / OPS"
                            value={l.divisionCode || 'ADM'}
                            onChange={(e) => handleLineChange(idx, 'divisionCode', e.target.value)}
                            className="w-full text-center rounded border border-slate-200 px-2 py-1.5 text-xs uppercase focus:ring-1 focus:ring-[#1b4d78]"
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={l.grossAmount || ''}
                            onChange={(e) =>
                              handleLineChange(idx, 'grossAmount', parseFloat(e.target.value) || 0)
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs text-right font-medium focus:ring-1 focus:ring-[#1b4d78]"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={l.vatRate ?? 15}
                            onChange={(e) =>
                              handleLineChange(idx, 'vatRate', parseInt(e.target.value, 10))
                            }
                            className="w-full rounded border border-slate-200 px-1.5 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                          >
                            <option value={15}>15% VAT</option>
                            <option value={0}>0% Exempt</option>
                          </select>
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={l.transactionType || `custom:${l.whtRate ?? 0}`}
                            onChange={(e) => {
                              const val = e.target.value
                              if (val === 'goods' || val === 'services' || val === 'exempt') {
                                handleLineChange(idx, 'transactionType', val as PurchaseTransactionType)
                              } else {
                                const rate = Number(val.split(':')[1] ?? 0)
                                setLines((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, transactionType: 'custom', whtRate: rate } : row,
                                  ),
                                )
                              }
                            }}
                            className="w-full rounded border border-slate-200 px-1.5 py-1.5 text-xs focus:ring-1 focus:ring-[#1b4d78]"
                          >
                            <option value="goods">Goods (&gt;20k → 3% WHT)</option>
                            <option value="services">Services (&gt;10k → 3% WHT)</option>
                            <option value="exempt">Exempt (0% WHT)</option>
                            <option value="custom:2">Legacy 2% WHT</option>
                            <option value="custom:30">30% Non-TIN</option>
                          </select>
                          <div className="mt-0.5 text-[10px] text-slate-500">{wCalc.badge}</div>
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {net.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            disabled={lines.length <= 1}
                            className="text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer p-1"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals Summary Banner */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Ethiopian Tax Summary:</span> 15% VAT added, Withholding Tax (2% / 30%) deducted at source.
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500">Total Gross:</span>{' '}
                  <span className="font-semibold text-slate-900">
                    ETB {calculatedSummary.gross.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">VAT (15%):</span>{' '}
                  <span className="font-semibold text-emerald-600">
                    +ETB {calculatedSummary.vat.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">WHT:</span>{' '}
                  <span className="font-semibold text-rose-600">
                    {calculatedSummary.wht > 0 ? `-ETB ${calculatedSummary.wht.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : 'ETB 0.00'}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#1b4d78] pl-2 sm:border-l sm:border-slate-300">
                  Net Payable: ETB {calculatedSummary.net.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRINT PREVIEW (ETHIOPIAN MINISTRY OF REVENUE OFFICIAL TEMPLATE) */}
      {activeTab === 'print' && selectedVoucher && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm print:hidden">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Official Ministry of Revenue Voucher Preview</span>
              <span className="text-xs text-slate-400">|</span>
              <span className="text-xs text-slate-500">{selectedVoucher.pvNo}</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-[#1b4d78] text-white text-xs font-semibold hover:bg-[#153e61] flex items-center gap-2 cursor-pointer shadow"
              >
                <Printer className="w-4 h-4" />
                Print Voucher
              </button>
            </div>
          </div>

          {/* Official Document Layout */}
          <div className="bg-white p-8 rounded-2xl border border-slate-300 shadow-md max-w-4xl mx-auto print:border-none print:shadow-none print:p-0">
            {/* Header */}
            <div className="text-center border-b-2 border-slate-800 pb-4 mb-6">
              <div className="flex items-center justify-center gap-3 mb-1">
                <div className="w-10 h-10 rounded-full bg-[#26225b] text-white flex items-center justify-center font-bold text-lg">
                  ABH
                </div>
                <div className="text-left">
                  <h2 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
                    ABH PARTNERS PLC
                  </h2>
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest">
                    Knowledge. Synergy. Impact. • Addis Ababa, Ethiopia
                  </p>
                </div>
              </div>
              <h3 className="text-base font-extrabold uppercase tracking-wide text-slate-900 mt-3">
                PAYMENT VOUCHER / የክፍያ ማዘዣ ሰነድ
              </h3>
            </div>

            {/* Meta Grid */}
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs border border-slate-300 p-4 rounded-lg mb-6 bg-slate-50/50">
              <div className="flex justify-between border-b border-slate-200 pb-1">
                <span className="font-semibold text-slate-600">Voucher No:</span>
                <span className="font-bold text-slate-900">{selectedVoucher.pvNo}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1">
                <span className="font-semibold text-slate-600">Date:</span>
                <span className="text-slate-900">{selectedVoucher.date}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1">
                <span className="font-semibold text-slate-600">Paid To (Payee):</span>
                <span className="font-bold text-slate-900">{selectedVoucher.payeeName}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1">
                <span className="font-semibold text-slate-600">Payee TIN:</span>
                <span className="text-slate-900">{selectedVoucher.payeeTin || 'N/A'}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1">
                <span className="font-semibold text-slate-600">Payment Mode:</span>
                <span className="text-slate-900">{selectedVoucher.paymentMode}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1">
                <span className="font-semibold text-slate-600">Payment Ref No:</span>
                <span className="font-mono font-bold text-slate-900">
                  {selectedVoucher.paymentReferenceNo || selectedVoucher.chequeOrRefNo || 'N/A'}
                </span>
              </div>
              <div className="col-span-2 flex justify-between pt-1">
                <span className="font-semibold text-slate-600">Paying Bank Account:</span>
                <span className="text-slate-900 font-medium">
                  {selectedVoucher.bankAccountName} {selectedVoucher.bankAccountNo ? `(${selectedVoucher.bankAccountNo})` : ''}
                </span>
              </div>
              {selectedVoucher.description && (
                <div className="col-span-2 pt-1 border-t border-slate-200">
                  <span className="font-semibold text-slate-600">Description / Purpose:</span>
                  <p className="mt-0.5 text-slate-800">{selectedVoucher.description}</p>
                </div>
              )}
            </div>

            {/* Lines Table */}
            <div className="mb-6 overflow-x-auto">
              <table className="w-full text-left border-collapse border border-slate-300 text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                    <th className="p-2 border-r border-slate-300 w-10 text-center">Item</th>
                    <th className="p-2 border-r border-slate-300">G/L Account & Narration</th>
                    <th className="p-2 border-r border-slate-300 w-16 text-center">Div</th>
                    <th className="p-2 border-r border-slate-300 w-28 text-right">Gross (ETB)</th>
                    <th className="p-2 border-r border-slate-300 w-24 text-right">VAT (15%)</th>
                    <th className="p-2 border-r border-slate-300 w-24 text-right">WHT Deducted</th>
                    <th className="p-2 text-right w-32">Net Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(selectedVoucher.lines || []).map((line, idx) => (
                    <tr key={idx}>
                      <td className="p-2 border-r border-slate-200 text-center text-slate-500 font-medium">
                        {idx + 1}
                      </td>
                      <td className="p-2 border-r border-slate-200">
                        <div className="font-semibold text-slate-900">
                          {line.glAccountNo} - {line.glAccountName || 'General Expense'}
                        </div>
                        <div className="text-[11px] text-slate-600">{line.description}</div>
                      </td>
                      <td className="p-2 border-r border-slate-200 text-center text-slate-600">
                        {line.divisionCode || 'ADM'}
                      </td>
                      <td className="p-2 border-r border-slate-200 text-right tabular-nums whitespace-nowrap">
                        {(line.grossAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2 border-r border-slate-200 text-right tabular-nums text-emerald-700 whitespace-nowrap">
                        {(line.vatAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2 border-r border-slate-200 text-right tabular-nums text-rose-700 whitespace-nowrap">
                        {(line.whtAmount || 0) > 0 ? `-${(line.whtAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '0.00'}
                      </td>
                      <td className="p-2 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {(line.netAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-slate-400 font-bold text-slate-900">
                    <td colSpan={3} className="p-2 text-right uppercase border-r border-slate-300">
                      Total Disbursed:
                    </td>
                    <td className="p-2 text-right border-r border-slate-300 tabular-nums whitespace-nowrap">
                      {(selectedVoucher.totalGross || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-2 text-right border-r border-slate-300 tabular-nums text-emerald-700 whitespace-nowrap">
                      {(selectedVoucher.totalVat || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-2 text-right border-r border-slate-300 tabular-nums text-rose-700 whitespace-nowrap">
                      {(selectedVoucher.totalWht || 0) > 0 ? `-${(selectedVoucher.totalWht).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '0.00'}
                    </td>
                    <td className="p-2 text-right font-extrabold text-[#1b4d78] tabular-nums text-sm whitespace-nowrap">
                      {(selectedVoucher.totalNet || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Amount in words */}
            <div className="border border-slate-300 p-3 rounded-lg mb-8 bg-slate-50 text-xs">
              <span className="font-semibold text-slate-700">Amount in Words: </span>
              <span className="font-bold text-slate-900 italic">
                {selectedVoucher.amountInWords || 'Zero Ethiopian Birr Only'}
              </span>
            </div>

            {/* 4-Signature Official Approval Block (COO & CEO Parallel + Threshold Release) */}
            <div className="grid grid-cols-2 md:grid-cols-4 print:grid-cols-4 gap-3 text-xs border border-slate-300 rounded-lg p-3 text-center">
              {/* 1. Initial COO / CEO Ack */}
              <div className="border-r border-slate-200 pr-2 flex flex-col justify-between h-28">
                <div>
                  <p className="font-bold text-slate-800 uppercase text-[10px]">1. Initial Exec Ack.</p>
                  <p className="text-[11px] font-semibold text-slate-900 mt-1">
                    {selectedVoucher.cooInitialAcknowledgment?.name ||
                      selectedVoucher.ceoInitialAcknowledgment?.name ||
                      'Pending COO / CEO'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {selectedVoucher.cooInitialAcknowledgment?.title ||
                      selectedVoucher.ceoInitialAcknowledgment?.title ||
                      'COO / CEO Parallel'}
                  </p>
                </div>
                <div className="border-t border-slate-300 pt-1 text-[9px] text-slate-400">
                  {selectedVoucher.cooInitialAcknowledgment?.date?.slice(0, 10) ||
                    selectedVoucher.ceoInitialAcknowledgment?.date?.slice(0, 10) ||
                    'Signature & Date'}
                </div>
              </div>

              {/* 2. Prepared by (Liya / Payables) */}
              <div className="md:border-r border-slate-200 pr-2 flex flex-col justify-between h-28">
                <div>
                  <p className="font-bold text-slate-800 uppercase text-[10px]">2. Prepared By</p>
                  <p className="text-[11px] font-semibold text-slate-900 mt-1">
                    {selectedVoucher.preparedBy?.name || 'Liya (Payables)'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {selectedVoucher.preparedBy?.title || 'Finance Payables Officer'}
                  </p>
                </div>
                <div className="border-t border-slate-300 pt-1 text-[9px] text-slate-400">
                  {selectedVoucher.preparedBy?.date?.slice(0, 10) || 'Signature & Date'}
                </div>
              </div>

              {/* 3. Final COO / CEO Approval */}
              <div className="border-r border-slate-200 pr-2 flex flex-col justify-between h-28">
                <div>
                  <p className="font-bold text-slate-800 uppercase text-[10px]">3. Final Exec Approval</p>
                  <p className="text-[11px] font-semibold text-slate-900 mt-1">
                    {selectedVoucher.cooFinalApproval?.name ||
                      selectedVoucher.ceoFinalApproval?.name ||
                      selectedVoucher.approvedBy?.name ||
                      'Pending COO / CEO'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {selectedVoucher.cooFinalApproval?.title ||
                      selectedVoucher.ceoFinalApproval?.title ||
                      selectedVoucher.approvedBy?.title ||
                      'COO / CEO'}
                  </p>
                </div>
                <div className="border-t border-slate-300 pt-1 text-[9px] text-slate-400">
                  {selectedVoucher.cooFinalApproval?.date?.slice(0, 10) ||
                    selectedVoucher.ceoFinalApproval?.date?.slice(0, 10) ||
                    selectedVoucher.approvedBy?.date?.slice(0, 10) ||
                    'Signature & Date'}
                </div>
              </div>

              {/* 4. Release Authorization (COO <= 5M / CEO > 5M) */}
              <div className="flex flex-col justify-between h-28">
                <div>
                  <p className="font-bold text-slate-800 uppercase text-[10px]">
                    4. {(selectedVoucher.requiredReleaseRole || ((selectedVoucher.totalNet || selectedVoucher.totalGross) > 5_000_000 ? 'CEO' : 'COO'))} Release Auth.
                  </p>
                  <p className="text-[11px] font-semibold text-slate-900 mt-1">
                    {selectedVoucher.ceoReleaseAuthorization?.name ||
                      selectedVoucher.cooReleaseAuthorization?.name ||
                      selectedVoucher.receivedBy?.name ||
                      'Pending Release Auth'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {selectedVoucher.ceoReleaseAuthorization?.paymentMode ||
                      selectedVoucher.cooReleaseAuthorization?.paymentMode ||
                      selectedVoucher.paymentMode}
                  </p>
                </div>
                <div className="border-t border-slate-300 pt-1 text-[9px] text-slate-400">
                  {selectedVoucher.ceoReleaseAuthorization?.date?.slice(0, 10) ||
                    selectedVoucher.cooReleaseAuthorization?.date?.slice(0, 10) ||
                    'Signature & Date'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PaymentVoucherPage
