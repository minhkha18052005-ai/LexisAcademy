import { apiFetch } from './api.ts'

export type ClassTransferStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
export type ClassTransferAction = 'CREATED' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export type ClassTransferCourse = {
  id: string
  code: string
  name: string
  level: string
  programId: string | null
  tuitionFee?: string
}

export type ClassTransferClass = {
  id: string
  code: string
  name: string
  status?: string
  startDate: string
  endDate: string
  weekday?: number | null
  startTime?: string | null
  endTime?: string | null
  capacity?: number
  course: ClassTransferCourse
}

export type ClassTransferSource = {
  id: string
  student: { id: string; fullName: string }
  trainingClass: ClassTransferClass
  hasPendingPayment: boolean
  hasPendingTransfer: boolean
  hasPaymentHistory: boolean
}

export type ClassTransferTargetResponse = {
  source: {
    id: string
    student: { id: string; fullName: string }
    trainingClass: ClassTransferClass
    hasPaymentHistory: boolean
  } | null
  blockedReason: string | null
  items: Array<ClassTransferClass & {
    requiresAdminApproval: boolean
    requiresEquivalenceReview: boolean
    requiresFinancialReview: boolean
  }>
}

export type ClassTransferHistoryItem = {
  id: string
  action: ClassTransferAction
  note: string | null
  createdAt: string
  actor: { id: string; fullName: string; role: string } | null
}

export type ClassTransferRequestItem = {
  id: string
  status: ClassTransferStatus
  reason: string
  decisionNote: string | null
  equivalenceReviewed: boolean
  tuitionReviewNote: string | null
  decidedAt: string | null
  createdAt: string
  requester: { id: string; fullName: string; role: string }
  decidedBy: { id: string; fullName: string; role: string } | null
  sourceEnrollment: {
    id: string
    studentId: string
    student: { id: string; fullName: string; email: string }
    trainingClass: ClassTransferClass
    payments: Array<{ id: string; status: 'PENDING' | 'SUCCESS' }>
  }
  targetClass: ClassTransferClass
  resultingEnrollment: { id: string; status: string; trainingClassId: string } | null
  history: ClassTransferHistoryItem[]
}

export type ClassTransferPage = {
  items: ClassTransferRequestItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

async function request<T>(path: string, accessToken: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body && { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })
  const result = await response.json().catch(() => null) as T | { message?: string | string[] } | null
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'message' in result ? result.message : undefined
    throw new Error(typeof message === 'string' ? message : Array.isArray(message) ? message.join(', ') : 'Không thể xử lý yêu cầu chuyển lớp.')
  }
  if (result === null) throw new Error('Máy chủ trả về dữ liệu chuyển lớp không hợp lệ.')
  return result as T
}

export function getClassTransferSources(accessToken: string) {
  return request<ClassTransferSource[]>('/api/class-transfers/sources', accessToken)
}

export function getClassTransferTargets(accessToken: string, sourceEnrollmentId: string) {
  const params = new URLSearchParams({ sourceEnrollmentId })
  return request<ClassTransferTargetResponse>(`/api/class-transfers/targets?${params}`, accessToken)
}

export function getMyClassTransfers(accessToken: string) {
  return request<ClassTransferRequestItem[]>('/api/class-transfers/mine', accessToken)
}

export function createClassTransfer(accessToken: string, input: { sourceEnrollmentId: string; targetClassId: string; reason: string }) {
  return request<ClassTransferRequestItem>('/api/class-transfers', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function cancelClassTransfer(accessToken: string, id: string) {
  return request<ClassTransferRequestItem>(`/api/class-transfers/${encodeURIComponent(id)}/cancel`, accessToken, { method: 'PATCH' })
}

export function getPendingClassTransfers(accessToken: string, page = 1, pageSize = 20) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  return request<ClassTransferPage>(`/api/class-transfers/pending?${params}`, accessToken)
}

export function decideClassTransfer(
  accessToken: string,
  id: string,
  input: { decision: 'APPROVED' | 'REJECTED'; decisionNote?: string; equivalenceReviewed?: boolean; tuitionReviewNote?: string },
) {
  return request<ClassTransferRequestItem>(`/api/class-transfers/${encodeURIComponent(id)}/decision`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}
