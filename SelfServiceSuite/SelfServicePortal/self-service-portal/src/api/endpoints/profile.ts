import { authGet, authHttp } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'
import type { EmployeeProfileDetails } from '@/data/employeeProfile'
import type { Attachment } from '@/types/erp.types'

export async function getEmployeeProfileDetails(): Promise<EmployeeProfileDetails> {
  requireAuthApiUrl()
  return authGet<EmployeeProfileDetails>('/api/profile/details')
}

export async function listEmployeeAttachments(): Promise<Attachment[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows: Attachment[] }>('/api/profile/attachments')
  return rows
}

export interface EmployeeTraining {
  applicationNo: string
  trainingPlanNo?: string
  courseCode?: string
  course: string
  fromDate: string
  toDate: string
  completionDate?: string
  trainer: string
  provider?: string
  location: string
  status: string
  result: string
  certificateNo?: string
  purpose: string
  year: string
  source?: 'history' | 'application'
}

export interface TeamTrainingRecord extends EmployeeTraining {
  employeeNo: string
  employeeName: string
  department?: string
  jobTitle?: string
}

/** "Training Taken" — completed Employee Training History + training applications for the signed-in employee. */
export async function listEmployeeTrainings(): Promise<EmployeeTraining[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows: EmployeeTraining[] }>('/api/profile/trainings')
  return rows
}

/** Supervisor / HOD / HR / CEO view of team members' Training Taken records. */
export async function listTeamTrainings(): Promise<TeamTrainingRecord[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows: TeamTrainingRecord[] }>('/api/profile/team-trainings')
  return rows
}

export interface WorkExperienceLetter {
  requestNo: string
  employeeNo: string
  employeeName: string
  employmentDate: string
  exitDate: string
  lastGrossPay: number
  dateCreated: string
  createdBy: string
  emailSent: boolean
  emailSentAt: string
}

/** Issued Work Experience Letters stored in BC (WorkExperience Header) for the signed-in employee. */
export async function listEmployeeExperienceLetters(): Promise<WorkExperienceLetter[]> {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows: WorkExperienceLetter[] }>('/api/profile/experience-letters')
  return Array.isArray(rows) ? rows : []
}

function parseContentDispositionFileName(header: unknown, fallback: string): string {
  const raw = String(header ?? '')
  const match = /filename="?([^";]+)"?/i.exec(raw)
  return match?.[1]?.trim() || fallback
}

async function extractBlobErrorMessage(error: unknown, fallback: string): Promise<string> {
  const axiosLike = error as { response?: { data?: unknown }; message?: string } | null
  const data = axiosLike?.response?.data
  if (data instanceof Blob) {
    try {
      const text = await data.text()
      const parsed = JSON.parse(text) as { error?: string; message?: string }
      if (parsed.error || parsed.message) return parsed.error || parsed.message || fallback
    } catch {
      /* ignore non-JSON blob */
    }
  }
  return axiosLike?.message || fallback
}

export async function downloadEmployeeExperienceLetterPdf(requestNo: string): Promise<void> {
  requireAuthApiUrl()
  const cleanRequestNo = requestNo.trim()
  if (!cleanRequestNo) {
    throw new Error('This experience letter is missing a reference number. Please contact HR.')
  }
  try {
    const response = await authHttp.get<Blob>(
      `/api/profile/experience-letters/${encodeURIComponent(cleanRequestNo)}/pdf`,
      { responseType: 'blob' },
    )
    const fallbackName = `WorkExperience_${cleanRequestNo.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'letter'}.pdf`
    const fileName = parseContentDispositionFileName(
      response.headers['content-disposition'],
      fallbackName,
    )
    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  } catch (error) {
    throw new Error(
      await extractBlobErrorMessage(error, 'Could not download the work experience letter PDF.'),
    )
  }
}

export async function downloadEmployeeAttachment(attachment: Attachment): Promise<void> {
  requireAuthApiUrl()
  const response = await authHttp.get<Blob>(
    `/api/profile/attachments/${encodeURIComponent(attachment.id)}/download`,
    {
      params: { fileName: attachment.fileName, fileType: attachment.fileType },
      responseType: 'blob',
    },
  )
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = attachment.fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** Deploy tracking: which backend portalApi build is running (unauthenticated). */
export async function getPortalBuild(): Promise<{ portalApiBuild: string; time: string }> {
  requireAuthApiUrl()
  return authGet<{ portalApiBuild: string; time: string }>('/api/portal-build')
}
