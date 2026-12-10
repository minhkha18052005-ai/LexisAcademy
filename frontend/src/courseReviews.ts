import { apiFetch } from './api.ts'

export type CourseReviewRecord = {
  id: string
  rating: number
  comment: string | null
  createdAt: string
  updatedAt: string
}

export type StudentCourseReviewItem = {
  enrollmentId: string
  trainingClass: {
    id: string
    code: string
    name: string
    endDate: string
    course: { name: string }
  }
  review: CourseReviewRecord | null
}

export type StaffCourseReviewItem = CourseReviewRecord & {
  enrollment: {
    student: { id: string; fullName: string }
    trainingClass: {
      id: string
      code: string
      name: string
      course: { name: string }
    }
  }
}

async function request<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/api/course-reviews${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body && { 'Content-Type': 'application/json' }),
      ...init.headers,
    },
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string | string[] } | null
    const message = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message
    throw new Error(message || 'Không thể xử lý đánh giá khóa học')
  }
  return await response.json() as T
}

export function getMyCourseReviews(token: string) {
  return request<StudentCourseReviewItem[]>('/mine', token)
}

export function saveCourseReview(token: string, enrollmentId: string, input: { rating: number; comment?: string }) {
  return request<CourseReviewRecord & { enrollmentId: string }>(`/enrollments/${encodeURIComponent(enrollmentId)}`, token, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function getCourseReviews(token: string, query: { page?: number; pageSize?: number; trainingClassId?: string } = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params.set(key, String(value))
  return request<{ items: StaffCourseReviewItem[]; total: number; page: number; pageSize: number; totalPages: number }>(`${params.size ? `?${params}` : ''}`, token)
}
