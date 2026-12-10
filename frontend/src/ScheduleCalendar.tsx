import { useEffect, useMemo, useState } from 'react'
import { Drawer } from './components/ui/Drawer'
import { getMyEnrollments } from './enrollments'
import { getMyChildren } from './parents'
import type { PortalPage } from './portalFeatures'
import {
  getAssignedTeachingClasses,
  getClassSessionsForCalendar,
  getManagedTrainingClassesForCalendar,
  type ManagedClassSession,
} from './trainingClasses'
import {
  getCalendarDates,
  getCalendarTitle,
  getScheduledOccurrences,
  shiftCalendarAnchor,
  type CalendarClass,
  type CalendarView,
} from './scheduleCalendarUtils'

type CalendarRole = 'ADMIN' | 'TRAINING_STAFF' | 'STUDENT' | 'TEACHER' | 'PARENT'

const weekdayLabels = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']
const statusLabels: Record<NonNullable<CalendarClass['status']>, string> = {
  PLANNED: 'Sắp khai giảng',
  OPEN: 'Đang mở ghi danh',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
}

const sessionStatusLabels = {
  SCHEDULED: 'Đã lên lịch',
  RESCHEDULED: 'Đã đổi lịch',
  POSTPONED: 'Đang hoãn',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Đã hoàn thành',
} as const

