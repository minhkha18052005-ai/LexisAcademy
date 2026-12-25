import { apiFetch } from './api.ts'

export type LearningMaterial = {
  id: string
  title: string
  description: string | null
  originalFilename: string
  mimeType: string
  fileSize: number
  isPublished?: boolean
  createdAt: string
}

export type LearningQuestion = {
  id: string
  prompt: string
  options: string[]
  correctOptionIndex: number
  createdAt: string
}

export type LearnerQuiz = {
  id: string
  assessmentId: string
  title: string
  description: string | null
  opensAt: string | null
  dueAt: string | null
  durationMinutes: number
  attemptLimit: number
  publishedAt: string | null
  maxScore: number | string
  resultsPublished: boolean
  attemptCount: number
  latestAttempt: {
    id: string
    attemptNumber: number
    status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED'
    startedAt: string
    expiresAt: string
    submittedAt: string | null
    score: number | string | null
  } | null
}

export type LearningQuizAttempt = {
  id: string
  attemptNumber: number
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED'
  startedAt: string
  expiresAt: string
  submittedAt: string | null
  score: number | null
  questions: Array<{
    id: string
    prompt: string
    options: string[]
    selectedOptionIndex: number | null
    pointsPossible: number
  }>
}

export type LearningGrade = {
  id: string
  score: number | string
  feedback: string | null
  updatedAt: string
} | null

export type LearnerAssignment = {
  id: string
  assessmentId: string
  title: string
  description: string | null
  dueAt: string | null
  publishedAt: string | null
  maxScore: number | string
  submissions: Array<{
    id: string
    attemptNumber: number
    content: string | null
    originalFilename: string | null
    submittedAt: string
    late: boolean
  }>
  latestSubmission: LearnerAssignment['submissions'][number] | null
  submissionCount: number
  grade: LearningGrade
}

export type LearnerClass = {
  enrollmentId: string
  status: string
  certificate?: { id: string; verificationCode: string; issuedAt: string } | null
  trainingClass: {
    id: string
    code: string
    name: string
    course: {
      code: string
      name: string
      program?: { id: string; code: string; name: string } | null
    }
  }
  materials: LearningMaterial[]
  assignments: LearnerAssignment[]
  quizzes?: LearnerQuiz[]
  progress: {
    attendance: {
      markedSessions: number
      attendedSessions: number
      lateSessions: number
      absentSessions: number
      excusedSessions: number
      attendanceRatePercent: number | null
    }
    assignments: { publishedCount: number; submittedCount: number }
    quizzes: { publishedCount: number; submittedCount: number }
    publishedGradeCount: number
  }
}

export type ProgramProgressSummary = {
  programId: string | null
  programCode: string | null
  programName: string
  totalClasses: number
  completedClasses: number
  certificateCount: number
  attendance: {
    markedSessions: number
    attendedSessions: number
    lateSessions: number
    absentSessions: number
    excusedSessions: number
    attendanceRatePercent: number | null
  }
  assignments: { publishedCount: number; submittedCount: number }
  quizzes: { publishedCount: number; submittedCount: number }
  publishedGradeCount: number
}

export function summarizeProgramProgress(classes: LearnerClass[]): ProgramProgressSummary[] {
  const groups = new Map<string, ProgramProgressSummary>()
  for (const item of classes) {
    const program = item.trainingClass.course.program ?? null
    const key = program ? program.id : '__unassigned__'
    let bucket = groups.get(key)
    if (!bucket) {
      bucket = {
        programId: program?.id ?? null,
        programCode: program?.code ?? null,
        programName: program?.name ?? 'Khóa học độc lập',
        totalClasses: 0,
        completedClasses: 0,
        certificateCount: 0,
        attendance: {
          markedSessions: 0,
          attendedSessions: 0,
          lateSessions: 0,
          absentSessions: 0,
          excusedSessions: 0,
          attendanceRatePercent: null,
        },
        assignments: { publishedCount: 0, submittedCount: 0 },
        quizzes: { publishedCount: 0, submittedCount: 0 },
        publishedGradeCount: 0,
      }
      groups.set(key, bucket)
    }
    bucket.totalClasses += 1
    if (item.status === 'COMPLETED') bucket.completedClasses += 1
    if (item.certificate) bucket.certificateCount += 1
    bucket.attendance.markedSessions += item.progress.attendance.markedSessions
    bucket.attendance.attendedSessions += item.progress.attendance.attendedSessions
    bucket.attendance.lateSessions += item.progress.attendance.lateSessions
    bucket.attendance.absentSessions += item.progress.attendance.absentSessions
    bucket.attendance.excusedSessions += item.progress.attendance.excusedSessions
    bucket.assignments.publishedCount += item.progress.assignments.publishedCount
    bucket.assignments.submittedCount += item.progress.assignments.submittedCount
    bucket.quizzes.publishedCount += item.progress.quizzes.publishedCount
    bucket.quizzes.submittedCount += item.progress.quizzes.submittedCount
    bucket.publishedGradeCount += item.progress.publishedGradeCount
  }

  return Array.from(groups.values()).map((bucket) => ({
    ...bucket,
    attendance: {
      ...bucket.attendance,
      attendanceRatePercent:
        bucket.attendance.markedSessions > 0
          ? Math.round((bucket.attendance.attendedSessions / bucket.attendance.markedSessions) * 100)
          : null,
    },
  }))
}

