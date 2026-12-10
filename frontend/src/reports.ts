import { apiFetch } from './api.ts'
export type PaymentsReport = {
  from: string
  to: string
  totals: Array<{
    currency: string
    paymentCount: number
    amount: string
  }>
  classes: Array<{
    classId: string
    classCode: string
    className: string
    courseCode: string
    courseName: string
    currency: string
    provider: 'OFFLINE' | 'VNPAY'
    paymentCount: number
    amount: string
  }>
}

export type TuitionBalanceItem = {
  enrollmentId: string
  enrollmentStatus: 'CONFIRMED' | 'COMPLETED'
  enrolledAt: string
  student: { id: string; fullName: string; email: string }
  trainingClass: {
    id: string
    code: string
    name: string
    courseCode: string
    courseName: string
  }
  currency: 'VND'
  baseTuition: string | null
  adjustments: Array<{ kind: 'VERIFY' | 'DISCOUNT'; amount: string; reason: string; actor: string; createdAt: string }>
  tuitionAmount: string | null
  paidAmount: string
  pendingAmount: string
  outstandingAmount: string | null
  overpaidAmount: string | null
  unmatchedPaymentCount: number
}

export type TuitionBalancesReport = {
  items: TuitionBalanceItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type AdmissionsReportStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'TRIAL_SCHEDULED'
  | 'TRIAL_COMPLETED'
  | 'PLACEMENT_ASSESSED'
  | 'ENROLLMENT_PENDING'
  | 'ENROLLED'
  | 'LOST'

export type AdmissionsPipelineActivityType =
  | 'CONSULTATION'
  | 'TRIAL_SCHEDULED'
  | 'TRIAL_COMPLETED'
  | 'PLACEMENT_ASSESSED'
  | 'ENROLLMENT_LINKED'

export type AdmissionsReport = {
  from: string
  to: string
  summary: {
    leadCount: number
    enrolledCount: number
    enrollmentRatePercent: number | null
    pipelineActivityCount: number
  }
  statuses: Array<{ status: AdmissionsReportStatus; count: number }>
  sources: Array<{ source: string; count: number }>
  activities: Array<{ type: AdmissionsPipelineActivityType; count: number }>
}

export type AcademicReportClass = {
  classId: string
  classCode: string
  className: string
  courseCode: string
  courseName: string
  status: string
  teacherName: string | null
  startDate: string
  endDate: string
  enrollmentCount: number
  capacity: number
  sessionCount: number
  attendance: {
    present: number
    late: number
    absent: number
    excused: number
    unmarked: number
    marked: number
    ratePercent: number | null
  }
  progress: {
    assessmentCount: number
    gradedEnrollmentCount: number
    averageScore: number | null
  }
  learning: AcademicReportLearning
  fees: {
    paidCount: number
    pendingCount: number
    paidByCurrency: Array<{
      currency: string
      count: number
      amount: string
    }>
  }
}

export type AcademicReportLearning = {
  materialCount: number
  publishedAssignmentCount: number
  assignmentSubmissionCount: number
  assignmentParticipantCount: number
  assignmentOpportunityCount: number
  assignmentCompletionRatePercent: number | null
  publishedQuizCount: number
  quizAttemptCount: number
  quizParticipantCount: number
  quizOpportunityCount: number
  quizCompletionRatePercent: number | null
}

export type AcademicReport = {
  summary: {
    classCount: number
    enrollmentCount: number
    sessionCount: number
    attendance: AcademicReportClass['attendance']
    progress: {
      gradedEnrollmentCount: number
      averageScore: number | null
    }
    learning: AcademicReportLearning
    fees: {
      paidCount: number
      pendingCount: number
      paidByCurrency: AcademicReportClass['fees']['paidByCurrency']
    }
  }
  classes: AcademicReportClass[]
}

export function summarizeAcademicLearning(classes: AcademicReportClass[]) {
  const totals = classes.reduce((summary, item) => {
    summary.materialCount += item.learning.materialCount
    summary.publishedAssignmentCount += item.learning.publishedAssignmentCount
    summary.assignmentSubmissionCount += item.learning.assignmentSubmissionCount
    summary.assignmentParticipantCount += item.learning.assignmentParticipantCount
    summary.assignmentOpportunityCount += item.learning.assignmentOpportunityCount
    summary.publishedQuizCount += item.learning.publishedQuizCount
    summary.quizAttemptCount += item.learning.quizAttemptCount
    summary.quizParticipantCount += item.learning.quizParticipantCount
    summary.quizOpportunityCount += item.learning.quizOpportunityCount
    return summary
  }, {
    materialCount: 0,
    publishedAssignmentCount: 0,
    assignmentSubmissionCount: 0,
    assignmentParticipantCount: 0,
    assignmentOpportunityCount: 0,
    publishedQuizCount: 0,
    quizAttemptCount: 0,
    quizParticipantCount: 0,
    quizOpportunityCount: 0,
  })

  return {
    ...totals,
    assignmentCompletionRatePercent: totals.assignmentOpportunityCount > 0
      ? Math.round((totals.assignmentParticipantCount / totals.assignmentOpportunityCount) * 10000) / 100
      : null,
    quizCompletionRatePercent: totals.quizOpportunityCount > 0
      ? Math.round((totals.quizParticipantCount / totals.quizOpportunityCount) * 10000) / 100
      : null,
  }
}

function isAcademicReportLearning(value: unknown): value is AcademicReportLearning {
  if (!value || typeof value !== 'object') return false
  const learning = value as Record<string, unknown>
  const countKeys = [
    'materialCount',
    'publishedAssignmentCount',
    'assignmentSubmissionCount',
    'assignmentParticipantCount',
    'assignmentOpportunityCount',
    'publishedQuizCount',
    'quizAttemptCount',
    'quizParticipantCount',
    'quizOpportunityCount',
  ]
  if (!countKeys.every((key) =>
    typeof learning[key] === 'number' &&
    Number.isInteger(learning[key]) &&
    (learning[key] as number) >= 0)) return false

  const assignmentParticipants = learning.assignmentParticipantCount as number
  const assignmentSubmissions = learning.assignmentSubmissionCount as number
  const assignmentOpportunities = learning.assignmentOpportunityCount as number
  const quizParticipants = learning.quizParticipantCount as number
  const quizAttempts = learning.quizAttemptCount as number
  const quizOpportunities = learning.quizOpportunityCount as number
  const expectedAssignmentRate = assignmentOpportunities > 0
    ? Math.round((assignmentParticipants / assignmentOpportunities) * 10000) / 100
    : null
  const expectedQuizRate = quizOpportunities > 0
    ? Math.round((quizParticipants / quizOpportunities) * 10000) / 100
    : null

  return assignmentParticipants <= assignmentOpportunities &&
    assignmentSubmissions >= assignmentParticipants &&
    quizParticipants <= quizOpportunities &&
    quizAttempts >= quizParticipants &&
    learning.assignmentCompletionRatePercent === expectedAssignmentRate &&
    learning.quizCompletionRatePercent === expectedQuizRate
}

export type AcademicReportFilters = {
  query?: string
  status?: string
}

function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('vi-VN')
    .replace(/đ/g, 'd')
    .trim()
}

