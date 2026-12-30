import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { AuthUser } from './auth.js'

export const SERVICE_CATEGORIES = [
  'Transportation and Travel',
  'Training and Workshop Support',
  'Accommodation and Catering',
  'Maintenance and Repair',
  'Cleaning Services',
  'Event Organization',
  'Operational Logistics',
  'Printing and Photocopying',
  'Administrative Support',
  'Other Services',
] as const

export const FACILITY_CATEGORIES = [
  'Office Furniture',
  'Meeting Rooms and Conference Halls',
  'Training Halls and Classrooms',
  'Office Equipment',
  'Electricity and Water',
  'Building and Room Maintenance',
  'Office Space Allocation',
  'Audio-Visual Equipment',
  'Computers and IT Facilities',
  'Other Facilities',
] as const

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number]
export type FacilityCategory = (typeof FACILITY_CATEGORIES)[number]
export type ServiceFacilityType = 'service' | 'facility'

export type ServiceFacilityStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'In Progress'
  | 'Fulfilled'
  | 'Rejected'
  | 'Cancelled'

export interface ServiceFacilityApprovalStep {
  step: number
  title: string
  approverRole: string
  approverName?: string
  status: 'Pending' | 'Approved' | 'Rejected' | 'Skipped'
  decidedAt?: string
  comment?: string
}

export interface ServiceFacilityDocument {
  id: string
  requestNo: string
  requestType: ServiceFacilityType
  requestDate: string
  status: ServiceFacilityStatus
  employeeNo: string
  employeeName: string
  department: string
  division: string
  
  // Service Request specific fields
  serviceCategory?: string
  preferredDate?: string
  priorityLevel?: 'Low' | 'Medium' | 'High' | 'Urgent'
  serviceDescription?: string
  
  // Facility Request specific fields
  facilityCategory?: string
  facilityResourceRequired?: string
  quantity?: number
  requiredDate?: string
  duration?: string
  locationSite?: string
  purposeJustification?: string
  
  // Shared
  additionalInformation?: string
  attachments?: Array<{
    id: string
    name: string
    size: number
    type: string
    uploadedAt: string
  }>
  approvalSteps: ServiceFacilityApprovalStep[]
  createdAt: string
  updatedAt: string
  submittedAt?: string
}

const STORE_DIR = path.resolve(process.cwd(), 'data')
const STORE_FILE = path.join(STORE_DIR, 'service_facility_requests.json')

function ensureStoreDir(): void {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true })
    }
  } catch {
    // Ignore error if directory exists
  }
}

function readStore(): ServiceFacilityDocument[] {
  ensureStoreDir()
  try {
    if (fs.existsSync(STORE_FILE)) {
      const data = fs.readFileSync(STORE_FILE, 'utf-8')
      const parsed = JSON.parse(data)
      return Array.isArray(parsed) ? parsed : []
    }
  } catch (error) {
    console.error('Error reading service_facility_requests.json:', error)
  }
  return []
}

function writeStore(docs: ServiceFacilityDocument[]): void {
  ensureStoreDir()
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(docs, null, 2), 'utf-8')
  } catch (error) {
    console.error('Error writing service_facility_requests.json:', error)
  }
}

function generateRequestNo(type: ServiceFacilityType, count: number): string {
  const year = new Date().getFullYear()
  const prefix = type === 'service' ? 'SRQ' : 'FRQ'
  const seq = String(count + 1).padStart(5, '0')
  return `${prefix}-${year}-${seq}`
}

function createDefaultApprovalSteps(
  type: ServiceFacilityType,
  category: string,
  user: AuthUser,
): ServiceFacilityApprovalStep[] {
  const departmentName = user.departmentName || user.department || 'Operations'
  
  // Responsible department determination based on category
  let responsibleDept = 'Operations & Administration'
  if (type === 'service') {
    if (/transport|travel/i.test(category)) responsibleDept = 'Logistics & Transport Unit'
    else if (/training|workshop/i.test(category)) responsibleDept = 'HR & Training Division'
    else if (/maintenance|cleaning/i.test(category)) responsibleDept = 'Facility Maintenance Unit'
    else if (/printing|document/i.test(category)) responsibleDept = 'General Services'
  } else {
    if (/computer|it|audio|projector/i.test(category)) responsibleDept = 'ICT Department'
    else if (/room|hall|space|furniture/i.test(category)) responsibleDept = 'Facility & Asset Management'
    else if (/electric|water|building/i.test(category)) responsibleDept = 'Estate & Maintenance Unit'
  }

  return [
    {
      step: 1,
      title: 'Request Submission',
      approverRole: 'Requester',
      approverName: user.displayName || user.employeeNo,
      status: 'Approved',
      decidedAt: new Date().toISOString(),
      comment: 'Submitted via ESSP',
    },
    {
      step: 2,
      title: 'Line Manager Review',
      approverRole: `${departmentName} Supervisor`,
      status: 'Pending',
    },
    {
      step: 3,
      title: 'Department Action & Assignment',
      approverRole: responsibleDept,
      status: 'Pending',
    },
    {
      step: 4,
      title: 'Service Fulfillment & Closure',
      approverRole: 'Responsible Officer',
      status: 'Pending',
    },
  ]
}

