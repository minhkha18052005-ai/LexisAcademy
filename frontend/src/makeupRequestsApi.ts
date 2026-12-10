import { apiFetch } from './api.ts'

export type MakeupStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED'

export type MakeupOption = {
  enrollmentId: string
  student: { id: string; fullName: string }
  source: {
    sessionId: string
    attendanceRecordId: string
    sessionDate: string
    topic: string | null
    excused: boolean
    leaveApproved: boolean
    trainingClass: { code: string; name: string; course: { name: string } }
  }
  target: {
    sessionId: string
    sessionDate: string
    topic: string | null
    trainingClass: {
      code: string
      name: string
      startTime: string | null
      endTime: string | null
      roomName: string | null
      course: { name: string }
    }
  }
}

export type MakeupRequestItem = {
  id: string
  status: MakeupStatus
  reason: string
  decisionNote: string | null
  exceptionReason: string | null
  createdAt: string
  decidedAt: string | null
  requester: { fullName: string; role: string }
  enrollment: { id: string; student: { id: string; fullName: string } }
  sourceSession: {
    id: string
    sessionDate: string
    topic: string | null
    trainingClass: { code: string; name: string; course: { name: string } }
  }
  sourceAttendanceRecord: { status: 'ABSENT' | 'EXCUSED' }
  targetSession: {
    id: string
    sessionDate: string
    topic: string | null
    startsAt: string | null
    endsAt: string | null
    trainingClass: {
      code: string
      name: string
      startTime: string | null
      endTime: string | null
      roomName: string | null
      course: { name: string }
    }
  }
  attendance: { status: 'PRESENT' | 'LATE'; recordedAt: string; sourceAttendanceRecord: { status: 'ABSENT' | 'EXCUSED' } } | null
  history?: Array<{ action: string; note: string | null; createdAt: string }>
}

export type MakeupRequestPage = {
  items: MakeupRequestItem[]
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
  const body = await response.json().catch(() => null) as T | { message?: string | string[] } | null
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'message' in body ? body.message : undefined
    throw new Error(typeof message === 'string' ? message : Array.isArray(message) ? message.join(', ') : 'Không thể xử lý yêu cầu học bù.')
  }
  if (body === null) throw new Error('Máy chủ trả về dữ liệu học bù không hợp lệ.')
  return body as T
}

export function getMakeupOptions(token: string) {
  return request<MakeupOption[]>('/api/makeup-requests/options', token)
}

export function getMyMakeupRequests(token: string) {
  return request<MakeupRequestItem[]>('/api/makeup-requests/mine', token)
}

export function getPendingMakeupRequests(token: string, page = 1, pageSize = 20) {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  return request<MakeupRequestPage>(`/api/makeup-requests/pending?${query}`, token)
}

export function getAssignedMakeupRequests(token: string) {
  return request<MakeupRequestItem[]>('/api/makeup-requests/assigned', token)
}

export function createMakeupRequest(token: string, input: { enrollmentId: string; sourceSessionId: string; targetSessionId: string; reason: string }) {
  return request<{ id: string; status: MakeupStatus }>('/api/makeup-requests', token, {
    method: 'POST', body: JSON.stringify(input),
  })
}

export function cancelMakeupRequest(token: string, id: string) {
  return request<{ id: string; status: MakeupStatus }>(`/api/makeup-requests/${encodeURIComponent(id)}/cancel`, token, { method: 'PATCH' })
}

export function decideMakeupRequest(token: string, id: string, input: { decision: 'APPROVED' | 'REJECTED'; decisionNote?: string; exceptionReason?: string }) {
  return request<{ id: string; status: MakeupStatus }>(`/api/makeup-requests/${encodeURIComponent(id)}/decision`, token, {
    method: 'PATCH', body: JSON.stringify(input),
  })
}

export function recordMakeupAttendance(token: string, id: string, status: 'PRESENT' | 'LATE') {
  return request<{ id: string; status: MakeupStatus; attendance: 'PRESENT' | 'LATE' }>(`/api/makeup-requests/${encodeURIComponent(id)}/attendance`, token, {
    method: 'POST', body: JSON.stringify({ status }),
  })
}
