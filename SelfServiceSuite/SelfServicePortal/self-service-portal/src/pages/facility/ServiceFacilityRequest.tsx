import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
  Wrench,
  Building,
  ArrowLeft,
  Edit,
  Send,
  XCircle,
  Trash2,
  Save,
  UploadCloud,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileCheck,
  ChevronDown,
  Layers,
  Paperclip,
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/feedback/ToastProvider'
import { useConfirm } from '@/components/feedback/ConfirmProvider'
import { useProgress } from '@/components/feedback/ProgressProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/shared/StatusBadge'
import {
  SERVICE_CATEGORIES,
  FACILITY_CATEGORIES,
  type ServiceFacilityType,
  type ServiceFacilityDocument,
  type ServiceFacilityPayload,
  fetchServiceFacilityRequests,
  fetchServiceFacilityDetail,
  saveServiceFacilityDraft,
  cancelServiceFacilityRequest,
  deleteServiceFacilityRequest,
} from '@/api/endpoints/serviceFacility'

const DURATION_OPTIONS = [
  { value: '', label: 'Select duration (Optional)' },
  { value: 'Half Day (Morning / Afternoon)', label: 'Half Day (Morning / Afternoon)' },
  { value: 'Full Day', label: 'Full Day' },
  { value: '2 - 3 Days', label: '2 - 3 Days' },
  { value: '1 Week', label: '1 Week' },
  { value: '2 Weeks', label: '2 Weeks' },
  { value: '1 Month', label: '1 Month' },
  { value: 'Long Term / Permanent', label: 'Long Term / Permanent' },
  { value: 'Other', label: 'Other' },
]

const LOCATION_OPTIONS = [
  { value: '', label: 'Select location / site' },
  { value: 'Head Office - Main Building', label: 'Head Office - Main Building' },
  { value: 'Head Office - Annex Office', label: 'Head Office - Annex Office' },
  { value: 'Conference Room 1 (Ground Floor)', label: 'Conference Room 1 (Ground Floor)' },
  { value: 'Conference Room 2 (1st Floor)', label: 'Conference Room 2 (1st Floor)' },
  { value: 'Executive Boardroom', label: 'Executive Boardroom' },
  { value: 'Training Hall A', label: 'Training Hall A' },
  { value: 'Training Hall B', label: 'Training Hall B' },
  { value: 'Branch Office - Addis Ababa', label: 'Branch Office - Addis Ababa' },
  { value: 'Regional Project Office', label: 'Regional Project Office' },
  { value: 'Other Site / Off-site Venue', label: 'Other Site / Off-site Venue' },
]

const PRIORITY_OPTIONS = [
  { value: 'Low', label: 'Low' },
  { value: 'Medium', label: 'Medium' },
  { value: 'High', label: 'High' },
  { value: 'Urgent', label: 'Urgent' },
]