export const serviceFacilityPayloadSchema = z.object({
  id: z.string().optional(),
  requestType: z.enum(['service', 'facility']),
  serviceCategory: z.string().optional(),
  preferredDate: z.string().optional(),
  priorityLevel: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional(),
  serviceDescription: z.string().optional(),
  facilityCategory: z.string().optional(),
  facilityResourceRequired: z.string().optional(),
  quantity: z.coerce.number().optional(),
  requiredDate: z.string().optional(),
  duration: z.string().optional(),
  locationSite: z.string().optional(),
  purposeJustification: z.string().optional(),
  additionalInformation: z.string().optional(),
  attachments: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        size: z.number(),
        type: z.string(),
        uploadedAt: z.string(),
      }),
    )
    .optional(),
  submitImmediately: z.boolean().optional(),
})

export type ServiceFacilityPayload = z.infer<typeof serviceFacilityPayloadSchema>

export async function listServiceFacilityRequests(
  user: AuthUser,
  options?: { all?: boolean; type?: string },
): Promise<ServiceFacilityDocument[]> {
  const docs = readStore()
  return docs
    .filter((doc) => {
      if (!options?.all && doc.employeeNo !== user.employeeNo) return false
      if (options?.type && doc.requestType !== options.type) return false
      return true
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

export async function getServiceFacilityRequest(
  id: string,
  user: AuthUser,
): Promise<ServiceFacilityDocument | null> {
  const docs = readStore()
  const doc = docs.find((d) => d.id === id || d.requestNo === id)
  if (!doc) return null
  return doc
}

export async function saveServiceFacilityRequest(
  payload: ServiceFacilityPayload,
  user: AuthUser,
): Promise<ServiceFacilityDocument> {
  const docs = readStore()
  const now = new Date().toISOString()
  const todayFormatted = now.slice(0, 10)
  
  const isSubmit = Boolean(payload.submitImmediately)
  const category = (payload.requestType === 'service' ? payload.serviceCategory : payload.facilityCategory) || 'General'

  if (payload.id) {
    const existingIndex = docs.findIndex((d) => d.id === payload.id)
    if (existingIndex >= 0) {
      const existing = docs[existingIndex]!
      if (existing.employeeNo !== user.employeeNo && !user.roles?.includes('hod')) {
        throw new Error('Not authorized to edit this request')
      }
      
      const updated: ServiceFacilityDocument = {
        ...existing,
        requestType: payload.requestType,
        serviceCategory: payload.serviceCategory ?? existing.serviceCategory,
        preferredDate: payload.preferredDate ?? existing.preferredDate,
        priorityLevel: payload.priorityLevel ?? existing.priorityLevel,
        serviceDescription: payload.serviceDescription ?? existing.serviceDescription,
        facilityCategory: payload.facilityCategory ?? existing.facilityCategory,
        facilityResourceRequired: payload.facilityResourceRequired ?? existing.facilityResourceRequired,
        quantity: payload.quantity ?? existing.quantity,
        requiredDate: payload.requiredDate ?? existing.requiredDate,
        duration: payload.duration ?? existing.duration,
        locationSite: payload.locationSite ?? existing.locationSite,
        purposeJustification: payload.purposeJustification ?? existing.purposeJustification,
        additionalInformation: payload.additionalInformation ?? existing.additionalInformation,
        attachments: payload.attachments ?? existing.attachments,
        status: isSubmit ? 'Pending Approval' : existing.status,
        submittedAt: isSubmit ? now : existing.submittedAt,
        updatedAt: now,
      }

      if (isSubmit && existing.status === 'Draft') {
        updated.approvalSteps = createDefaultApprovalSteps(payload.requestType, category, user)
      }

      docs[existingIndex] = updated
      writeStore(docs)
      return updated
    }
  }

  // Create new document
  const requestNo = generateRequestNo(payload.requestType, docs.length)
  const id = `sfr-${Date.now()}-${Math.floor(Math.random() * 1000)}`
  
  const newDoc: ServiceFacilityDocument = {
    id,
    requestNo,
    requestType: payload.requestType,
    requestDate: todayFormatted,
    status: isSubmit ? 'Pending Approval' : 'Draft',
    employeeNo: user.employeeNo,
    employeeName: user.displayName || user.employeeNo,
    department: user.departmentName || user.department || 'Operations',
    division: user.responsibleCenter || user.branchName || 'FAD',
    serviceCategory: payload.serviceCategory,
    preferredDate: payload.preferredDate,
    priorityLevel: payload.priorityLevel || 'Medium',
    serviceDescription: payload.serviceDescription,
    facilityCategory: payload.facilityCategory,
    facilityResourceRequired: payload.facilityResourceRequired,
    quantity: payload.quantity,
    requiredDate: payload.requiredDate,
    duration: payload.duration,
    locationSite: payload.locationSite,
    purposeJustification: payload.purposeJustification,
    additionalInformation: payload.additionalInformation,
    attachments: payload.attachments || [],
    approvalSteps: isSubmit
      ? createDefaultApprovalSteps(payload.requestType, category, user)
      : [],
    createdAt: now,
    updatedAt: now,
    submittedAt: isSubmit ? now : undefined,
  }

  docs.unshift(newDoc)
  writeStore(docs)
  return newDoc
}

export async function submitServiceFacilityRequest(
  id: string,
  user: AuthUser,
): Promise<ServiceFacilityDocument> {
  const docs = readStore()
  const doc = docs.find((d) => d.id === id || d.requestNo === id)
  if (!doc) {
    throw new Error(`Request ${id} not found`)
  }
  if (doc.employeeNo !== user.employeeNo) {
    throw new Error('Not authorized to submit this request')
  }
  if (doc.status !== 'Draft') {
    throw new Error(`Request is already ${doc.status}`)
  }

  const category = (doc.requestType === 'service' ? doc.serviceCategory : doc.facilityCategory) || 'General'
  doc.status = 'Pending Approval'
  doc.submittedAt = new Date().toISOString()
  doc.updatedAt = new Date().toISOString()
  doc.approvalSteps = createDefaultApprovalSteps(doc.requestType, category, user)

  writeStore(docs)
  return doc
}

export async function deleteServiceFacilityRequest(
  id: string,
  user: AuthUser,
): Promise<{ ok: boolean; message: string }> {
  const docs = readStore()
  const index = docs.findIndex((d) => d.id === id || d.requestNo === id)
  if (index < 0) {
    throw new Error(`Request ${id} not found`)
  }
  const doc = docs[index]!
  if (doc.employeeNo !== user.employeeNo) {
    throw new Error('Not authorized to delete this request')
  }
  if (doc.status !== 'Draft') {
    throw new Error(`Cannot delete request in ${doc.status} status`)
  }

  docs.splice(index, 1)
  writeStore(docs)
  return { ok: true, message: `Draft ${doc.requestNo} deleted successfully` }
}

export async function cancelServiceFacilityRequest(
  id: string,
  user: AuthUser,
): Promise<ServiceFacilityDocument> {
  const docs = readStore()
  const doc = docs.find((d) => d.id === id || d.requestNo === id)
  if (!doc) {
    throw new Error(`Request ${id} not found`)
  }
  if (doc.employeeNo !== user.employeeNo) {
    throw new Error('Not authorized to cancel this request')
  }
  if (doc.status !== 'Pending Approval') {
    throw new Error(`Cannot cancel request in ${doc.status} status`)
  }

  doc.status = 'Cancelled'
  doc.updatedAt = new Date().toISOString()
  if (doc.approvalSteps.length > 1) {
    const pendingStep = doc.approvalSteps.find((s) => s.status === 'Pending')
    if (pendingStep) pendingStep.status = 'Skipped'
  }

  writeStore(docs)
  return doc
}

export async function approveServiceFacilityRequest(
  id: string,
  user: AuthUser,
  comment?: string,
): Promise<ServiceFacilityDocument> {
  const docs = readStore()
  const doc = docs.find((d) => d.id === id || d.requestNo === id)
  if (!doc) {
    throw new Error(`Request ${id} not found`)
  }
  if (doc.status !== 'Pending Approval') {
    throw new Error(`Cannot approve request in ${doc.status} status`)
  }

  const now = new Date().toISOString()
  // Move step forward
  const pendingStep = doc.approvalSteps.find((s) => s.status === 'Pending')
  if (pendingStep) {
    pendingStep.status = 'Approved'
    pendingStep.decidedAt = now
    pendingStep.approverName = user.displayName || user.employeeNo
    if (comment) pendingStep.comment = comment
  }

  const nextPending = doc.approvalSteps.find((s) => s.status === 'Pending')
  if (!nextPending) {
    doc.status = 'Approved'
  }

  doc.updatedAt = now
  writeStore(docs)
  return doc
}

export async function rejectServiceFacilityRequest(
  id: string,
  user: AuthUser,
  comment?: string,
): Promise<ServiceFacilityDocument> {
  const docs = readStore()
  const doc = docs.find((d) => d.id === id || d.requestNo === id)
  if (!doc) {
    throw new Error(`Request ${id} not found`)
  }
  if (doc.status !== 'Pending Approval') {
    throw new Error(`Cannot reject request in ${doc.status} status`)
  }

  const now = new Date().toISOString()
  const pendingStep = doc.approvalSteps.find((s) => s.status === 'Pending')
  if (pendingStep) {
    pendingStep.status = 'Rejected'
    pendingStep.decidedAt = now
    pendingStep.approverName = user.displayName || user.employeeNo
    if (comment) pendingStep.comment = comment
  }

  doc.status = 'Rejected'
  doc.updatedAt = now
  writeStore(docs)
  return doc
}
