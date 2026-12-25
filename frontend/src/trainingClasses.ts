import { apiFetch } from './api.ts'
export type AvailableTrainingClass = {
  id: string
  code: string
  name: string
  startDate: string
  endDate: string
  weekday: number | null
  startTime: string | null
  endTime: string | null
  roomName: string | null
  roomId?: string | null
  room?: RoomOption | null
  capacity: number
  availableSeats?: number
  status: 'PLANNED' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
  course: {
    id: string
    code: string
    name: string
    level?: string
  }
}

const weekdayLabels = ['', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']

export function formatClassSchedule(trainingClass: Pick<AvailableTrainingClass, 'weekday' | 'startTime' | 'endTime' | 'roomName'>): string | null {
  if (
    !trainingClass.weekday ||
    !trainingClass.startTime ||
    !trainingClass.endTime ||
    !trainingClass.roomName
  ) {
    return null
  }

  return `${weekdayLabels[trainingClass.weekday]} · ${trainingClass.startTime}–${trainingClass.endTime} · ${trainingClass.roomName}`
}

export type TrainingClassCatalogFilters = {
  query?: string
  level?: string
}

function normalizeCatalogText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('vi-VN')
    .replace(/đ/g, 'd')
    .trim()
}

export function filterTrainingClassCatalog(
  classes: AvailableTrainingClass[],
  filters: TrainingClassCatalogFilters,
) {
  const query = normalizeCatalogText(filters.query ?? '')
  const level = filters.level ?? 'ALL'

  return classes.filter((trainingClass) => {
    if (level !== 'ALL' && trainingClass.course.level !== level) return false
    if (!query) return true

    const searchableFields = [
      trainingClass.course.code,
      trainingClass.course.name,
      trainingClass.course.level ?? '',
      trainingClass.code,
      trainingClass.name,
      formatClassSchedule(trainingClass) ?? '',
    ]

    return searchableFields.some((field) => normalizeCatalogText(field).includes(query))
  })
}

export type ManagedTrainingClass = AvailableTrainingClass & {
  course: AvailableTrainingClass['course'] & { id: string }
  teacher: TeacherOption | null
}