export type TeacherLearningClass = {
  id: string
  code: string
  name: string
  startDate: string
  endDate: string
  course: { code: string; name: string }
  enrollments: Array<{ id: string; student: { id: string; fullName: string; email: string } }>
  materials: LearningMaterial[]
  questionBank?: LearningQuestion[]
  quizzes?: Array<{
    id: string
    assessmentId: string
    title: string
    description: string | null
    opensAt: string | null
    dueAt: string | null
    durationMinutes: number
    attemptLimit: number
    isPublished: boolean
    publishedAt: string | null
    assessment: { maxScore: number | string; weight: number | string; resultsPublished: boolean }
    questions: Array<{ position: number; points: number | string; question: LearningQuestion }>
    attempts: Array<{
      id: string
      enrollmentId: string
      attemptNumber: number
      status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED'
      startedAt: string
      expiresAt: string
      submittedAt: string | null
      score: number | string | null
      enrollment: { student: { id: string; fullName: string; email: string } }
      answers: Array<{
        questionId: string
        promptSnapshot: string
        optionsSnapshot: string[]
        correctOptionIndex: number
        selectedOptionIndex: number | null
        pointsPossible: number | string
        pointsAwarded: number | string
      }>
    }>
  }>
  assignments: Array<{
    id: string
    trainingClassId: string
    assessmentId: string
    title: string
    description: string | null
    dueAt: string | null
    isPublished: boolean
    publishedAt: string | null
    createdAt: string
    assessment: { maxScore: number | string; weight: number | string; resultsPublished: boolean }
    submissions: Array<{
      id: string
      assignmentId: string
      enrollmentId: string
      attemptNumber: number
      content: string | null
      originalFilename: string | null
      submittedAt: string
      late: boolean
      enrollment: { student: { id: string; fullName: string; email: string } }
      grade: LearningGrade
    }>
  }>
}

export type ParentLearning = {
  student: { id: string; fullName: string }
  classes: LearnerClass[]
}

export type CertificateClassSummary = {
  code: string
  name: string
  course: { code: string; name: string }
}

export type LearningCertificate = {
  id: string
  verificationCode: string
  issuedAt: string
  enrollment: {
    student?: { fullName: string }
    trainingClass: CertificateClassSummary
  }
}

export type EligibleCertificateEnrollment = {
  id: string
  student: { id: string; fullName: string }
  trainingClass: CertificateClassSummary & { endDate: string }
  certificate: { verificationCode: string; issuedAt: string } | null
}

