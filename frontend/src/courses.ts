import { apiFetch } from './api.ts'
export type Course = {
  id: string
  code: string
  name: string
  description: string | null
  level: string
  programId: string | null
  tuitionFee: string
  durationWeeks: number
  isActive: boolean
}

export type CreateCourseInput = {
  code: string
  name: string
  description?: string
  level: string
  programId?: string
  tuitionFee: number
  durationWeeks: number
}

export type UpdateCourseInput = Omit<Partial<CreateCourseInput>, 'programId'> & {
  isActive?: boolean
  programId?: string | null
}

async function readError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null
  if (Array.isArray(payload?.message)) return payload.message.join(', ')
  return typeof payload?.message === 'string' ? payload.message : fallback
}

export async function getCourses(accessToken: string): Promise<Course[]> {
  const response = await apiFetch('/api/courses', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await readError(response, 'Không thể tải danh sách khóa học'))
  }
  const payload: unknown = await response.json().catch(() => null)
  if (!Array.isArray(payload)) {
    throw new Error('Máy chủ trả về danh sách khóa học không hợp lệ')
  }
  return payload as Course[]
}

export async function createCourse(
  accessToken: string,
  input: CreateCourseInput,
): Promise<Course> {
  const response = await apiFetch('/api/courses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(await readError(response, 'Không thể tạo khóa học'))
  }
  return (await response.json()) as Course
}

export async function updateCourse(
  accessToken: string,
  courseId: string,
  input: UpdateCourseInput,
): Promise<Course> {
  const response = await apiFetch(`/api/courses/${encodeURIComponent(courseId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(await readError(response, 'Không thể cập nhật khóa học'))
  }
  return (await response.json()) as Course
}

export async function setCourseActive(
  accessToken: string,
  courseId: string,
  isActive: boolean,
): Promise<void> {
  const response = await apiFetch(`/api/courses/${encodeURIComponent(courseId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ isActive }),
  })
  if (!response.ok) {
    throw new Error(await readError(response, 'Không thể cập nhật khóa học'))
  }
}