export type ManagedTrainingClassPage = {
  items: ManagedTrainingClass[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type ManagedTrainingClassesQuery = {
  q?: string
  status?: ManagedTrainingClass['status']
  startFrom?: string
  startTo?: string
  sortBy?: 'startDate' | 'code' | 'name' | 'status'
  sortOrder?: 'asc' | 'desc'
  page: number
  pageSize: number
}

export type TeacherOption = {
  id: string
  fullName: string
  email: string
}

export type RoomOption = {
  id: string
  code: string
  name: string
  capacity: number
  isActive: boolean
}

export type TeachingClass = AvailableTrainingClass & {
  teacher?: { fullName: string } | null
  enrollments: {
    id: string
    enrolledAt: string
    student: { id: string; fullName: string; email: string }
  }[]
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED'

export type ClassSessionStatus = 'SCHEDULED' | 'RESCHEDULED' | 'POSTPONED' | 'CANCELLED' | 'COMPLETED'
export type ClassSessionType = 'REGULAR' | 'SUPPLEMENTAL' | 'MAKEUP'
export type SessionChangeRequestType = 'RESCHEDULE' | 'CANCEL' | 'TEACHER_ABSENCE'
export type SessionChangeRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export type ClassAttendanceSession = {
  id: string
  sessionDate: string
  topic: string | null
  checkInStatus?: 'OPEN' | 'CLOSED' | null
  checkInCode?: string | null
  checkInOpenedAt?: string | null
  checkInOnTimeUntil?: string | null
  checkInExpiresAt?: string | null
  createdAt: string
  records: {
    id: string
    enrollmentId: string
    status: AttendanceStatus | null
    enrollment: {
      id: string
      student: { id: string; fullName: string; email: string }
    }
  }[]
}

export type ManagedClassSession = {
  id: string
  sessionDate: string
  recurrenceDate?: string | null
  startsAt?: string | null
  endsAt?: string | null
  topic: string | null
  status: ClassSessionStatus
  sessionType: ClassSessionType
  teacher?: { id: string; fullName: string } | null
  room?: RoomOption | null
  effectiveTeacher?: { id: string; fullName: string } | null
  effectiveRoom?: RoomOption | null
  studentIds?: string[]
  trainingClass: {
    id: string
    code: string
    name: string
    status: AvailableTrainingClass['status']
    startTime: string | null
    endTime: string | null
    roomName: string | null
    room: { name: string } | null
    teacher: { id?: string; fullName: string } | null
    course: { name: string }
  }
  attendance?: {
    total: number
    present: number
    late: number
    absent: number
    excused: number
    unmarked: number
  }
}

export type ClassSessionPage = {
  items: ManagedClassSession[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type SessionChangeRequest = {
  id: string
  sessionId: string
  requesterId: string
  type: SessionChangeRequestType
  status: SessionChangeRequestStatus
  proposedDate: string | null
  proposedStartTime: string | null
  proposedEndTime: string | null
  reason: string
  decisionNote: string | null
  createdAt: string
  decidedAt?: string | null
  requester?: { id: string; fullName: string; email: string }
  decidedBy?: { fullName: string } | null
  session: {
    id: string
    sessionDate: string
    startsAt: string | null
    endsAt: string | null
    status: ClassSessionStatus
    topic: string | null
    trainingClass: { id?: string; code: string; name: string }
  }
}

export type ManagedClassSessionPage = {
  items: ManagedClassSession[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type MyAttendanceRecord = {
  id: string
  status: AttendanceStatus | null
  session: {
    id: string
    sessionDate: string
    topic: string | null
    trainingClass: {
      id: string
      code: string
      name: string
      course: { code: string; name: string }
    }
  }
}

export type ClassAttendanceWarnings = {
  thresholdPercent: number
  minMarkedSessions: number
  items: {
    enrollmentId: string
    studentName: string
    markedSessions: number
    absentCount: number
    absentRatePercent: number
  }[]
}

export type CourseOption = {
  id: string
  code: string
  name: string
  isActive: boolean
}

function getErrorMessage(payload: unknown, fallback: string): string {
  if (
    payload &&
    typeof payload === 'object' &&
    'message' in payload
  ) {
    const message = (payload as { message?: unknown }).message

    if (typeof message === 'string') return message
    if (Array.isArray(message)) return message.join(', ')
  }

  return fallback
}

export async function getOpenTrainingClasses(): Promise<
  AvailableTrainingClass[]
> {
  const response = await apiFetch('/api/training-classes')
  const result: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(
      getErrorMessage(result, 'Không thể tải danh sách lớp học'),
    )
  }

  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách lớp học không hợp lệ')
  }

  return (result as AvailableTrainingClass[]).filter(
    (trainingClass) => trainingClass.status === 'OPEN',
  )
}

async function readTrainingClassError(response: Response, fallback: string) {
  const result = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null

  if (Array.isArray(result?.message)) return result.message.join(', ')
  return typeof result?.message === 'string' ? result.message : fallback
}

export async function getManagedTrainingClasses(
  accessToken: string,
): Promise<ManagedTrainingClass[]> {
  const response = await apiFetch('/api/training-classes/managed', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải danh sách lớp'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách lớp không hợp lệ')
  }
  return result as ManagedTrainingClass[]
}

export async function getManagedTrainingClassPage(
  accessToken: string,
  query: ManagedTrainingClassesQuery,
): Promise<ManagedTrainingClassPage> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const response = await apiFetch(`/api/training-classes/managed?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải danh sách lớp'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (
    !result ||
    typeof result !== 'object' ||
    !('items' in result) ||
    !Array.isArray(result.items) ||
    !('total' in result) ||
    !Number.isInteger(result.total) ||
    !('page' in result) ||
    !Number.isInteger(result.page) ||
    !('pageSize' in result) ||
    !Number.isInteger(result.pageSize) ||
    !('totalPages' in result) ||
    !Number.isInteger(result.totalPages)
  ) {
    throw new Error('Máy chủ trả về danh sách lớp phân trang không hợp lệ')
  }
  return result as ManagedTrainingClassPage
}

export async function getManagedTrainingClassesForCalendar(
  accessToken: string,
): Promise<ManagedTrainingClass[]> {
  const pageSize = 100
  const firstPage = await getManagedTrainingClassPage(accessToken, {
    page: 1,
    pageSize,
    sortBy: 'startDate',
    sortOrder: 'asc',
  })
  if (firstPage.page !== 1 || firstPage.pageSize !== pageSize) {
    throw new Error('Máy chủ trả về phân trang lịch điều hành không hợp lệ')
  }

  const classes = [...firstPage.items]
  for (let page = 2; page <= firstPage.totalPages; page += 1) {
    const nextPage = await getManagedTrainingClassPage(accessToken, {
      page,
      pageSize,
      sortBy: 'startDate',
      sortOrder: 'asc',
    })
    if (nextPage.page !== page || nextPage.pageSize !== pageSize || nextPage.total !== firstPage.total) {
      throw new Error('Danh sách lớp đã thay đổi trong lúc tải lịch điều hành. Hãy tải lại.')
    }
    classes.push(...nextPage.items)
  }

  if (classes.length !== firstPage.total) {
    throw new Error('Máy chủ chưa trả đủ các lớp để dựng lịch điều hành. Hãy tải lại.')
  }
  return classes
}

export async function getManagedClassSessionPage(
  accessToken: string,
  query: { from: string; to: string; page: number; pageSize: number },
): Promise<ManagedClassSessionPage> {
  const params = new URLSearchParams({
    from: query.from,
    to: query.to,
    page: String(query.page),
    pageSize: String(query.pageSize),
  })
  const response = await apiFetch(`/api/attendance/managed-sessions?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await readTrainingClassError(response, 'Không thể tải các buổi học đã ghi nhận'))
  }

  const result: unknown = await response.json().catch(() => null)
  if (
    !result || typeof result !== 'object' ||
    !('items' in result) || !Array.isArray(result.items) ||
    !('total' in result) || !Number.isInteger(result.total) ||
    !('page' in result) || !Number.isInteger(result.page) ||
    !('pageSize' in result) || !Number.isInteger(result.pageSize) ||
    !('totalPages' in result) || !Number.isInteger(result.totalPages)
  ) {
    throw new Error('Máy chủ trả về danh sách buổi học phân trang không hợp lệ')
  }

  const page = result as ManagedClassSessionPage
  const validItems = page.items.every((session) => {
    if (
      !session || typeof session.id !== 'string' ||
      typeof session.sessionDate !== 'string' ||
      (typeof session.topic !== 'string' && session.topic !== null) ||
      !session.trainingClass || typeof session.trainingClass.id !== 'string' ||
      typeof session.trainingClass.code !== 'string' ||
      typeof session.trainingClass.name !== 'string' ||
      typeof session.trainingClass.course?.name !== 'string' ||
      !session.attendance
    ) return false

    const attendance = session.attendance
    return ['total', 'present', 'late', 'absent', 'excused', 'unmarked'].every((key) => {
      const count = attendance[key as keyof NonNullable<ManagedClassSession['attendance']>]
      return Number.isInteger(count) && count >= 0
    })
  })
  if (!validItems) {
    throw new Error('Máy chủ trả về dữ liệu buổi học không hợp lệ')
  }
  return page
}

export async function getManagedClassSessionsForCalendar(
  accessToken: string,
  range: { from: string; to: string },
): Promise<ManagedClassSession[]> {
  const pageSize = 100
  const firstPage = await getManagedClassSessionPage(accessToken, {
    ...range,
    page: 1,
    pageSize,
  })
  if (firstPage.page !== 1 || firstPage.pageSize !== pageSize) {
    throw new Error('Máy chủ trả về phân trang buổi học không hợp lệ')
  }

  const sessions = [...firstPage.items]
  for (let page = 2; page <= firstPage.totalPages; page += 1) {
    const nextPage = await getManagedClassSessionPage(accessToken, {
      ...range,
      page,
      pageSize,
    })
    if (
      nextPage.page !== page || nextPage.pageSize !== pageSize ||
      nextPage.total !== firstPage.total || nextPage.totalPages !== firstPage.totalPages
    ) {
      throw new Error('Danh sách buổi học đã thay đổi trong lúc tải lịch. Hãy tải lại.')
    }
    sessions.push(...nextPage.items)
  }

  if (sessions.length !== firstPage.total || new Set(sessions.map(({ id }) => id)).size !== sessions.length) {
    throw new Error('Máy chủ chưa trả đủ các buổi học để dựng lịch. Hãy tải lại.')
  }
  return sessions
}

export async function getActiveTeachers(
  accessToken: string,
): Promise<TeacherOption[]> {
  const response = await apiFetch('/api/users/teachers', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải danh sách giáo viên'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách giáo viên không hợp lệ')
  }
  return result as TeacherOption[]
}

export async function getManagedRooms(
  accessToken: string,
): Promise<RoomOption[]> {
  const response = await apiFetch('/api/rooms/managed', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await readTrainingClassError(response, 'Không thể tải danh sách phòng học'))
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách phòng học không hợp lệ')
  }
  return result as RoomOption[]
}