async function request<T>(path: string, accessToken: string, init: RequestInit = {}) {
  const response = await apiFetch(`/api/learning${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body && !(init.body instanceof FormData) && { 'Content-Type': 'application/json' }),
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
          : 'Không thể tải nội dung học tập',
    )
  }
  return result as T
}

export const getTeacherLearning = (accessToken: string) =>
  request<TeacherLearningClass[]>('/teacher/classes', accessToken)

export const getStudentLearning = (accessToken: string) =>
  request<LearnerClass[]>('/student', accessToken)

export const getParentLearning = (accessToken: string) =>
  request<ParentLearning[]>('/parent/children', accessToken)

export const getEligibleCertificates = (accessToken: string) =>
  request<EligibleCertificateEnrollment[]>('/certificates/eligible', accessToken)

export const issueLearningCertificate = (accessToken: string, enrollmentId: string) =>
  request<LearningCertificate>(`/enrollments/${encodeURIComponent(enrollmentId)}/certificate`, accessToken, { method: 'POST' })

export const getStudentCertificates = (accessToken: string) =>
  request<LearningCertificate[]>('/certificates/student', accessToken)

export const getParentCertificates = (accessToken: string) =>
  request<LearningCertificate[]>('/certificates/parent/children', accessToken)

export const createLearningAssignment = (
  accessToken: string,
  classId: string,
  input: { title: string; description: string; dueAt: string | null; maxScore: number; weight: number; isPublished: boolean },
) => request<TeacherLearningClass['assignments'][number]>(`/classes/${encodeURIComponent(classId)}/assignments`, accessToken, {
  method: 'POST',
  body: JSON.stringify(input),
})

export const uploadLearningMaterial = (accessToken: string, classId: string, body: FormData) =>
  request<LearningMaterial>(`/classes/${encodeURIComponent(classId)}/materials`, accessToken, { method: 'POST', body })

export const publishLearningAssignment = (accessToken: string, assignmentId: string) =>
  request<unknown>(`/assignments/${encodeURIComponent(assignmentId)}/publish`, accessToken, { method: 'PATCH' })

export const publishLearningAssignmentResults = (accessToken: string, assignmentId: string) =>
  request<{ id: string; resultsPublished: boolean }>(`/assignments/${encodeURIComponent(assignmentId)}/publish-results`, accessToken, { method: 'PATCH' })

export const submitLearningAssignment = (accessToken: string, assignmentId: string, body: FormData) =>
  request<unknown>(`/assignments/${encodeURIComponent(assignmentId)}/submissions`, accessToken, { method: 'POST', body })

export const createLearningQuestion = (accessToken: string, classId: string, input: Omit<LearningQuestion, 'id' | 'createdAt'>) =>
  request<LearningQuestion>(`/classes/${encodeURIComponent(classId)}/questions`, accessToken, { method: 'POST', body: JSON.stringify(input) })

export const createLearningQuiz = (
  accessToken: string,
  classId: string,
  input: { title: string; description: string; opensAt: string | null; dueAt: string | null; durationMinutes: number; attemptLimit: number; weight: number; questions: Array<{ questionId: string; points: number }> },
) => request<unknown>(`/classes/${encodeURIComponent(classId)}/quizzes`, accessToken, { method: 'POST', body: JSON.stringify(input) })

export const publishLearningQuiz = (accessToken: string, quizId: string) =>
  request<{ id: string; isPublished: boolean }>(`/quizzes/${encodeURIComponent(quizId)}/publish`, accessToken, { method: 'PATCH' })

export const publishLearningQuizResults = (accessToken: string, quizId: string) =>
  request<{ id: string; resultsPublished: boolean }>(`/quizzes/${encodeURIComponent(quizId)}/publish-results`, accessToken, { method: 'PATCH' })

export const startLearningQuiz = (accessToken: string, quizId: string) =>
  request<LearningQuizAttempt>(`/quizzes/${encodeURIComponent(quizId)}/attempts`, accessToken, { method: 'POST' })

export const saveLearningQuizAnswer = (accessToken: string, attemptId: string, questionId: string, selectedOptionIndex: number) =>
  request<{ questionId: string; selectedOptionIndex: number }>(`/quiz-attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({ selectedOptionIndex }),
  })

export const submitLearningQuizAttempt = (accessToken: string, attemptId: string) =>
  request<LearningQuizAttempt>(`/quiz-attempts/${encodeURIComponent(attemptId)}/submit`, accessToken, { method: 'POST' })

export const deleteLearningMaterial = (accessToken: string, materialId: string) =>
  request<{ id: string; deleted: boolean }>(`/materials/${encodeURIComponent(materialId)}`, accessToken, { method: 'DELETE' })

export const deleteLearningAssignment = (accessToken: string, assignmentId: string) =>
  request<{ id: string; deleted: boolean }>(`/assignments/${encodeURIComponent(assignmentId)}`, accessToken, { method: 'DELETE' })

export async function downloadLearningFile(accessToken: string, path: string, filename: string) {
  const response = await apiFetch(`/api/learning${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    const result: unknown = await response.json().catch(() => null)
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(typeof message === 'string' ? message : 'Không thể tải tệp')
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