export function filterAcademicReportClasses(
  classes: AcademicReportClass[],
  filters: AcademicReportFilters,
) {
  const query = normalizeSearchText(filters.query ?? '')
  const status = filters.status ?? 'ALL'

  return classes.filter((trainingClass) => {
    if (status !== 'ALL' && trainingClass.status !== status) return false
    if (!query) return true

    const searchableFields = [
      trainingClass.courseCode,
      trainingClass.courseName,
      trainingClass.classCode,
      trainingClass.className,
      trainingClass.teacherName ?? '',
    ]

    return searchableFields.some((field) => normalizeSearchText(field).includes(query))
  })
}

async function readReportError(response: Response, fallback = 'Không thể tải báo cáo học phí') {
  const result = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null

  if (Array.isArray(result?.message)) return result.message.join(', ')
  return typeof result?.message === 'string'
    ? result.message
    : fallback
}

export type DataIntegrityReport = {
  summary: {
    duplicateDateCount: number
    duplicateSessionCount: number
  }
  groups: Array<{
    trainingClassId: string
    classCode: string
    className: string
    sessionDate: string
    sessionCount: number
    sessions: Array<{
      id: string
      topic: string | null
      createdAt: string
      attendanceRecordCount: number
      attendanceStatusCounts: {
        present: number
        late: number
        absent: number
        excused: number
        unmarked: number
      }
    }>
  }>
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

export async function getDataIntegrityReport(
  accessToken: string,
): Promise<DataIntegrityReport> {
  const response = await apiFetch('/api/reports/data-integrity', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) {
    throw new Error(await readReportError(response, 'Không thể kiểm tra tính toàn vẹn dữ liệu'))
  }

  const result = (await response.json().catch(() => null)) as DataIntegrityReport | null
  const valid = result &&
    result.summary &&
    isNonNegativeInteger(result.summary.duplicateDateCount) &&
    isNonNegativeInteger(result.summary.duplicateSessionCount) &&
    Array.isArray(result.groups) &&
    result.groups.every((group) =>
      typeof group.trainingClassId === 'string' &&
      typeof group.classCode === 'string' &&
      typeof group.className === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(group.sessionDate) &&
      isNonNegativeInteger(group.sessionCount) &&
      group.sessionCount > 1 &&
      Array.isArray(group.sessions) &&
      group.sessions.length === group.sessionCount &&
      group.sessions.every((session) =>
        typeof session.id === 'string' &&
        (typeof session.topic === 'string' || session.topic === null) &&
        typeof session.createdAt === 'string' &&
        isNonNegativeInteger(session.attendanceRecordCount) &&
        session.attendanceStatusCounts &&
        isNonNegativeInteger(session.attendanceStatusCounts.present) &&
        isNonNegativeInteger(session.attendanceStatusCounts.late) &&
        isNonNegativeInteger(session.attendanceStatusCounts.absent) &&
        isNonNegativeInteger(session.attendanceStatusCounts.excused) &&
        isNonNegativeInteger(session.attendanceStatusCounts.unmarked) &&
        session.attendanceRecordCount ===
          session.attendanceStatusCounts.present +
          session.attendanceStatusCounts.late +
          session.attendanceStatusCounts.absent +
          session.attendanceStatusCounts.excused +
          session.attendanceStatusCounts.unmarked,
      ),
    ) &&
    result.summary.duplicateDateCount === result.groups.length &&
    result.summary.duplicateSessionCount === result.groups.reduce(
      (total, group) => total + group.sessionCount,
      0,
    )

  if (!valid) throw new Error('Máy chủ trả về kết quả kiểm tra dữ liệu không hợp lệ')
  return result
}

export async function getPaymentsReport(
  accessToken: string,
  from: string,
  to: string,
): Promise<PaymentsReport> {
  const query = new URLSearchParams({ from, to })
  const response = await apiFetch(`/api/reports/payments?${query.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) throw new Error(await readReportError(response))

  const result = (await response.json().catch(() => null)) as
    | PaymentsReport
    | null
  if (
    !result ||
    !Array.isArray(result.totals) ||
    !Array.isArray(result.classes)
  ) {
    throw new Error('Máy chủ trả về báo cáo học phí không hợp lệ')
  }

  return result
}

export async function getTuitionBalancesReport(
  accessToken: string,
  options: { q?: string; page?: number; pageSize?: number } = {},
): Promise<TuitionBalancesReport> {
  const query = new URLSearchParams()
  if (options.q?.trim()) query.set('q', options.q.trim())
  if (options.page !== undefined) query.set('page', String(options.page))
  if (options.pageSize !== undefined) query.set('pageSize', String(options.pageSize))
  const suffix = query.size > 0 ? `?${query.toString()}` : ''
  const response = await apiFetch(`/api/reports/tuition-balances${suffix}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await readReportError(response, 'Không thể tải báo cáo công nợ'))
  }

  const result = (await response.json().catch(() => null)) as TuitionBalancesReport | null
  const validAmount = (value: unknown) =>
    typeof value === 'string' && /^\d+(?:\.\d{1,2})?$/.test(value)
  const valid = result &&
    Array.isArray(result.items) &&
    isNonNegativeInteger(result.total) &&
    isNonNegativeInteger(result.page) && result.page >= 1 &&
    isNonNegativeInteger(result.pageSize) && result.pageSize >= 1 &&
    isNonNegativeInteger(result.totalPages) &&
    result.items.length <= result.pageSize &&
    result.items.every((item) =>
      typeof item.enrollmentId === 'string' &&
      (item.enrollmentStatus === 'CONFIRMED' || item.enrollmentStatus === 'COMPLETED') &&
      typeof item.enrolledAt === 'string' &&
      item.student && typeof item.student.fullName === 'string' && typeof item.student.email === 'string' &&
      item.trainingClass && typeof item.trainingClass.code === 'string' &&
      typeof item.trainingClass.name === 'string' &&
      typeof item.trainingClass.courseCode === 'string' &&
      typeof item.trainingClass.courseName === 'string' &&
      item.currency === 'VND' &&
      (item.baseTuition === null
        ? item.tuitionAmount === null && item.outstandingAmount === null && item.overpaidAmount === null
        : validAmount(item.baseTuition) && validAmount(item.tuitionAmount) && validAmount(item.outstandingAmount) && validAmount(item.overpaidAmount)) &&
      Array.isArray(item.adjustments) && item.adjustments.every((a) => a &&
        (a.kind === 'VERIFY' || a.kind === 'DISCOUNT') && typeof a.actor === 'string' &&
        typeof a.reason === 'string' && typeof a.createdAt === 'string' &&
        typeof a.amount === 'string' && /^-?\d+(?:\.\d{1,2})?$/.test(a.amount)) &&
      validAmount(item.paidAmount) && validAmount(item.pendingAmount) && isNonNegativeInteger(item.unmatchedPaymentCount),
    ) &&
    result.items.length <= result.total &&
    result.totalPages === Math.ceil(result.total / result.pageSize)

  if (!valid) throw new Error('Máy chủ trả về báo cáo công nợ không hợp lệ')
  return result
}

