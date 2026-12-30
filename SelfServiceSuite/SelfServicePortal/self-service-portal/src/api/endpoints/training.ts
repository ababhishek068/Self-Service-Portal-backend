import { authGet } from '@/api/client/authClient'
import { requireAuthApiUrl } from '@/api/requireBackend'
import { cancelModuleRequest, createModuleRequest, deleteModuleRequest, listModuleRequests } from './requestEndpoint'
import type { TrainingNeedsForm } from '@/schemas/requestSchemas'

const config = { module: 'training' as const, entity: 'selfServiceTrainingRequests' }

export interface TrainingNeedRecord {
  code: string
  description: string
  courseCode: string
  employeeNo: string
  employeeName: string
  department: string
  directorate: string
  needSource: string
  proposedStartDate: string
  proposedEndDate: string
  duration: number
  durationUnits: string
  participants: number
  costOfTraining: number
  quarterOffered: string
  status: string
  trainingStatus: string
  applicationDate: string
  closed: boolean
}

export const listTrainingRequests = () => listModuleRequests(config)

export const listTrainingNeeds = async (): Promise<TrainingNeedRecord[]> => {
  requireAuthApiUrl()
  const { rows } = await authGet<{ rows?: TrainingNeedRecord[] }>('/api/training/needs')
  return rows ?? []
}

export const createTrainingRequest = (payload: TrainingNeedsForm) =>
  createModuleRequest(config, {
    ...payload,
    title: payload.trainingNeed,
    trainingCourseCode: payload.trainingNeed,
    otherTrainingName: payload.additionalTrainingNeeds,
    comments: payload.purpose,
    amount: payload.estimatedBudget ?? 0,
  })

export const cancelTrainingRequest = (id: string) => cancelModuleRequest(config, id)
export const deleteTrainingRequest = (id: string) => deleteModuleRequest(config, id)
