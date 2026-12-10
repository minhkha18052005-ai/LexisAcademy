import { apiFetch } from './api.ts'
export type Grade = {
  id: string
  score: number | string
  feedback: string | null
  updatedAt: string
}

export type GradeAssessment = {
  id: string
  title: string
  description: string | null
  maxScore: number | string
  weight: number | string
  createdAt: string
  updatedAt: string
}

export type AssessmentResult = Grade & {
  assessmentId: string
  assessment: GradeAssessment
}

export type StudentGrade = {
  id: string
  status: 'CONFIRMED' | 'COMPLETED' | 'TRANSFERRED'
  grade: Grade | null
  assessmentResults: AssessmentResult[]
  trainingClass: {
    id: string
    code: string
    name: string
    course: { code: string; name: string }
    assessments: GradeAssessment[]
  }
}

export type ParentGrades = {
  student: {
    id: string
    fullName: string
    enrollments: StudentGrade[]
  }
}

export type TeacherClassGrades = {
  id: string
  code: string
  name: string
  startDate: string
  endDate: string
  course: { code: string; name: string }
  assessments: GradeAssessment[]
  enrollments: Array<{
    id: string
    student: { id: string; fullName: string; email: string }
    grade: Grade | null
    assessmentResults: AssessmentResult[]
  }>
}

export type CreateAssessmentInput = {
  title: string
  description: string
  maxScore: number
  weight: number
}

async function request<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await apiFetch(`/api/grades${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body && { 'Content-Type': 'application/json' }),
      ...init.headers,
    },
  })
  const result: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message
          ? message
          : 'Không thể tải dữ liệu điểm',
    )
  }

  return result as T
}

export function getMyGrades(accessToken: string) {
  return request<StudentGrade[]>('/mine', accessToken)
}

export function getChildrenGrades(accessToken: string) {
  return request<ParentGrades[]>('/children', accessToken)
}

export function getAssignedClassGrades(accessToken: string) {
  return request<TeacherClassGrades[]>('/assigned', accessToken)
}

export function createClassAssessment(
  accessToken: string,
  classId: string,
  input: CreateAssessmentInput,
) {
  return request<GradeAssessment>(`/classes/${encodeURIComponent(classId)}/assessments`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function saveAssessmentResult(
  accessToken: string,
  assessmentId: string,
  enrollmentId: string,
  score: number,
  feedback: string,
) {
  return request<AssessmentResult>(
    `/assessments/${encodeURIComponent(assessmentId)}/enrollments/${encodeURIComponent(enrollmentId)}`,
    accessToken,
    { method: 'PUT', body: JSON.stringify({ score, feedback }) },
  )
}

export function saveEnrollmentGrade(
  accessToken: string,
  enrollmentId: string,
  score: number,
  feedback: string,
) {
  return request<Grade>(`/enrollments/${encodeURIComponent(enrollmentId)}`, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ score, feedback }),
  })
}

export function calculateWeightedAverage(results: AssessmentResult[]) {
  const validResults = results.filter(({ assessment }) => Number(assessment.maxScore) > 0)
  const totalWeight = validResults.reduce((sum, result) => sum + Number(result.assessment.weight), 0)
  if (totalWeight <= 0) return null

  const weightedPoints = validResults.reduce((sum, result) => {
    const normalizedScore = Number(result.score) / Number(result.assessment.maxScore) * 10
    return sum + normalizedScore * Number(result.assessment.weight)
  }, 0)

  return { score: weightedPoints / totalWeight, completed: validResults.length }
}
