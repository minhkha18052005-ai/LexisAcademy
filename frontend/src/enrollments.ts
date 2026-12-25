import { apiFetch } from './api.ts'
export type EnrollmentStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'WAITLISTED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'TRANSFERRED'

export type MyEnrollment = {
  id: string
  status: EnrollmentStatus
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
    status: string
    course: {
      code: string
      name: string
    }
  }
}

export async function getMyEnrollments(
  accessToken: string,
): Promise<MyEnrollment[]> {
  const response = await apiFetch('/api/enrollments', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  const result = (await response.json().catch(() => null)) as
    | MyEnrollment[]
    | { message?: string | string[] }
    | null

  if (!response.ok) {
    const apiMessage =
      result && !Array.isArray(result) ? result.message : undefined

    const message =
      typeof apiMessage === 'string'
        ? apiMessage
        : Array.isArray(apiMessage)
          ? apiMessage.join(', ')
          : 'Không thể tải danh sách ghi danh'

    throw new Error(message)
  }

  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách ghi danh không hợp lệ')
  }

  return result
}

export async function cancelEnrollment(
  accessToken: string,
  enrollmentId: string,
): Promise<void> {
  const response = await apiFetch(
    `/api/enrollments/${encodeURIComponent(enrollmentId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  )

  if (response.ok) return

  const result = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null
  const apiMessage = result?.message
  const message =
    typeof apiMessage === 'string'
      ? apiMessage
      : Array.isArray(apiMessage)
        ? apiMessage.join(', ')
        : 'Không thể hủy yêu cầu ghi danh'

  throw new Error(message)
}

export type PendingEnrollment = {
  id: string
  status: 'PENDING'
  enrolledAt: string
  student: {
    id: string
    fullName: string
    email: string
  }
  trainingClass: {
    id: string
    code: string
    name: string
    startDate: string
    endDate: string
    course: {
      code: string
      name: string
    }
  }
}

export type WaitlistedEnrollment = Omit<PendingEnrollment, 'status'> & {
  status: 'WAITLISTED'
}

export type PendingEnrollmentPage = {
  items: PendingEnrollment[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type WaitlistedEnrollmentPage = Omit<PendingEnrollmentPage, 'items'> & {
  items: WaitlistedEnrollment[]
}

export type PendingEnrollmentsQuery = {
  q?: string
  createdFrom?: string
  createdTo?: string
  page: number
  pageSize: number
}

async function readApiError(response: Response, fallback: string) {
  const result = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null

  if (Array.isArray(result?.message)) {
    return result.message.join(', ')
  }

  return typeof result?.message === 'string' ? result.message : fallback
}

export async function getPendingEnrollments(
  accessToken: string,
): Promise<PendingEnrollment[]> {
  const response = await apiFetch('/api/enrollments/pending', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  if (!response.ok) {
    throw new Error(
      await readApiError(response, 'Không thể tải yêu cầu ghi danh'),
    )
  }

  const result = (await response.json().catch(() => null)) as unknown

  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách ghi danh không hợp lệ')
  }

  return result as PendingEnrollment[]
}

export async function getPendingEnrollmentPage(
  accessToken: string,
  query: PendingEnrollmentsQuery,
): Promise<PendingEnrollmentPage> {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  if (query.createdFrom) params.set('createdFrom', query.createdFrom)
  if (query.createdTo) params.set('createdTo', query.createdTo)
  params.set('page', String(query.page))
  params.set('pageSize', String(query.pageSize))
  const response = await apiFetch(`/api/enrollments/pending?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) {
    throw new Error(await readApiError(response, 'Không thể tải yêu cầu ghi danh'))
  }

  const result: unknown = await response.json().catch(() => null)
  if (
    !result ||
    typeof result !== 'object' ||
    !Array.isArray((result as PendingEnrollmentPage).items) ||
    !Number.isInteger((result as PendingEnrollmentPage).total) ||
    !Number.isInteger((result as PendingEnrollmentPage).page) ||
    !Number.isInteger((result as PendingEnrollmentPage).pageSize) ||
    !Number.isInteger((result as PendingEnrollmentPage).totalPages)
  ) {
    throw new Error('Máy chủ trả về danh sách ghi danh không hợp lệ')
  }

  return result as PendingEnrollmentPage
}

export async function getWaitlistedEnrollmentPage(
  accessToken: string,
  query: PendingEnrollmentsQuery,
): Promise<WaitlistedEnrollmentPage> {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  if (query.createdFrom) params.set('createdFrom', query.createdFrom)
  if (query.createdTo) params.set('createdTo', query.createdTo)
  params.set('page', String(query.page))
  params.set('pageSize', String(query.pageSize))
  const response = await apiFetch(`/api/enrollments/waitlist?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) {
    throw new Error(await readApiError(response, 'Không thể tải danh sách chờ ghi danh'))
  }

  const result: unknown = await response.json().catch(() => null)
  if (
    !result || typeof result !== 'object' ||
    !Array.isArray((result as WaitlistedEnrollmentPage).items) ||
    !Number.isInteger((result as WaitlistedEnrollmentPage).total) ||
    !Number.isInteger((result as WaitlistedEnrollmentPage).page) ||
    !Number.isInteger((result as WaitlistedEnrollmentPage).pageSize) ||
    !Number.isInteger((result as WaitlistedEnrollmentPage).totalPages)
  ) {
    throw new Error('Máy chủ trả về danh sách chờ không hợp lệ')
  }

  return result as WaitlistedEnrollmentPage
}

export async function confirmEnrollment(
  accessToken: string,
  enrollmentId: string,
): Promise<void> {
  const response = await apiFetch(
    `/api/enrollments/${encodeURIComponent(enrollmentId)}/confirm`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  )

  if (!response.ok) {
    throw new Error(
      await readApiError(response, 'Không thể xác nhận ghi danh'),
    )
  }
}

export async function promoteNextWaitlistedEnrollment(
  accessToken: string,
  trainingClassId: string,
): Promise<{ id: string; status: 'PENDING' }> {
  const response = await apiFetch(
    `/api/enrollments/waitlist/${encodeURIComponent(trainingClassId)}/promote-next`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  )

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      result && typeof result === 'object' && 'message' in result
        ? result.message
        : undefined
    throw new Error(
      typeof message === 'string'
        ? message
        : Array.isArray(message)
          ? message.join(', ')
          : 'Không thể mời học viên tiếp theo trong danh sách chờ',
    )
  }

  if (
    !result || typeof result !== 'object' ||
    typeof (result as { id?: unknown }).id !== 'string' ||
    (result as { status?: unknown }).status !== 'PENDING'
  ) {
    throw new Error('Máy chủ trả về kết quả mời học viên không hợp lệ')
  }

  return result as { id: string; status: 'PENDING' }
}