export async function createRoom(
  accessToken: string,
  input: { code: string; name: string; capacity: number },
): Promise<RoomOption> {
  const response = await apiFetch('/api/rooms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(await readTrainingClassError(response, 'Không thể tạo phòng học'))
  }
  return (await response.json()) as RoomOption
}

export async function updateRoom(
  accessToken: string,
  roomId: string,
  changes: { isActive?: boolean; capacity?: number },
): Promise<RoomOption> {
  const response = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(changes),
  })
  if (!response.ok) {
    throw new Error(await readTrainingClassError(response, 'Không thể cập nhật phòng học'))
  }
  return (await response.json()) as RoomOption
}

export async function createTeacherAccount(
  accessToken: string,
  input: { fullName: string; email: string; password: string; phone?: string },
): Promise<TeacherOption> {
  const response = await apiFetch('/api/users/teachers', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tạo tài khoản giáo viên'),
    )
  }
  return (await response.json()) as TeacherOption
}

export async function getAssignedTeachingClasses(
  accessToken: string,
): Promise<TeachingClass[]> {
  const response = await apiFetch('/api/training-classes/assigned', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải lớp được phân công'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách lớp không hợp lệ')
  }
  return result as TeachingClass[]
}

export async function getClassAttendanceSessions(
  accessToken: string,
  classId: string,
): Promise<ClassAttendanceSession[]> {
  const response = await apiFetch(
    `/api/attendance/classes/${encodeURIComponent(classId)}/sessions`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  )
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải các buổi điểm danh'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách buổi học không hợp lệ')
  }
  return result as ClassAttendanceSession[]
}