function todayAnchor() {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

function formatDateNumber(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function formatFullDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function toCalendarClass(
  trainingClass: {
    id?: string
    code: string
    name: string
    startDate: string
    endDate: string
    weekday: number | null
    startTime: string | null
    endTime: string | null
    roomName: string | null
    room?: { name: string } | null
    teacher?: { fullName: string } | null
    status?: string
    course: { name: string }
  },
  childId?: string,
  childName?: string,
): CalendarClass {
  const status = trainingClass.status === 'PLANNED' || trainingClass.status === 'OPEN' ||
    trainingClass.status === 'IN_PROGRESS' || trainingClass.status === 'COMPLETED' ||
    trainingClass.status === 'CANCELLED' ? trainingClass.status : undefined
  return {
    id: trainingClass.id ?? `${childId ?? 'class'}-${trainingClass.code}`,
    code: trainingClass.code,
    name: trainingClass.name,
    courseName: trainingClass.course.name,
    startDate: trainingClass.startDate,
    endDate: trainingClass.endDate,
    weekday: trainingClass.weekday,
    startTime: trainingClass.startTime,
    endTime: trainingClass.endTime,
    roomName: trainingClass.roomName ?? trainingClass.room?.name ?? null,
    teacherName: trainingClass.teacher?.fullName ?? null,
    ...(status && { status }),
    ...(childId && { childId }),
    ...(childName && { childName }),
  }
}

export default function ScheduleCalendar({
  accessToken,
  role,
  onNavigate,
}: {
  accessToken: string
  role: CalendarRole
  onNavigate?: (page: PortalPage) => void
}) {
  const [selectedEvent, setSelectedEvent] = useState<{
    kind: 'recorded' | 'planned'
    dateKey: string
    classCode: string
    className: string
    courseName: string
    timeRange: string
    teacherName: string | null
    roomName: string | null
    statusLabel: string
    topic?: string | null
    sessionTypeLabel?: string
    attendanceSummary?: string
    childName?: string
  } | null>(null)
  const [classes, setClasses] = useState<CalendarClass[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [anchorDate, setAnchorDate] = useState(todayAnchor)
  const [view, setView] = useState<CalendarView>('month')
  const [selectedChild, setSelectedChild] = useState('all')
  const [selectedClass, setSelectedClass] = useState('all')
  const [sessionsRefreshKey, setSessionsRefreshKey] = useState(0)
  const [sessionsResult, setSessionsResult] = useState<{
    requestKey: string
    items: ManagedClassSession[]
    error: string
  } | null>(null)
  const isManagementCalendar = role === 'ADMIN' || role === 'TRAINING_STAFF'
  const requestDates = getCalendarDates(anchorDate, view)
  const sessionsRequestKey = `${requestDates[0]}:${requestDates.at(-1)}:${refreshKey}:${sessionsRefreshKey}`
  const managedSessions = useMemo(() =>
    sessionsResult?.requestKey === sessionsRequestKey
      ? sessionsResult.items
      : [],
  [sessionsRequestKey, sessionsResult])
  const sessionsError = sessionsResult?.requestKey === sessionsRequestKey
    ? sessionsResult.error
    : ''
  const sessionsLoading = sessionsResult?.requestKey !== sessionsRequestKey

  useEffect(() => {
    let isActive = true

    async function loadSchedule() {
      try {
        let result: CalendarClass[]
        if (role === 'ADMIN' || role === 'TRAINING_STAFF') {
          const managedClasses = await getManagedTrainingClassesForCalendar(accessToken)
          result = managedClasses
            .filter(({ status }) => status !== 'CANCELLED')
            .map((trainingClass) => toCalendarClass(trainingClass))
        } else if (role === 'STUDENT') {
          const enrollments = await getMyEnrollments(accessToken)
          result = enrollments
            .filter(({ status, trainingClass }) => status === 'CONFIRMED' && trainingClass.status !== 'CANCELLED')
            .map(({ trainingClass }) => toCalendarClass(trainingClass))
        } else if (role === 'TEACHER') {
          const assignedClasses = await getAssignedTeachingClasses(accessToken)
          result = assignedClasses
            .filter(({ status }) => status !== 'CANCELLED')
            .map((trainingClass) => toCalendarClass(trainingClass))
        } else {
          const children = await getMyChildren(accessToken)
          result = children.flatMap((child) => child.enrollments
            .filter(({ status, trainingClass }) => status === 'CONFIRMED' && trainingClass.status !== 'CANCELLED')
            .map(({ trainingClass }) => toCalendarClass(trainingClass, child.id, child.fullName)))
        }

        if (isActive) {
          setClasses(result)
          setError('')
        }
      } catch (caughtError) {
        if (isActive) {
          setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải lịch học')
        }
      } finally {
        if (isActive) setIsLoading(false)
      }
    }

    void loadSchedule()
    return () => { isActive = false }
  }, [accessToken, refreshKey, role])

  useEffect(() => {
    let isActive = true
    const visibleDates = getCalendarDates(anchorDate, view)
    const requestKey = `${visibleDates[0]}:${visibleDates.at(-1)}:${refreshKey}:${sessionsRefreshKey}`

    void getClassSessionsForCalendar(accessToken, {
      from: visibleDates[0],
      to: visibleDates.at(-1) ?? visibleDates[0],
    }).then((result) => {
      if (isActive) setSessionsResult({ requestKey, items: result, error: '' })
    }).catch((caughtError: unknown) => {
      if (isActive) {
        setSessionsResult({
          requestKey,
          items: [],
          error: caughtError instanceof Error
            ? caughtError.message
            : 'Không thể tải các buổi học thực tế',
        })
      }
    })

    return () => { isActive = false }
  }, [accessToken, anchorDate, refreshKey, role, sessionsRefreshKey, view])

  const visibleClasses = useMemo(() => classes.filter((trainingClass) => {
    if (role === 'PARENT' && selectedChild !== 'all' && trainingClass.childId !== selectedChild) return false
    if (selectedClass !== 'all' && trainingClass.id !== selectedClass) return false
    return true
  }), [classes, role, selectedChild, selectedClass])

  const visibleSessions = useMemo(() => managedSessions.filter((session) =>
    (selectedClass === 'all' || session.trainingClass.id === selectedClass) &&
    (role !== 'PARENT' || selectedChild === 'all' || !session.studentIds || session.studentIds.includes(selectedChild)),
  ), [managedSessions, role, selectedChild, selectedClass])

  const dateKeys = useMemo(() => getCalendarDates(anchorDate, view), [anchorDate, view])
  const occurrences = useMemo(() => getScheduledOccurrences(visibleClasses, dateKeys), [visibleClasses, dateKeys])
  const occurrencesByDate = useMemo(() => {
    const grouped = new Map<string, typeof occurrences>()
    for (const occurrence of occurrences) {
      const dayOccurrences = grouped.get(occurrence.dateKey) ?? []
      dayOccurrences.push(occurrence)
      grouped.set(occurrence.dateKey, dayOccurrences)
    }
    return grouped
  }, [occurrences])

  const sessionsByDate = useMemo(() => {
    const grouped = new Map<string, ManagedClassSession[]>()
    for (const session of visibleSessions) {
      const dateKey = session.sessionDate.slice(0, 10)
      const daySessions = grouped.get(dateKey) ?? []
      daySessions.push(session)
      grouped.set(dateKey, daySessions)
    }
    return grouped
  }, [visibleSessions])

  const suppressedOccurrences = useMemo(() => {
    const keys = new Set<string>()
    for (const session of visibleSessions) {
      keys.add(`${session.trainingClass.id}:${session.sessionDate.slice(0, 10)}`)
      if (session.recurrenceDate) keys.add(`${session.trainingClass.id}:${session.recurrenceDate.slice(0, 10)}`)
    }
    return keys
  }, [visibleSessions])

  const childOptions = [...new Map(classes
    .filter((trainingClass) => trainingClass.childId && trainingClass.childName)
    .map((trainingClass) => [trainingClass.childId!, { id: trainingClass.childId!, name: trainingClass.childName! }]))
    .values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  const classOptions = [...new Map(classes.map((trainingClass) => [trainingClass.id, trainingClass])).values()]
    .filter((trainingClass) => role !== 'PARENT' || selectedChild === 'all' || trainingClass.childId === selectedChild)
    .sort((a, b) => a.code.localeCompare(b.code, 'vi'))
  const todayKey = (() => {
    const today = todayAnchor()
    return `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}-${String(today.getUTCDate()).padStart(2, '0')}`
  })()
  function shift(amount: number) {
    setAnchorDate((current) => shiftCalendarAnchor(current, view, amount))
  }

  function changeView(nextView: CalendarView) {
    setView(nextView)
  }

  return (
    <section className="schedule-calendar" aria-labelledby="schedule-calendar-heading">
      <div className="schedule-calendar-heading">
        <div>
          <p className="eyebrow">{isManagementCalendar ? 'ĐIỀU HÀNH LỚP' : 'THỜI KHÓA BIỂU'}</p>
          <h2 id="schedule-calendar-heading">{isManagementCalendar ? 'Lịch điều hành' : 'Lịch học'}</h2>
        </div>
        <span className="enrollment-count">
          {isManagementCalendar
            ? `${occurrences.length} lịch dự kiến · ${visibleSessions.length} buổi đã ghi nhận`
            : `${occurrences.length} buổi trong khung nhìn`}
        </span>
      </div>

      <p className="schedule-calendar-note">
        {isManagementCalendar
          ? 'Lịch kết hợp lịch lặp với buổi học thực tế. Nhân viên quản lý trạng thái, giờ, giáo viên, phòng và lịch sử tại trang Điều hành buổi học.'
          : 'Lịch kết hợp thời khóa biểu định kỳ với ngày giờ thực tế, thay đổi lịch và các buổi bị hủy của lớp đã phân quyền.'}
      </p>

      <div className="schedule-calendar-filters">
        {role === 'PARENT' && childOptions.length > 0 && (
          <label>
            <span>Học viên</span>
            <select value={selectedChild} onChange={(event) => {
              setSelectedChild(event.target.value)
              setSelectedClass('all')
            }}>
              <option value="all">Tất cả học viên được liên kết</option>
              {childOptions.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
        )}
        {classOptions.length > 1 && (
          <label>
            <span>Lớp học</span>
            <select value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)}>
              <option value="all">Tất cả lớp</option>
              {classOptions.map((trainingClass) => (
                <option key={trainingClass.id} value={trainingClass.id}>
                  {trainingClass.code}{trainingClass.childName ? ` · ${trainingClass.childName}` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="schedule-calendar-toolbar" aria-label="Điều khiển lịch">
        <div className="schedule-calendar-navigation">
          <button className="secondary-button" type="button" aria-label="Khoảng thời gian trước" onClick={() => shift(-1)}>←</button>
          <button className="secondary-button" type="button" onClick={() => setAnchorDate(todayAnchor())}>Hôm nay</button>
          <button className="secondary-button" type="button" aria-label="Khoảng thời gian sau" onClick={() => shift(1)}>→</button>
          <h3 aria-live="polite">{getCalendarTitle(anchorDate, view)}</h3>
        </div>
        <div className="schedule-calendar-views" role="group" aria-label="Chế độ xem lịch">
          {(['month', 'week', 'day'] as const).map((viewOption) => (
            <button
              className={`secondary-button${view === viewOption ? ' is-selected' : ''}`}
              type="button"
              aria-pressed={view === viewOption}
              key={viewOption}
              onClick={() => changeView(viewOption)}
            >
              {viewOption === 'month' ? 'Tháng' : viewOption === 'week' ? 'Tuần' : 'Ngày'}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <p className="enrollments-message" role="status">Đang tải lịch học…</p>
      ) : error ? (
        <div className="schedule-calendar-error">
          <p className="enrollments-error" role="alert">{error}</p>
          <button className="secondary-button" type="button" onClick={() => {
            setError('')
            setIsLoading(true)
            setRefreshKey((key) => key + 1)
          }}>Tải lại lịch</button>
        </div>
      ) : classes.length === 0 && visibleSessions.length === 0 ? (
        <p className="enrollments-message">
          {isManagementCalendar
            ? 'Chưa có lớp có lịch học để hiển thị.'
            : role === 'PARENT'
            ? 'Chưa có lớp đã xác nhận của học viên được liên kết để hiển thị.'
            : role === 'STUDENT'
              ? 'Bạn chưa có lớp ghi danh đã xác nhận để hiển thị lịch.'
              : 'Hiện chưa có lớp được phân công để hiển thị lịch.'}
        </p>
      ) : (
        <>
        {sessionsLoading && (
          <p className="enrollments-message" role="status">Đang tải buổi học thực tế…</p>
        )}
        {sessionsError && (
          <div className="schedule-calendar-session-error" role="alert">
            <span>Không tải được các buổi thực tế; bên dưới chỉ có lịch lặp dự kiến. {sessionsError}</span>
            <button className="secondary-button" type="button" onClick={() => setSessionsRefreshKey((key) => key + 1)}>
              Tải lại buổi thực tế
            </button>
          </div>
        )}
        <div className={`schedule-calendar-grid is-${view}`} role="grid" aria-label={`Lịch học ${getCalendarTitle(anchorDate, view)}`}>
          {view !== 'day' && weekdayLabels.map((label) => (
            <div className="schedule-calendar-weekday" role="columnheader" key={label}>{label}</div>
          ))}
          {dateKeys.map((dateKey) => {
            const isOutsideMonth = view === 'month' && dateKey.slice(0, 7) !== `${anchorDate.getUTCFullYear()}-${String(anchorDate.getUTCMonth() + 1).padStart(2, '0')}`
            const dayOccurrences = occurrencesByDate.get(dateKey) ?? []
            const daySessions = sessionsByDate.get(dateKey) ?? []
            const plannedOccurrences = dayOccurrences.filter(({ trainingClass }) =>
              !suppressedOccurrences.has(`${trainingClass.id}:${dateKey}`),
            )
            return (
              <section
                className={`schedule-calendar-day${dateKey === todayKey ? ' is-today' : ''}${isOutsideMonth ? ' is-outside-month' : ''}`}
                role="gridcell"
                aria-label={formatFullDate(dateKey)}
                key={dateKey}
              >
                <button
                  className="schedule-calendar-date"
                  type="button"
                  aria-label={`Hiển thị ngày ${formatFullDate(dateKey)}`}
                  onClick={() => {
                    setAnchorDate(new Date(`${dateKey}T00:00:00.000Z`))
                    setView('day')
                  }}
                >
                  {view === 'day' ? formatFullDate(dateKey) : formatDateNumber(dateKey)}
                </button>
                <div className="schedule-calendar-events">
                  {daySessions.map((session) => {
                    const timeRange = session.startsAt && session.endsAt
                      ? `${new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(session.startsAt))}–${new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(session.endsAt))}`
                      : session.trainingClass.startTime ? `${session.trainingClass.startTime}–${session.trainingClass.endTime ?? ''}` : ''
                    const teacherName = session.effectiveTeacher?.fullName ?? session.teacher?.fullName ?? session.trainingClass.teacher?.fullName ?? null
                    const roomName = session.effectiveRoom?.name ?? session.room?.name ?? session.trainingClass.roomName ?? null
                    const sessionTypeLabel = session.sessionType === 'SUPPLEMENTAL' ? 'Buổi bổ sung' : session.sessionType === 'MAKEUP' ? 'Buổi học bù' : 'Buổi thường'
                    const attendanceSummary = session.attendance
                      ? `${session.attendance.present} có mặt · ${session.attendance.late} trễ · ${session.attendance.absent} vắng · ${session.attendance.excused} có phép · ${session.attendance.unmarked} chưa cập nhật`
                      : undefined
                    return (
                    <article
                      className={`schedule-calendar-event is-recorded${session.status === 'CANCELLED' ? ' is-cancelled' : ''}`}
                      key={`${dateKey}-${session.id}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedEvent({
                        kind: 'recorded',
                        dateKey,
                        classCode: session.trainingClass.code,
                        className: session.trainingClass.name,
                        courseName: session.trainingClass.course.name,
                        timeRange,
                        teacherName,
                        roomName,
                        statusLabel: sessionStatusLabels[session.status],
                        topic: session.topic,
                        sessionTypeLabel,
                        attendanceSummary,
                      })}
                    >
                      <strong>
                        {sessionStatusLabels[session.status]}
                        {timeRange ? ` · ${timeRange}` : ''}
                      </strong>
                      <span>{session.trainingClass.course.name}</span>
                      <span>{session.trainingClass.name}</span>
                      <small>{session.trainingClass.code}{session.topic ? ` · ${session.topic}` : ''}</small>
                      {attendanceSummary && <small>Điểm danh: {attendanceSummary}</small>}
                      {(teacherName || roomName) && (
                        <small>{[teacherName, roomName].filter(Boolean).join(' · ')}</small>
                      )}
                      <small>{sessionTypeLabel}</small>
                    </article>
                    )
                  })}
                  {plannedOccurrences.map(({ trainingClass }) => (
                    <article
                      className="schedule-calendar-event"
                      key={`${dateKey}-${trainingClass.id}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedEvent({
                        kind: 'planned',
                        dateKey,
                        classCode: trainingClass.code,
                        className: trainingClass.name,
                        courseName: trainingClass.courseName,
                        timeRange: `${trainingClass.startTime ?? ''}–${trainingClass.endTime ?? ''}`,
                        teacherName: trainingClass.teacherName ?? null,
                        roomName: trainingClass.roomName ?? null,
                        statusLabel: trainingClass.status ? statusLabels[trainingClass.status] : 'Lịch định kỳ',
                        childName: trainingClass.childName,
                      })}
                    >
                      <strong>{trainingClass.startTime}–{trainingClass.endTime}</strong>
                      <span>{trainingClass.courseName}</span>
                      <span>{trainingClass.name}</span>
                      {trainingClass.teacherName && <small>Giáo viên: {trainingClass.teacherName}</small>}
                      <small>{trainingClass.code}{trainingClass.roomName ? ` · ${trainingClass.roomName}` : ''}</small>
                      {trainingClass.status && <small>Trạng thái: {statusLabels[trainingClass.status]}</small>}
                      {trainingClass.childName && <small>Học viên: {trainingClass.childName}</small>}
                    </article>
                  ))}
                  {dayOccurrences.length === 0 && daySessions.length === 0 && view !== 'month' && (
                    <span className="schedule-calendar-empty-day">Không có lịch học</span>
                  )}
                </div>
              </section>
            )
          })}
        </div>
        </>
      )}
      <Drawer
        open={Boolean(selectedEvent)}
        title={selectedEvent ? `${selectedEvent.classCode} · ${selectedEvent.className}` : ''}
        subtitle={selectedEvent ? formatFullDate(selectedEvent.dateKey) : undefined}
        onClose={() => setSelectedEvent(null)}
        footer={
          selectedEvent && onNavigate ? (
            <>
              {isManagementCalendar && (
                <button
                  type="button"
                  className="v2-btn v2-btn-primary"
                  onClick={() => {
                    setSelectedEvent(null)
                    onNavigate('session-operations')
                  }}
                >
                  Mở điều hành buổi học →
                </button>
              )}
              {role === 'TEACHER' && (
                <button
                  type="button"
                  className="v2-btn v2-btn-primary"
                  onClick={() => {
                    setSelectedEvent(null)
                    onNavigate('teacher-attendance')
                  }}
                >
                  Điểm danh lớp →
                </button>
              )}
              {role === 'STUDENT' && (
                <button
                  type="button"
                  className="v2-btn v2-btn-secondary"
                  onClick={() => {
                    setSelectedEvent(null)
                    onNavigate('student-leave-requests')
                  }}
                >
                  Xin nghỉ học →
                </button>
              )}
              {role === 'PARENT' && (
                <button
                  type="button"
                  className="v2-btn v2-btn-secondary"
                  onClick={() => {
                    setSelectedEvent(null)
                    onNavigate('parent-leave-requests')
                  }}
                >
                  Xin nghỉ cho con →
                </button>
              )}
              <button
                type="button"
                className="v2-btn v2-btn-secondary"
                onClick={() => setSelectedEvent(null)}
              >
                Đóng
              </button>
            </>
          ) : undefined
        }
      >
        {selectedEvent && (
          <div className="v2-kv-grid">
            <div className="v2-kv-item">
              <span>Khóa học</span>
              <strong>{selectedEvent.courseName}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Khung giờ</span>
              <strong>{selectedEvent.timeRange || 'Chưa cập nhật'}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Trạng thái</span>
              <strong>{selectedEvent.statusLabel}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Loại buổi</span>
              <strong>{selectedEvent.sessionTypeLabel ?? 'Lịch định kỳ'}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Giáo viên</span>
              <strong>{selectedEvent.teacherName ?? 'Chưa phân công'}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Phòng học</span>
              <strong>{selectedEvent.roomName ?? 'Chưa gán phòng'}</strong>
            </div>
            {selectedEvent.topic && (
              <div className="v2-kv-item full">
                <span>Chủ đề buổi học</span>
                <strong>{selectedEvent.topic}</strong>
              </div>
            )}
            {selectedEvent.attendanceSummary && (
              <div className="v2-kv-item full">
                <span>Tổng hợp điểm danh</span>
                <strong>{selectedEvent.attendanceSummary}</strong>
              </div>
            )}
            {selectedEvent.childName && (
              <div className="v2-kv-item full">
                <span>Học viên liên kết</span>
                <strong>{selectedEvent.childName}</strong>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </section>
  )
}