export function ServiceFacilityRequest() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { employee } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const progress = useProgress()

  const [viewMode, setViewMode] = useState<'form' | 'history'>('form')
  const [requestType, setRequestType] = useState<ServiceFacilityType>('service')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [activeRequest, setActiveRequest] = useState<ServiceFacilityDocument | null>(null)
  const [requestList, setRequestList] = useState<ServiceFacilityDocument[]>([])
  const [loadingList, setLoadingList] = useState(false)
  const [isReadOnly, setIsReadOnly] = useState(false)

  // Service fields
  const [serviceCategory, setServiceCategory] = useState<string>('')
  const [preferredDate, setPreferredDate] = useState<string>('')
  const [priorityLevel, setPriorityLevel] = useState<'Low' | 'Medium' | 'High' | 'Urgent'>('Medium')
  const [serviceDescription, setServiceDescription] = useState<string>('')

  // Facility fields
  const [facilityCategory, setFacilityCategory] = useState<string>('')
  const [facilityResourceRequired, setFacilityResourceRequired] = useState<string>('')
  const [quantity, setQuantity] = useState<string>('1')
  const [requiredDate, setRequiredDate] = useState<string>('')
  const [duration, setDuration] = useState<string>('')
  const [locationSite, setLocationSite] = useState<string>('')
  const [purposeJustification, setPurposeJustification] = useState<string>('')

  // Shared fields
  const [additionalInformation, setAdditionalInformation] = useState<string>('')
  const [attachments, setAttachments] = useState<
    Array<{ id: string; name: string; size: number; type: string; uploadedAt: string }>
  >([])

  const fileInputRef = useRef<HTMLInputElement>(null)

  const serviceCategoryOptions = useMemo(
    () => SERVICE_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
    [],
  )

  const facilityCategoryOptions = useMemo(
    () => FACILITY_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
    [],
  )

  // Load history list
  const loadHistory = async () => {
    setLoadingList(true)
    try {
      const rows = await fetchServiceFacilityRequests()
      setRequestList(rows)
    } catch {
      // ignore
    } finally {
      setLoadingList(false)
    }
  }

  useEffect(() => {
    void loadHistory()
  }, [])

  // Check URL params for document ID
  useEffect(() => {
    const id = searchParams.get('id')
    if (id) {
      void openDocument(id)
    }
  }, [searchParams])

  const openDocument = async (id: string) => {
    try {
      const doc = await fetchServiceFacilityDetail(id)
      setActiveRequest(doc)
      setEditingId(doc.id)
      setRequestType(doc.requestType)
      setIsReadOnly(doc.status !== 'Draft')

      // Fill state
      if (doc.requestType === 'service') {
        setServiceCategory(doc.serviceCategory || '')
        setPreferredDate(doc.preferredDate || '')
        setPriorityLevel(doc.priorityLevel || 'Medium')
        setServiceDescription(doc.serviceDescription || '')
      } else {
        setFacilityCategory(doc.facilityCategory || '')
        setFacilityResourceRequired(doc.facilityResourceRequired || '')
        setQuantity(doc.quantity ? String(doc.quantity) : '1')
        setRequiredDate(doc.requiredDate || '')
        setDuration(doc.duration || '')
        setLocationSite(doc.locationSite || '')
        setPurposeJustification(doc.purposeJustification || '')
      }
      setAdditionalInformation(doc.additionalInformation || '')
      setAttachments(doc.attachments || [])
      setViewMode('form')
    } catch {
      toast.error('Failed to load request details', 'Error')
    }
  }

  const resetForm = () => {
    setEditingId(null)
    setActiveRequest(null)
    setIsReadOnly(false)
    setRequestType('service')
    setServiceCategory('')
    setPreferredDate('')
    setPriorityLevel('Medium')
    setServiceDescription('')
    setFacilityCategory('')
    setFacilityResourceRequired('')
    setQuantity('1')
    setRequiredDate('')
    setDuration('')
    setLocationSite('')
    setPurposeJustification('')
    setAdditionalInformation('')
    setAttachments([])
    setViewMode('form')
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const newFiles = Array.from(files).map((f) => ({
      id: `att-${Date.now()}-${Math.random()}`,
      name: f.name,
      size: f.size,
      type: f.type || 'application/octet-stream',
      uploadedAt: new Date().toISOString(),
    }))

    setAttachments((prev) => [...prev, ...newFiles])
    toast.success(`Attached ${files.length} document(s)`)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const removeAttachment = (id: string) => {
    if (isReadOnly) return
    setAttachments((prev) => prev.filter((a) => a.id !== id))
  }

  const validateForm = () => {
    if (requestType === 'service') {
      if (!serviceCategory) {
        toast.error('Please select a Service Category', 'Required')
        return false
      }
      if (!preferredDate) {
        toast.error('Please select a Preferred Date', 'Required')
        return false
      }
      if (!serviceDescription.trim()) {
        toast.error('Please describe the service required', 'Required')
        return false
      }
    } else {
      if (!facilityCategory) {
        toast.error('Please select a Facility Category', 'Required')
        return false
      }
      if (!facilityResourceRequired.trim()) {
        toast.error('Please specify the Facility / Resource required', 'Required')
        return false
      }
      if (!quantity || Number(quantity) <= 0) {
        toast.error('Please enter a valid Quantity (at least 1)', 'Required')
        return false
      }
      if (!requiredDate) {
        toast.error('Please select the Required Date', 'Required')
        return false
      }
      if (!locationSite) {
        toast.error('Please select the Location / Site', 'Required')
        return false
      }
      if (!purposeJustification.trim()) {
        toast.error('Please provide a Purpose / Justification for the facility', 'Required')
        return false
      }
    }
    return true
  }

  const handleSaveDraft = async () => {
    const payload: ServiceFacilityPayload = {
      id: editingId || undefined,
      requestType,
      serviceCategory: requestType === 'service' ? serviceCategory : undefined,
      preferredDate: requestType === 'service' ? preferredDate : undefined,
      priorityLevel: requestType === 'service' ? priorityLevel : undefined,
      serviceDescription: requestType === 'service' ? serviceDescription : undefined,
      facilityCategory: requestType === 'facility' ? facilityCategory : undefined,
      facilityResourceRequired: requestType === 'facility' ? facilityResourceRequired : undefined,
      quantity: requestType === 'facility' ? Number(quantity) : undefined,
      requiredDate: requestType === 'facility' ? requiredDate : undefined,
      duration: requestType === 'facility' ? duration : undefined,
      locationSite: requestType === 'facility' ? locationSite : undefined,
      purposeJustification: requestType === 'facility' ? purposeJustification : undefined,
      additionalInformation,
      attachments,
      submitImmediately: false,
    }

    const progId = progress.show({ title: 'Saving Draft...', message: 'Saving your request draft' })
    try {
      const saved = await saveServiceFacilityDraft(payload)
      setActiveRequest(saved)
      setEditingId(saved.id)
      toast.success(`Draft ${saved.requestNo} saved successfully`)
      void loadHistory()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save draft', 'Error')
    } finally {
      progress.hide(progId)
    }
  }

  const handleSubmitForApproval = async () => {
    if (!validateForm()) return

    const confirmed = await confirm({
      title: 'Submit for Approval',
      message: `Submit this ${requestType === 'service' ? 'Service' : 'Facility'} Request for managerial approval?`,
      confirmLabel: 'Submit Request',
      tone: 'default',
    })
    if (!confirmed) return

    const payload: ServiceFacilityPayload = {
      id: editingId || undefined,
      requestType,
      serviceCategory: requestType === 'service' ? serviceCategory : undefined,
      preferredDate: requestType === 'service' ? preferredDate : undefined,
      priorityLevel: requestType === 'service' ? priorityLevel : undefined,
      serviceDescription: requestType === 'service' ? serviceDescription : undefined,
      facilityCategory: requestType === 'facility' ? facilityCategory : undefined,
      facilityResourceRequired: requestType === 'facility' ? facilityResourceRequired : undefined,
      quantity: requestType === 'facility' ? Number(quantity) : undefined,
      requiredDate: requestType === 'facility' ? requiredDate : undefined,
      duration: requestType === 'facility' ? duration : undefined,
      locationSite: requestType === 'facility' ? locationSite : undefined,
      purposeJustification: requestType === 'facility' ? purposeJustification : undefined,
      additionalInformation,
      attachments,
      submitImmediately: true,
    }

    const progId = progress.show({ title: 'Submitting...', message: 'Submitting request for approval' })
    try {
      const saved = await saveServiceFacilityDraft(payload)
      setActiveRequest(saved)
      setEditingId(saved.id)
      setIsReadOnly(true)
      toast.success(`Request ${saved.requestNo} submitted for approval`)
      void loadHistory()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Submission failed', 'Error')
    } finally {
      progress.hide(progId)
    }
  }

  const handleDeleteDraft = async () => {
    if (!editingId) return
    const confirmed = await confirm({
      title: 'Delete Draft',
      message: 'Are you sure you want to permanently delete this draft request?',
      confirmLabel: 'Delete Draft',
      tone: 'danger',
    })
    if (!confirmed) return

    const progId = progress.show({ title: 'Deleting...', message: 'Deleting draft' })
    try {
      await deleteServiceFacilityRequest(editingId)
      toast.success('Draft deleted successfully')
      resetForm()
      void loadHistory()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Delete failed', 'Error')
    } finally {
      progress.hide(progId)
    }
  }

  const handleCancelRequest = async () => {
    if (!editingId) return
    const confirmed = await confirm({
      title: 'Cancel Request',
      message: 'Cancel this pending request?',
      confirmLabel: 'Yes, Cancel',
      tone: 'danger',
    })
    if (!confirmed) return

    try {
      const cancelled = await cancelServiceFacilityRequest(editingId)
      setActiveRequest(cancelled)
      toast.success(`Request ${cancelled.requestNo} has been cancelled`)
      void loadHistory()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Cancel failed', 'Error')
    }
  }

  const todayStr = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  return (
    <PageWrapper title="Service & Facility Management">
      <div className="mx-auto max-w-6xl space-y-6 pb-20">
        {/* Navigation & View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (viewMode === 'history') setViewMode('form')
                else navigate(-1)
              }}
              className="gap-1.5 text-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <div className="flex items-center gap-2 pl-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white shadow-sm">
                <Wrench className="h-4 w-4" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">Service &amp; Facility Request</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {viewMode === 'form' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode('history')}
                className="gap-1 text-slate-700"
              >
                <Layers className="h-4 w-4" />
                View History ({requestList.length})
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={resetForm}
                className="gap-1 bg-teal-600 hover:bg-teal-700 text-white"
              >
                <Edit className="h-4 w-4" />
                New Request
              </Button>
            )}

            {viewMode === 'form' && isReadOnly && activeRequest?.status === 'Draft' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsReadOnly(false)}
                className="gap-1 text-teal-700"
              >
                <Edit className="h-4 w-4" />
                Edit
              </Button>
            ) : null}

            {viewMode === 'form' && !isReadOnly ? (
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSubmitForApproval()}
                className="gap-1 bg-teal-600 text-white hover:bg-teal-700"
              >
                <Send className="h-4 w-4" />
                Submit for Approval
              </Button>
            ) : null}

            {viewMode === 'form' && activeRequest?.status === 'Pending Approval' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCancelRequest()}
                className="gap-1 text-amber-700 hover:bg-amber-50"
              >
                <XCircle className="h-4 w-4" />
                Cancel Request
              </Button>
            ) : null}

            {viewMode === 'form' && activeRequest?.status === 'Draft' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleDeleteDraft()}
                className="gap-1 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
                Delete Draft
              </Button>
            ) : null}
          </div>
        </div>

        {viewMode === 'history' ? (
          /* Request History Table */
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Submitted Requests</h2>
                <p className="text-xs text-slate-500">Track and view status of all service &amp; facility requests</p>
              </div>
              <Button size="sm" onClick={resetForm} className="bg-teal-600 text-white hover:bg-teal-700">
                + Create Request
              </Button>
            </div>

            {loadingList ? (
              <div className="py-12 text-center text-slate-500 text-sm">Loading requests...</div>
            ) : requestList.length === 0 ? (
              <div className="py-12 text-center">
                <FileText className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No requests submitted yet</p>
                <p className="text-xs text-slate-500">Create a new service or facility request to get started.</p>
                <Button size="sm" onClick={resetForm} className="mt-4 bg-teal-600 text-white hover:bg-teal-700">
                  New Request
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-3">Request No.</th>
                      <th className="py-3 px-3">Type</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3">Priority / Qty</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requestList.map((row) => (
                      <tr
                        key={row.id}
                        className="cursor-pointer hover:bg-slate-50 transition-colors"
                        onClick={() => void openDocument(row.id)}
                      >
                        <td className="py-3 px-3 font-semibold text-teal-700">{row.requestNo}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
                              row.requestType === 'service'
                                ? 'bg-cyan-50 text-cyan-800'
                                : 'bg-blue-50 text-blue-800'
                            }`}
                          >
                            {row.requestType === 'service' ? (
                              <Wrench className="h-3 w-3" />
                            ) : (
                              <Building className="h-3 w-3" />
                            )}
                            {row.requestType === 'service' ? 'Service' : 'Facility'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-700">
                          {row.requestType === 'service' ? row.serviceCategory : row.facilityCategory}
                        </td>
                        <td className="py-3 px-3 text-slate-500">{row.requestDate}</td>
                        <td className="py-3 px-3 text-slate-600">
                          {row.requestType === 'service'
                            ? `Priority: ${row.priorityLevel || 'Medium'}`
                            : `Qty: ${row.quantity || 1}`}
                        </td>
                        <td className="py-3 px-3">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs text-teal-700 hover:text-teal-800"
                            onClick={(e) => {
                              e.stopPropagation()
                              void openDocument(row.id)
                            }}
                          >
                            View
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* Main Form View */
          <>
            {/* Header Context Banner */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5 text-xs">
                <div>
                  <p className="font-medium text-slate-500">Request No.</p>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {activeRequest?.requestNo || 'SRQ-2026-DRAFT'}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-500">Request Date</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {activeRequest?.requestDate || todayStr}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-500">Employee Name</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {activeRequest?.employeeName || employee?.displayName || 'Current Employee'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    ID: {activeRequest?.employeeNo || employee?.employeeNo || 'EMP00123'}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-500">Department</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {activeRequest?.department || employee?.departmentName || 'Operations'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Division: {activeRequest?.division || employee?.responsibleCenter || employee?.branchName || 'FAD'}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-500">Status</p>
                  <div className="mt-1">
                    <span className="inline-flex items-center rounded-full bg-teal-600 px-3 py-0.5 text-xs font-semibold text-white">
                      {activeRequest?.status || 'Draft'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Approval Timeline (When request has been submitted) */}
            {activeRequest?.approvalSteps && activeRequest.approvalSteps.length > 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Approval &amp; Delivery Workflow
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  {activeRequest.approvalSteps.map((step, idx) => (
                    <div
                      key={step.step || idx}
                      className={`relative rounded-lg border p-3 text-xs transition-colors ${
                        step.status === 'Approved'
                          ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                          : step.status === 'Rejected'
                            ? 'border-rose-300 bg-rose-50/70 text-rose-900'
                            : 'border-slate-200 bg-slate-50/70 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        {step.status === 'Approved' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : step.status === 'Rejected' ? (
                          <AlertCircle className="h-4 w-4 text-rose-600" />
                        ) : (
                          <Clock className="h-4 w-4 text-slate-400" />
                        )}
                        <span>Stage {step.step}: {step.title}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">{step.approverRole}</p>
                      {step.approverName ? (
                        <p className="text-[11px] font-semibold text-slate-800">{step.approverName}</p>
                      ) : null}
                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                        <span className="font-medium uppercase tracking-wider">{step.status}</span>
                        {step.decidedAt ? <span>{step.decidedAt.slice(0, 10)}</span> : null}
                      </div>
                      {step.comment ? (
                        <p className="mt-1 rounded bg-white/80 p-1 text-[11px] italic text-slate-600">
                          &ldquo;{step.comment}&rdquo;
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Card 1: Request Type */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                <FileCheck className="h-5 w-5 text-teal-600" />
                <h2 className="text-sm font-bold text-slate-900">Request Type</h2>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Radio Option 1: Service Request */}
                <div
                  onClick={() => !isReadOnly && setRequestType('service')}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all ${
                    requestType === 'service'
                      ? 'border-teal-500 bg-teal-50/30 ring-2 ring-teal-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  } ${isReadOnly ? 'cursor-not-allowed opacity-90' : ''}`}
                >
                  <div className="mt-1">
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        requestType === 'service' ? 'border-teal-600 bg-teal-600' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {requestType === 'service' ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                    </span>
                  </div>
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-cyan-100 text-cyan-800">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-900">Service Request</h3>
                    <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                      Request organizational support and operational services.
                      <br />
                      <span className="text-[11px] text-slate-400">
                        e.g. transportation, training support, maintenance, cleaning, events
                      </span>
                    </p>
                  </div>
                </div>

                {/* Radio Option 2: Facility Request */}
                <div
                  onClick={() => !isReadOnly && setRequestType('facility')}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all ${
                    requestType === 'facility'
                      ? 'border-teal-500 bg-teal-50/30 ring-2 ring-teal-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  } ${isReadOnly ? 'cursor-not-allowed opacity-90' : ''}`}
                >
                  <div className="mt-1">
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        requestType === 'facility' ? 'border-teal-600 bg-teal-600' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {requestType === 'facility' ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                    </span>
                  </div>
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-800">
                    <Building className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-900">Facility Request</h3>
                    <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                      Request physical resources and facilities.
                      <br />
                      <span className="text-[11px] text-slate-400">
                        e.g. meeting rooms, office equipment, furniture, spaces
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Dynamic Form Details */}
            {requestType === 'service' ? (
              /* SERVICE REQUEST DETAILS */
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                  <FileText className="h-5 w-5 text-teal-600" />
                  <h2 className="text-sm font-bold text-slate-900">Request Details</h2>
                </div>

                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <Label className="text-xs font-semibold text-slate-700">
                        Service Category <span className="text-red-500">*</span>
                      </Label>
                      <Select
                        disabled={isReadOnly}
                        value={serviceCategory}
                        onChange={(e) => setServiceCategory(e.target.value)}
                        options={serviceCategoryOptions}
                        placeholder="Select service category"
                        className="mt-1"
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        e.g. Transportation, Training Support, Maintenance, Cleaning
                      </p>
                    </div>

                    <div>
                      <Label className="text-xs font-semibold text-slate-700">
                        Preferred Date <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="date"
                        disabled={isReadOnly}
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold text-slate-700">
                          Service Description <span className="text-red-500">*</span>
                        </Label>
                        <span className="text-[10px] text-slate-400">
                          {serviceDescription.length}/500
                        </span>
                      </div>
                      <Textarea
                        disabled={isReadOnly}
                        rows={4}
                        maxLength={500}
                        placeholder="Describe the service required in detail..."
                        value={serviceDescription}
                        onChange={(e) => setServiceDescription(e.target.value)}
                        className="mt-1"
                      />
                    </div>

                    <div className="space-y-3">
                      <div>
                        <Label className="text-xs font-semibold text-slate-700">Priority Level</Label>
                        <Select
                          disabled={isReadOnly}
                          value={priorityLevel}
                          onChange={(e) =>
                            setPriorityLevel(e.target.value as 'Low' | 'Medium' | 'High' | 'Urgent')
                          }
                          options={PRIORITY_OPTIONS}
                          className="mt-1"
                        />
                        <p className="mt-1 text-[11px] text-slate-400">Low, Medium, High, Urgent</p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-semibold text-slate-700">Additional Information</Label>
                          <span className="text-[10px] text-slate-400">
                            {additionalInformation.length}/500
                          </span>
                        </div>
                        <Textarea
                          disabled={isReadOnly}
                          rows={2}
                          maxLength={500}
                          placeholder="Any additional details (e.g. specifications, special requirements)..."
                          value={additionalInformation}
                          onChange={(e) => setAdditionalInformation(e.target.value)}
                          className="mt-1"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Collapsible Placeholder for Facility Details */}
                  <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-3 text-slate-400 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Building className="h-4 w-4" />
                      <span className="text-xs font-medium">Facility Details</span>
                      <span className="text-[11px] text-slate-400">
                        (Visible only when &apos;Facility Request&apos; is selected)
                      </span>
                    </div>
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  </div>
                </div>
              </div>
            ) : (
              /* FACILITY REQUEST DETAILS */
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Building className="h-5 w-5 text-teal-600" />
                  <h2 className="text-sm font-bold text-slate-900">Facility Details</h2>
                </div>

                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <Label className="text-xs font-semibold text-slate-700">
                        Facility Category <span className="text-red-500">*</span>
                      </Label>
                      <Select
                        disabled={isReadOnly}
                        value={facilityCategory}
                        onChange={(e) => setFacilityCategory(e.target.value)}
                        options={facilityCategoryOptions}
                        placeholder="Select facility category"
                        className="mt-1"
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        e.g. Office Furniture, Meeting Rooms, Office Equipment, IT Facilities
                      </p>
                    </div>

                    <div>
                      <Label className="text-xs font-semibold text-slate-700">
                        Facility / Resource Required <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="text"
                        disabled={isReadOnly}
                        placeholder="Specify the facility, equipment or resource (e.g. 10 office chairs, Meeting room, Projector)"
                        value={facilityResourceRequired}
                        onChange={(e) => setFacilityResourceRequired(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <div>
                      <Label className="text-xs font-semibold text-slate-700">
                        Quantity <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="number"
                        min="1"
                        disabled={isReadOnly}
                        placeholder="Enter quantity"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="mt-1"
                      />
                    </div>

                    <div>
                      <Label className="text-xs font-semibold text-slate-700">
                        Required Date <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="date"
                        disabled={isReadOnly}
                        value={requiredDate}
                        onChange={(e) => setRequiredDate(e.target.value)}
                        className="mt-1"
                      />
                    </div>

                    <div>
                      <Label className="text-xs font-semibold text-slate-700">Duration (Optional)</Label>
                      <Select
                        disabled={isReadOnly}
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                        options={DURATION_OPTIONS}
                        placeholder="Select duration"
                        className="mt-1"
                      />
                    </div>

                    <div>
                      <Label className="text-xs font-semibold text-slate-700">
                        Location / Site <span className="text-red-500">*</span>
                      </Label>
                      <Select
                        disabled={isReadOnly}
                        value={locationSite}
                        onChange={(e) => setLocationSite(e.target.value)}
                        options={LOCATION_OPTIONS}
                        placeholder="Select location"
                        className="mt-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold text-slate-700">
                          Purpose / Justification <span className="text-red-500">*</span>
                        </Label>
                        <span className="text-[10px] text-slate-400">
                          {purposeJustification.length}/500
                        </span>
                      </div>
                      <Textarea
                        disabled={isReadOnly}
                        rows={3}
                        maxLength={500}
                        placeholder="Explain the purpose and business need for the facility..."
                        value={purposeJustification}
                        onChange={(e) => setPurposeJustification(e.target.value)}
                        className="mt-1"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold text-slate-700">Additional Information</Label>
                        <span className="text-[10px] text-slate-400">
                          {additionalInformation.length}/500
                        </span>
                      </div>
                      <Textarea
                        disabled={isReadOnly}
                        rows={3}
                        maxLength={500}
                        placeholder="Any additional details (e.g. specifications, special requirements)..."
                        value={additionalInformation}
                        onChange={(e) => setAdditionalInformation(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Card 3: Supporting Documents */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Paperclip className="h-5 w-5 text-teal-600" />
                  <h2 className="text-sm font-bold text-slate-900">Supporting Documents</h2>
                </div>
                {!isReadOnly ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5 border-teal-200 text-teal-700 hover:bg-teal-50"
                  >
                    <UploadCloud className="h-4 w-4" />
                    Upload Document
                  </Button>
                ) : null}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.jpg,.png"
                onChange={handleFileUpload}
                className="hidden"
              />

              {!isReadOnly && attachments.length === 0 ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer rounded-xl border-2 border-dashed border-teal-200 bg-teal-50/20 py-8 text-center transition-colors hover:border-teal-400 hover:bg-teal-50/40"
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-teal-600">
                    <UploadCloud className="h-6 w-6" />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    Drop files here, or <span className="text-teal-600 underline">browse</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Activity plan, quotations, specifications. PDF, DOC, DOCX, JPG or PNG up to 10 MB each.
                  </p>
                </div>
              ) : null}

              {attachments.length > 0 ? (
                <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {attachments.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between p-3 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-teal-600" />
                        <span className="font-medium text-slate-800">{file.name}</span>
                        <span className="text-[11px] text-slate-400">
                          ({(file.size / 1024).toFixed(1)} KB)
                        </span>
                      </div>
                      {!isReadOnly ? (
                        <button
                          type="button"
                          onClick={() => removeAttachment(file.id)}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Bottom Action Bar */}
            {!isReadOnly ? (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleSaveDraft()}
                    className="gap-2 text-slate-700"
                  >
                    <Save className="h-4 w-4" />
                    Save Draft
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleSubmitForApproval()}
                    className="gap-2 bg-teal-600 text-white hover:bg-teal-700 shadow-sm"
                  >
                    <Send className="h-4 w-4" />
                    Submit for Approval
                  </Button>
                </div>
                <p className="text-xs text-slate-400 hidden sm:block">
                  A draft is saved without starting approval. You can return and complete it at any time.
                </p>
              </div>
            ) : null}
          </>
        )}
      </div>
    </PageWrapper>
  )
}