export async function getClassAttendanceWarnings(
  accessToken: string,
  classId: string,
): Promise<ClassAttendanceWarnings> {
  const response = await apiFetch(
    `/api/attendance/classes/${encodeURIComponent(classId)}/warnings`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  )
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải cảnh báo chuyên cần'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (
    !result ||
    typeof result !== 'object' ||
    !('thresholdPercent' in result) ||
    typeof result.thresholdPercent !== 'number' ||
    !('minMarkedSessions' in result) ||
    typeof result.minMarkedSessions !== 'number' ||
    !('items' in result) ||
    !Array.isArray(result.items)
  ) {
    throw new Error('Máy chủ trả về danh sách cảnh báo chuyên cần không hợp lệ')
  }
  return result as ClassAttendanceWarnings
}

export async function getMyAttendance(
  accessToken: string,
): Promise<MyAttendanceRecord[]> {
  const response = await apiFetch('/api/attendance/mine', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải lịch sử điểm danh'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về lịch sử điểm danh không hợp lệ')
  }
  return result as MyAttendanceRecord[]
}

export async function createClassAttendanceSession(
  accessToken: string,
  classId: string,
  input: { sessionDate: string; topic?: string },
): Promise<ClassAttendanceSession> {
  const response = await apiFetch(
    `/api/attendance/classes/${encodeURIComponent(classId)}/sessions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    },
  )
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tạo buổi học'),
    )
  }
  return (await response.json()) as ClassAttendanceSession
}

export async function saveClassAttendance(
  accessToken: string,
  sessionId: string,
  records: { enrollmentId: string; status: AttendanceStatus | null }[],
): Promise<ClassAttendanceSession> {
  const response = await apiFetch(
    `/api/attendance/sessions/${encodeURIComponent(sessionId)}/records`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ records }),
    },
  )
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể lưu điểm danh'),
    )
  }
  return (await response.json()) as ClassAttendanceSession
}

export async function getCourseOptions(
  accessToken: string,
): Promise<CourseOption[]> {
  const response = await apiFetch('/api/courses', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tải danh sách khóa học'),
    )
  }
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách khóa học không hợp lệ')
  }
  return (result as CourseOption[]).filter((course) => course.isActive)
}

export async function createTrainingClass(
  accessToken: string,
  input: {
    code: string
    name: string
    courseId: string
    startDate: string
    endDate: string
    capacity: number
    teacherId?: string | null
    weekday?: number
    startTime?: string
    endTime?: string
    weeklySlots?: Array<{ weekday: number; startTime: string; endTime: string }>
    roomId?: string
  },
): Promise<ManagedTrainingClass> {
  const response = await apiFetch('/api/training-classes', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể tạo lớp học'),
    )
  }
  return (await response.json()) as ManagedTrainingClass
}

export async function updateTrainingClass(
  accessToken: string,
  classId: string,
  changes: {
    status?: ManagedTrainingClass['status']
    teacherId?: string | null
    weekday?: number | null
    startTime?: string | null
    endTime?: string | null
    roomName?: string | null
    roomId?: string | null
  },
): Promise<ManagedTrainingClass> {
  const response = await apiFetch(
    `/api/training-classes/${encodeURIComponent(classId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(changes),
    },
  )
  if (!response.ok) {
    throw new Error(
      await readTrainingClassError(response, 'Không thể cập nhật trạng thái lớp'),
    )
  }
  return (await response.json()) as ManagedTrainingClass
}

export async function updateTrainingClassStatus(
  accessToken: string,
  classId: string,
  status: ManagedTrainingClass['status'],
): Promise<ManagedTrainingClass> {
  return updateTrainingClass(accessToken, classId, { status })
}

export async function enrollInTrainingClass(
  accessToken: string,
  trainingClassId: string,
): Promise<'PENDING' | 'WAITLISTED'> {
  const response = await apiFetch('/api/enrollments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trainingClassId }),
  })

  if (!response.ok) {
    const result: unknown = await response.json().catch(() => null)
    throw new Error(
      getErrorMessage(result, 'Không thể ghi danh vào lớp học'),
    )
  }

  const result = (await response.json().catch(() => null)) as
    | { status?: unknown }
    | null
  return result?.status === 'WAITLISTED' ? 'WAITLISTED' : 'PENDING'
}

