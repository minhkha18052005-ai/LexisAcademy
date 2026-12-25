import { apiFetch } from './api.ts'

export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export type LeaveSessionOption = {
  sessionId: string
  enrollmentId: string
  sessionDate: string
  topic: string | null
  student: { id: string; fullName: string }
  trainingClass: {
    code: string
    name: string
    startTime: string | null
    endTime: string | null
    roomName: string | null
    course: { name: string }
  }
}

export type LeaveRequestItem = {
  id: string
  reason: string
  status: LeaveRequestStatus
  decisionNote?: string | null
  decidedAt?: string | null
  createdAt: string
  requester: { fullName: string; role: string }
  enrollment: { student: { id: string; fullName: string } }
  session: {
    id?: string
    sessionDate: string
    topic: string | null
    trainingClass: { code: string; name: string; course: { name: string } }
  }
}

export type LeaveRequestPage = {
  items: LeaveRequestItem[]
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
    const apiMessage = result && typeof result === 'object' && 'message' in result
      ? result.message
      : undefined
    const message = typeof apiMessage === 'string'
      ? apiMessage
      : Array.isArray(apiMessage)
        ? apiMessage.join(', ')
        : 'Không thể hoàn tất thao tác với đơn nghỉ học.'
    throw new Error(message)
  }
  if (result === null) throw new Error('Máy chủ trả về dữ liệu đơn nghỉ không hợp lệ.')
  return result as T
}

export function getAvailableLeaveSessions(accessToken: string) {
  return request<LeaveSessionOption[]>('/api/leave-requests/sessions', accessToken).then((result) => {
    if (!Array.isArray(result) || result.some((item) =>
      !item || typeof item.sessionId !== 'string' || typeof item.enrollmentId !== 'string'
      || typeof item.sessionDate !== 'string' || typeof item.student?.fullName !== 'string'
      || typeof item.trainingClass?.code !== 'string' || typeof item.trainingClass?.name !== 'string'
      || typeof item.trainingClass?.course?.name !== 'string'
    )) throw new Error('Danh sách buổi học có thể xin nghỉ không hợp lệ.')
    return result
  })
}

export function getMyLeaveRequests(accessToken: string) {
  return request<LeaveRequestItem[]>('/api/leave-requests/mine', accessToken).then((result) => {
    if (!Array.isArray(result) || result.some((item) =>
      !item || typeof item.id !== 'string' || typeof item.reason !== 'string'
      || !['PENDING', 'APPROVED', 'REJECTED'].includes(item.status)
      || typeof item.session?.sessionDate !== 'string'
      || typeof item.enrollment?.student?.fullName !== 'string'
    )) throw new Error('Lịch sử đơn nghỉ học không hợp lệ.')
    return result
  })
}

export function createLeaveRequest(
  accessToken: string,
  input: { sessionId: string; enrollmentId: string; reason: string },
) {
  return request<{ id: string; status: LeaveRequestStatus; reason: string; createdAt: string }>(
    '/api/leave-requests',
    accessToken,
    { method: 'POST', body: JSON.stringify(input) },
  )
}

export function deleteLeaveRequest(accessToken: string, id: string) {
  return request<{ id: string; deleted: boolean }>(
    `/api/leave-requests/${encodeURIComponent(id)}`,
    accessToken,
    { method: 'DELETE' },
  )
}

export function getPendingLeaveRequests(accessToken: string, page = 1, pageSize = 20) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  return request<LeaveRequestPage>(`/api/leave-requests/pending?${params}`, accessToken).then((result) => {
    if (!result || !Array.isArray(result.items) || !Number.isInteger(result.total)
      || !Number.isInteger(result.page) || !Number.isInteger(result.pageSize)
      || !Number.isInteger(result.totalPages) || result.items.some((item) =>
        !item || typeof item.id !== 'string' || typeof item.reason !== 'string'
        || typeof item.session?.sessionDate !== 'string'
        || typeof item.enrollment?.student?.fullName !== 'string'
      )) throw new Error('Danh sách đơn nghỉ đang chờ không hợp lệ.')
    return result
  })
}

export function decideLeaveRequest(
  accessToken: string,
  id: string,
  decision: 'APPROVED' | 'REJECTED',
  decisionNote?: string,
) {
  return request<{ id: string; status: LeaveRequestStatus; decisionNote: string | null; decidedAt: string }>(
    `/api/leave-requests/${encodeURIComponent(id)}/decision`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ decision, ...(decisionNote?.trim() && { decisionNote: decisionNote.trim() }) }),
    },
  )
}
