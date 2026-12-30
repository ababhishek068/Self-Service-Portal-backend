import { authDelete, authGet, authPost } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'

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

export interface ServiceFacilityPayload {
  id?: string
  requestType: ServiceFacilityType
  serviceCategory?: string
  preferredDate?: string
  priorityLevel?: 'Low' | 'Medium' | 'High' | 'Urgent'
  serviceDescription?: string
  facilityCategory?: string
  facilityResourceRequired?: string
  quantity?: number
  requiredDate?: string
  duration?: string
  locationSite?: string
  purposeJustification?: string
  additionalInformation?: string
  attachments?: Array<{
    id: string
    name: string
    size: number
    type: string
    uploadedAt: string
  }>
  submitImmediately?: boolean
}

export async function fetchServiceFacilityRequests(options?: { all?: boolean; type?: string }) {
  requireAuthApiUrl()
  const params = new URLSearchParams()
  if (options?.all) params.set('all', 'true')
  if (options?.type) params.set('type', options.type)
  const queryStr = params.toString() ? `?${params.toString()}` : ''
  const res = await authGet<{ rows: ServiceFacilityDocument[] }>(
    `/api/service-facility-requests${queryStr}`,
  )
  return res.rows
}

export async function fetchServiceFacilityDetail(id: string) {
  requireAuthApiUrl()
  return authGet<ServiceFacilityDocument>(
    `/api/service-facility-requests/${encodeURIComponent(id)}`,
  )
}

export async function saveServiceFacilityDraft(payload: ServiceFacilityPayload) {
  requireAuthApiUrl()
  return authPost<ServiceFacilityDocument>('/api/service-facility-requests', payload)
}

export async function submitServiceFacilityRequest(id: string) {
  requireAuthApiUrl()
  return authPost<ServiceFacilityDocument>(
    `/api/service-facility-requests/${encodeURIComponent(id)}/submit`,
    {},
  )
}

export async function cancelServiceFacilityRequest(id: string) {
  requireAuthApiUrl()
  return authPost<ServiceFacilityDocument>(
    `/api/service-facility-requests/${encodeURIComponent(id)}/cancel`,
    {},
  )
}

export async function deleteServiceFacilityRequest(id: string) {
  requireAuthApiUrl()
  return authDelete<{ ok: boolean; message: string }>(
    `/api/service-facility-requests/${encodeURIComponent(id)}`,
  )
}

export async function approveServiceFacilityRequest(id: string, comment?: string) {
  requireAuthApiUrl()
  return authPost<ServiceFacilityDocument>(
    `/api/service-facility-requests/${encodeURIComponent(id)}/approve`,
    { comment },
  )
}

export async function rejectServiceFacilityRequest(id: string, comment?: string) {
  requireAuthApiUrl()
  return authPost<ServiceFacilityDocument>(
    `/api/service-facility-requests/${encodeURIComponent(id)}/reject`,
    { comment },
  )
}