async function readClassSessionPage(
  response: Response,
  fallback: string,
): Promise<ClassSessionPage> {
  if (!response.ok) throw new Error(await readTrainingClassError(response, fallback))
  const result: unknown = await response.json().catch(() => null)
  if (
    !result || typeof result !== 'object' || !('items' in result) ||
    !Array.isArray(result.items) || !('total' in result) || !Number.isInteger(result.total) ||
    !('page' in result) || !Number.isInteger(result.page) ||
    !('pageSize' in result) || !Number.isInteger(result.pageSize) ||
    !('totalPages' in result) || !Number.isInteger(result.totalPages)
  ) {
    throw new Error('Máy chủ trả về danh sách buổi học không hợp lệ')
  }
  const page = result as ClassSessionPage
  const valid = page.items.every((session) =>
    session && typeof session.id === 'string' &&
    typeof session.sessionDate === 'string' &&
    typeof session.status === 'string' &&
    typeof session.sessionType === 'string' &&
    session.trainingClass && typeof session.trainingClass.id === 'string' &&
    typeof session.trainingClass.code === 'string' &&
    typeof session.trainingClass.name === 'string',
  )
  if (!valid) throw new Error('Máy chủ trả về thông tin buổi học không hợp lệ')
  return page
}

export async function getClassSessionPage(
  accessToken: string,
  query: { from: string; to: string; page?: number; pageSize?: number },
  managed = false,
): Promise<ClassSessionPage> {
  const params = new URLSearchParams({
    from: query.from,
    to: query.to,
    page: String(query.page ?? 1),
    pageSize: String(query.pageSize ?? 100),
  })
  const response = await apiFetch(`/api/class-sessions/${managed ? 'managed' : 'calendar'}?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  return readClassSessionPage(response, 'Không thể tải các buổi học')
}

export async function getClassSessionsForCalendar(
  accessToken: string,
  range: { from: string; to: string },
  managed = false,
): Promise<ManagedClassSession[]> {
  const first = await getClassSessionPage(accessToken, { ...range, page: 1, pageSize: 100 }, managed)
  const all = [...first.items]
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await getClassSessionPage(accessToken, { ...range, page, pageSize: 100 }, managed)
    if (next.total !== first.total || next.page !== page || next.pageSize !== first.pageSize) {
      throw new Error('Lịch buổi học vừa thay đổi trong lúc tải. Hãy tải lại.')
    }
    all.push(...next.items)
  }
  if (all.length !== first.total || new Set(all.map(({ id }) => id)).size !== all.length) {
    throw new Error('Máy chủ chưa trả đủ các buổi học trong lịch')
  }
  return all
}

export async function createManagedClassSession(
  accessToken: string,
  input: {
    trainingClassId: string
    sessionDate: string
    startTime?: string
    endTime?: string
    topic?: string
    sessionType?: ClassSessionType
    teacherId?: string | null
    roomId?: string | null
  },
): Promise<ManagedClassSession> {
  const response = await apiFetch('/api/class-sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể lên lịch buổi học'))
  return (await response.json()) as ManagedClassSession
}

export async function deleteManagedClassSession(
  accessToken: string,
  sessionId: string,
): Promise<{ id: string; deleted: boolean }> {
  const response = await apiFetch(`/api/class-sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể xóa buổi học'))
  return (await response.json()) as { id: string; deleted: boolean }
}

export async function updateManagedClassSession(
  accessToken: string,
  sessionId: string,
  input: {
    reason: string
    sessionDate?: string
    startTime?: string
    endTime?: string
    topic?: string | null
    status?: ClassSessionStatus
    sessionType?: ClassSessionType
    teacherId?: string | null
    roomId?: string | null
  },
  adjustment = false,
): Promise<ManagedClassSession> {
  const response = await apiFetch(
    `/api/class-sessions/${encodeURIComponent(sessionId)}${adjustment ? '/adjustment' : ''}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  )
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể cập nhật buổi học'))
  return (await response.json()) as ManagedClassSession
}

export async function getClassSessionHistory(accessToken: string, sessionId: string) {
  const response = await apiFetch(`/api/class-sessions/${encodeURIComponent(sessionId)}/history`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể tải lịch sử thay đổi'))
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) throw new Error('Máy chủ trả về lịch sử thay đổi không hợp lệ')
  return result as {
    id: string
    action: string
    reason: string
    beforeState: Record<string, unknown> | null
    afterState: Record<string, unknown>
    createdAt: string
    actor: { id: string; fullName: string; role: string } | null
  }[]
}

export async function getPendingSessionChangeRequests(accessToken: string): Promise<SessionChangeRequest[]> {
  const response = await apiFetch('/api/class-sessions/change-requests/pending', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể tải đề xuất đang chờ'))
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) throw new Error('Máy chủ trả về danh sách đề xuất không hợp lệ')
  return result as SessionChangeRequest[]
}

export async function getMySessionChangeRequests(accessToken: string): Promise<SessionChangeRequest[]> {
  const response = await apiFetch('/api/class-sessions/change-requests/mine', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể tải đề xuất của bạn'))
  const result: unknown = await response.json().catch(() => null)
  if (!Array.isArray(result)) throw new Error('Máy chủ trả về lịch sử đề xuất không hợp lệ')
  return result as SessionChangeRequest[]
}

export async function createSessionChangeRequest(
  accessToken: string,
  sessionId: string,
  input: {
    type: SessionChangeRequestType
    reason: string
    proposedDate?: string
    proposedStartTime?: string
    proposedEndTime?: string
  },
): Promise<SessionChangeRequest> {
  const response = await apiFetch(`/api/class-sessions/${encodeURIComponent(sessionId)}/change-requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể gửi đề xuất'))
  return (await response.json()) as SessionChangeRequest
}

export async function decideSessionChangeRequest(
  accessToken: string,
  requestId: string,
  input: { decision: 'APPROVED' | 'REJECTED'; decisionNote?: string },
): Promise<{ id: string; status: SessionChangeRequestStatus }> {
  const response = await apiFetch(`/api/class-sessions/change-requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!response.ok) throw new Error(await readTrainingClassError(response, 'Không thể xử lý đề xuất'))
  return (await response.json()) as { id: string; status: SessionChangeRequestStatus }
}

export interface SessionCheckInCode {
  sessionId: string
  classCode: string
  className: string
  sessionDate: string
  topic: string | null
  status: 'OPEN' | 'CLOSED'
  code: string
  qrPayload: string
  qrDataUrl: string
  serverTime?: string
  openedAt?: string | null
  onTimeUntil?: string | null
  expiresAt: string
  remainingSeconds: number
  onTimeRemainingSeconds: number
  checkedInCount: number
  totalCount: number
}

export interface StudentCheckInResult {
  status: AttendanceStatus
  alreadyCheckedIn: boolean
  sessionId: string
  classCode: string
  className: string
  sessionDate: string
  topic?: string | null
  checkedInAt?: string
  message: string
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 12_000,
): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await apiFetch(url, { ...options, signal: controller.signal })
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw new Error('Kết nối tới máy chủ quá thời gian chờ. Vui lòng kiểm tra mạng và thử lại.')
    }
    if (caught instanceof TypeError) {
      throw new Error('Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.')
    }
    throw caught
  } finally {
    window.clearTimeout(timer)
  }
}

async function readCheckInApiError(response: Response, fallback: string): Promise<string> {
  if (response.status === 401) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục điểm danh.'
  }
  if (response.status === 403) {
    return await readTrainingClassError(response, 'Bạn không có quyền điểm danh cho buổi học này.')
  }
  if (response.status >= 500) {
    return 'Hệ thống đang bận hoặc gặp lỗi máy chủ (500). Vui lòng thử lại sau vài giây.'
  }
  return await readTrainingClassError(response, fallback)
}

export async function getSessionCheckInCode(
  accessToken: string,
  sessionId: string,
): Promise<SessionCheckInCode> {
  const response = await fetchWithTimeout(
    `/api/attendance/sessions/${encodeURIComponent(sessionId)}/check-in-code`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  )
  if (!response.ok) {
    throw new Error(await readCheckInApiError(response, 'Không thể lấy mã điểm danh QR'))
  }
  return (await response.json()) as SessionCheckInCode
}

export async function openSessionCheckIn(
  accessToken: string,
  sessionId: string,
  options?: { onTimeMinutes?: number; expiresMinutes?: number },
): Promise<SessionCheckInCode> {
  const response = await fetchWithTimeout(
    `/api/attendance/sessions/${encodeURIComponent(sessionId)}/check-in/open`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(options ?? {}),
    },
  )
  if (!response.ok) {
    throw new Error(await readCheckInApiError(response, 'Không thể mở phiên điểm danh QR/Mã'))
  }
  return (await response.json()) as SessionCheckInCode
}

export async function closeSessionCheckIn(
  accessToken: string,
  sessionId: string,
): Promise<ClassAttendanceSession> {
  const response = await fetchWithTimeout(
    `/api/attendance/sessions/${encodeURIComponent(sessionId)}/check-in/close`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  )
  if (!response.ok) {
    throw new Error(await readCheckInApiError(response, 'Không thể đóng và chốt điểm danh'))
  }
  return (await response.json()) as ClassAttendanceSession
}

export async function updateSingleAttendanceRecord(
  accessToken: string,
  sessionId: string,
  enrollmentId: string,
  status: AttendanceStatus | null,
): Promise<ClassAttendanceSession> {
  const response = await fetchWithTimeout(
    `/api/attendance/sessions/${encodeURIComponent(sessionId)}/records/${encodeURIComponent(enrollmentId)}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    },
  )
  if (!response.ok) {
    throw new Error(await readCheckInApiError(response, 'Không thể cập nhật trạng thái học viên'))
  }
  return (await response.json()) as ClassAttendanceSession
}

export async function studentCheckInAttendance(
  accessToken: string,
  code: string,
): Promise<StudentCheckInResult> {
  const response = await fetchWithTimeout('/api/attendance/check-in', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  if (!response.ok) {
    throw new Error(await readCheckInApiError(response, 'Không thể điểm danh bằng mã này'))
  }
  return (await response.json()) as StudentCheckInResult
}
