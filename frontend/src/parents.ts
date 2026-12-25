import { apiFetch } from './api.ts'
export type StudentOption = {
  id: string
  fullName: string
  email: string
}

export type ParentOption = StudentOption & {
  parentLinks: { studentId: string }[]
}

export type ParentChild = StudentOption & {
  enrollments: {
    id: string
    status: 'PENDING' | 'WAITLISTED' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'TRANSFERRED'
    enrolledAt: string
    tuitionAtEnrollment?: string | number | null
    tuitionAdjustments?: {
      id: string
      kind: string
      amount: string | number
      reason?: string
    }[]
    trainingClass: {
      id: string
      code: string
      name: string
      startDate: string
      endDate: string
      weekday: number | null
      startTime: string | null
      endTime: string | null
      roomName: string | null
      teacher?: { fullName: string } | null
      status: 'PLANNED' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
      course: { code: string; name: string }
    }
    payments: {
      id: string
      amount: string | number
      currency: string
      provider: string
      status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'REFUNDED'
      paidAt: string | null
      createdAt: string
    }[]
    attendanceRecords: {
      id: string
      status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | null
      session: { sessionDate: string; topic: string | null }
    }[]
  }[]
}

async function getErrorMessage(response: Response, fallback: string) {
  const result = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null

  if (Array.isArray(result?.message)) return result.message.join(', ')
  return typeof result?.message === 'string' ? result.message : fallback
}

export async function getActiveStudents(accessToken: string): Promise<StudentOption[]> {
  const response = await apiFetch('/api/users/students', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, 'Không thể tải danh sách học viên'))
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách học viên không hợp lệ')
  }
  return result as StudentOption[]
}

export async function getActiveParents(accessToken: string): Promise<ParentOption[]> {
  const response = await apiFetch('/api/users/parents', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, 'Không thể tải danh sách phụ huynh'))
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách phụ huynh không hợp lệ')
  }
  return result as ParentOption[]
}

export async function linkStudentsToParent(
  accessToken: string,
  parentId: string,
  studentIds: string[],
): Promise<{ linkedCount: number }> {
  const response = await apiFetch(`/api/users/parents/${encodeURIComponent(parentId)}/students`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ studentIds }),
  })
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, 'Không thể liên kết học viên'))
  }
  return (await response.json()) as { linkedCount: number }
}

export async function createParentAccount(
  accessToken: string,
  input: {
    fullName: string
    email: string
    password: string
    phone?: string
    studentIds: string[]
  },
): Promise<StudentOption> {
  const response = await apiFetch('/api/users/parents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, 'Không thể tạo tài khoản phụ huynh'))
  }
  return (await response.json()) as StudentOption
}

export async function getMyChildren(accessToken: string): Promise<ParentChild[]> {
  const response = await apiFetch('/api/parents/me/children', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await getErrorMessage(response, 'Không thể tải thông tin học viên'))
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách học viên không hợp lệ')
  }

  // The endpoint returns ParentStudent rows, where each child is nested in
  // `student`. Normalize those rows to the shape consumed by the parent views.
  const children = result.map((item: unknown) => {
    if (typeof item !== 'object' || item === null) return item
    return 'student' in item ? item.student : item
  })
  const isParentChild = (item: unknown): item is ParentChild => {
    if (typeof item !== 'object' || item === null) return false
    return 'id' in item
      && typeof item.id === 'string'
      && 'fullName' in item
      && typeof item.fullName === 'string'
      && 'email' in item
      && typeof item.email === 'string'
      && 'enrollments' in item
      && Array.isArray(item.enrollments)
  }

  if (!children.every(isParentChild)) {
    throw new Error('Dữ liệu học viên liên kết không đúng định dạng')
  }

  return children as ParentChild[]
}
