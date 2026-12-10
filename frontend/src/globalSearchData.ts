import { apiFetch } from './api.ts'
import type { PortalPage } from './portalFeatures.ts'

export type GlobalSearchRole = 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'
export type GlobalSearchResultType = 'class' | 'course' | 'student' | 'teacher' | 'parent'

export type GlobalSearchItem = {
  type: GlobalSearchResultType
  id: string
  title: string
  subtitle: string
}

export type GlobalSearchPage = {
  items: GlobalSearchItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function isSearchItem(value: unknown): value is GlobalSearchItem {
  return isRecord(value) &&
    ['class', 'course', 'student', 'teacher', 'parent'].includes(String(value.type)) &&
    typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.title === 'string' && typeof value.subtitle === 'string'
}

export function isGlobalSearchPage(value: unknown): value is GlobalSearchPage {
  return isRecord(value) && Array.isArray(value.items) && value.items.every(isSearchItem) &&
    isNonNegativeInteger(value.total) && isPositiveInteger(value.page) &&
    isPositiveInteger(value.pageSize) && value.pageSize <= 25 &&
    isNonNegativeInteger(value.totalPages) && value.totalPages === Math.ceil(value.total / value.pageSize) &&
    value.items.length <= value.pageSize && value.items.length <= value.total
}

async function readError(response: Response) {
  const payload = await response.json().catch(() => null) as { message?: unknown } | null
  if (Array.isArray(payload?.message)) return payload.message.filter((item) => typeof item === 'string').join(', ')
  return typeof payload?.message === 'string' ? payload.message : 'Không thể tìm kiếm dữ liệu'
}

export async function searchGlobally(
  accessToken: string,
  query: string,
  page = 1,
  pageSize = 8,
  signal?: AbortSignal,
): Promise<GlobalSearchPage> {
  const params = new URLSearchParams({ q: query.trim(), page: String(page), pageSize: String(pageSize) })
  const response = await apiFetch(`/api/search?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  })
  if (!response.ok) throw new Error(await readError(response))

  const payload: unknown = await response.json().catch(() => null)
  if (!isGlobalSearchPage(payload) || payload.page !== page || payload.pageSize !== pageSize) {
    throw new Error('Máy chủ trả về kết quả tìm kiếm không hợp lệ')
  }
  return payload
}

export function getSearchTargetPage(
  item: GlobalSearchItem,
  role: GlobalSearchRole,
): PortalPage | null {
  switch (item.type) {
    case 'class':
      if (role === 'ADMIN' || role === 'TRAINING_STAFF') return 'staff-classes'
      if (role === 'TEACHER') return 'teacher-classes'
      if (role === 'STUDENT') return 'student-classes'
      return 'parent-enrollments'
    case 'course':
      if (role === 'ADMIN' || role === 'TRAINING_STAFF') return 'staff-courses'
      if (role === 'TEACHER') return 'teacher-classes'
      if (role === 'STUDENT') return 'student-classes'
      return 'parent-enrollments'
    case 'student':
      if (role === 'ADMIN') return 'admin-accounts'
      if (role === 'TRAINING_STAFF') return 'staff-parents'
      if (role === 'TEACHER') return 'teacher-classes'
      if (role === 'PARENT') return 'parent-overview'
      return null
    case 'teacher':
      if (role === 'ADMIN') return 'admin-accounts'
      if (role === 'TRAINING_STAFF') return 'staff-teachers'
      return null
    case 'parent':
      if (role === 'ADMIN') return 'admin-accounts'
      if (role === 'TRAINING_STAFF') return 'staff-parents'
      return null
  }
}

export function searchResultTypeLabel(type: GlobalSearchResultType) {
  const labels: Record<GlobalSearchResultType, string> = {
    class: 'Lớp học',
    course: 'Khóa học',
    student: 'Học viên',
    teacher: 'Giáo viên',
    parent: 'Phụ huynh',
  }
  return labels[type]
}