export async function adjustEnrollmentTuition(accessToken: string, enrollmentId: string,
  decision: { kind: 'VERIFY' | 'DISCOUNT'; amount: number; reason: string; requestKey: string }) {
  const response = await apiFetch(`/api/payments/enrollments/${encodeURIComponent(enrollmentId)}/tuition-adjustments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(decision),
  })
  if (!response.ok) throw new Error(await readReportError(response, 'Không thể ghi nhận quyết định học phí'))
}

export async function getAdmissionsReport(
  accessToken: string,
  from: string,
  to: string,
): Promise<AdmissionsReport> {
  const query = new URLSearchParams({ from, to })
  const response = await apiFetch(`/api/reports/admissions?${query.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) {
    throw new Error(await readReportError(response, 'Không thể tải báo cáo tuyển sinh'))
  }

  const result = (await response.json().catch(() => null)) as AdmissionsReport | null
  const statuses = new Set<AdmissionsReportStatus>([
    'NEW',
    'CONTACTED',
    'TRIAL_SCHEDULED',
    'TRIAL_COMPLETED',
    'PLACEMENT_ASSESSED',
    'ENROLLMENT_PENDING',
    'ENROLLED',
    'LOST',
  ])
  const activityTypes = new Set<AdmissionsPipelineActivityType>([
    'CONSULTATION',
    'TRIAL_SCHEDULED',
    'TRIAL_COMPLETED',
    'PLACEMENT_ASSESSED',
    'ENROLLMENT_LINKED',
  ])
  const statusCounts = Array.isArray(result?.statuses) ? result.statuses : []
  const sourceCounts = Array.isArray(result?.sources) ? result.sources : []
  const activityCounts = Array.isArray(result?.activities) ? result.activities : []
  const validCount = (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0
  const statusTotal = statusCounts.reduce((total, item) => total + (validCount(item?.count) ? item.count : 0), 0)
  const sourceTotal = sourceCounts.reduce((total, item) => total + (validCount(item?.count) ? item.count : 0), 0)
  const activityTotal = activityCounts.reduce((total, item) => total + (validCount(item?.count) ? item.count : 0), 0)
  const enrolledStatusCount = statusCounts.find((item) => item?.status === 'ENROLLED')?.count
  const expectedRate = result?.summary && result.summary.leadCount > 0
    ? Math.round((result.summary.enrolledCount / result.summary.leadCount) * 10000) / 100
    : null
  if (
    !result ||
    !result.summary ||
    result.from !== from ||
    result.to !== to ||
    !validCount(result.summary.leadCount) ||
    !validCount(result.summary.enrolledCount) ||
    !validCount(result.summary.pipelineActivityCount) ||
    result.summary.enrolledCount > result.summary.leadCount ||
    (result.summary.enrollmentRatePercent !== null &&
      (typeof result.summary.enrollmentRatePercent !== 'number' ||
        !Number.isFinite(result.summary.enrollmentRatePercent) ||
        result.summary.enrollmentRatePercent < 0 ||
        result.summary.enrollmentRatePercent > 100)) ||
    result.summary.enrollmentRatePercent !== expectedRate ||
    !Array.isArray(result.statuses) ||
    result.statuses.length !== statuses.size ||
    !result.statuses.every((item) =>
      statuses.has(item.status) && validCount(item.count)) ||
    new Set(result.statuses.map((item) => item.status)).size !== statuses.size ||
    statusTotal !== result.summary.leadCount ||
    enrolledStatusCount !== result.summary.enrolledCount ||
    !Array.isArray(result.sources) ||
    !result.sources.every((item) =>
      typeof item.source === 'string' && validCount(item.count)) ||
    sourceTotal !== result.summary.leadCount ||
    !Array.isArray(result.activities) ||
    result.activities.length !== activityTypes.size ||
    !result.activities.every((item) =>
      activityTypes.has(item.type) && validCount(item.count)) ||
    new Set(result.activities.map((item) => item.type)).size !== activityTypes.size ||
    activityTotal !== result.summary.pipelineActivityCount
  ) {
    throw new Error('Máy chủ trả về báo cáo tuyển sinh không hợp lệ')
  }

  return result
}

export async function getAcademicReport(
  accessToken: string,
): Promise<AcademicReport> {
  const response = await apiFetch('/api/reports/academic', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) throw new Error(await readReportError(response))

  const result = (await response.json().catch(() => null)) as AcademicReport | null
  const classesValid = Array.isArray(result?.classes) && result.classes.every((item) =>
    item &&
    Number.isInteger(item.enrollmentCount) &&
    item.enrollmentCount >= 0 &&
    isAcademicReportLearning(item.learning))
  const aggregateLearning = result && classesValid
    ? summarizeAcademicLearning(result.classes)
    : null
  const learningCountKeys: Array<keyof Omit<AcademicReportLearning,
    'assignmentCompletionRatePercent' | 'quizCompletionRatePercent'>> = [
      'materialCount',
      'publishedAssignmentCount',
      'assignmentSubmissionCount',
      'assignmentParticipantCount',
      'assignmentOpportunityCount',
      'publishedQuizCount',
      'quizAttemptCount',
      'quizParticipantCount',
      'quizOpportunityCount',
    ]
  const summaryMatchesClasses = Boolean(result?.summary && result.summary.learning && aggregateLearning &&
    learningCountKeys.every((key) => result.summary.learning[key] === aggregateLearning[key]) &&
    result.summary.learning.assignmentCompletionRatePercent === aggregateLearning.assignmentCompletionRatePercent &&
    result.summary.learning.quizCompletionRatePercent === aggregateLearning.quizCompletionRatePercent)
  if (
    !result ||
    !Array.isArray(result.classes) ||
    !result.summary ||
    !isAcademicReportLearning(result.summary.learning) ||
    !classesValid ||
    !summaryMatchesClasses
  ) {
    throw new Error('Máy chủ trả về báo cáo đào tạo không hợp lệ')
  }

  return result
}
