import { useEffect, useState, type FormEvent } from 'react'
import {
  createClassAttendanceSession,
  getClassAttendanceWarnings,
  getClassAttendanceSessions,
  saveClassAttendance,
  type AttendanceStatus,
  type ClassAttendanceWarnings,
  type ClassAttendanceSession,
} from './trainingClasses'
import { downloadCsv } from './csv'

const statusOptions: { value: AttendanceStatus; label: string }[] = [
  { value: 'PRESENT', label: 'Có mặt' },
  { value: 'ABSENT', label: 'Vắng' },
  { value: 'LATE', label: 'Đi muộn' },
  { value: 'EXCUSED', label: 'Vắng có phép' },
]

function formatSessionDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value))
}

function getLocalDateInputValue() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
}

function getDraft(session: ClassAttendanceSession | null) {
  return Object.fromEntries(
    (session?.records ?? []).map((record) => [
      record.enrollmentId,
      record.status ?? '',
    ]),
  ) as Record<string, AttendanceStatus | ''>
}

function safeFilename(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'lop-hoc'
}

export default function TeacherAttendance({
  accessToken,
  classId,
  classCode,
  startDate,
  endDate,
  confirmedStudentCount,
}: {
  accessToken: string
  classId: string
  classCode: string
  startDate: string
  endDate: string
  confirmedStudentCount: number
}) {
  const [sessions, setSessions] = useState<ClassAttendanceSession[]>([])
  const [attendanceWarnings, setAttendanceWarnings] = useState<ClassAttendanceWarnings | null>(null)
  const [isWarningsLoading, setIsWarningsLoading] = useState(true)
  const [warningsError, setWarningsError] = useState('')
  const [warningsRefreshKey, setWarningsRefreshKey] = useState(0)
  const [selectedSessionId, setSelectedSessionId] = useState('')
  const [attendanceDraft, setAttendanceDraft] = useState<
    Record<string, AttendanceStatus | ''>
  >({})
  const [sessionDate, setSessionDate] = useState(
    getLocalDateInputValue(),
  )
  const [topic, setTopic] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let isActive = true

    getClassAttendanceSessions(accessToken, classId)
      .then((result) => {
        if (!isActive) return
        setSessions(result)
        setSelectedSessionId(result[0]?.id ?? '')
        setAttendanceDraft(getDraft(result[0] ?? null))
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải các buổi điểm danh',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken, classId])

  useEffect(() => {
    let isActive = true

    getClassAttendanceWarnings(accessToken, classId)
      .then((result) => {
        if (isActive) setAttendanceWarnings(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setWarningsError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải cảnh báo chuyên cần',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsWarningsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken, classId, warningsRefreshKey])

  const selectedSession =
    sessions.find((session) => session.id === selectedSessionId) ?? null
  const completeDraft = Boolean(
    selectedSession?.records.length &&
      selectedSession.records.every(
        (record) => attendanceDraft[record.enrollmentId],
      ),
  )

  function selectSession(nextSessionId: string) {
    const nextSession = sessions.find((session) => session.id === nextSessionId)
    setSelectedSessionId(nextSessionId)
    setAttendanceDraft(getDraft(nextSession ?? null))
    setError('')
    setNotice('')
  }

  function exportAttendance() {
    const rows = sessions.flatMap((session) =>
      session.records.map((record) => [
        session.sessionDate.slice(0, 10),
        classCode,
        record.enrollment.student.fullName,
        record.enrollment.student.email,
        session.topic ?? '',
        record.status ? statusOptions.find((option) => option.value === record.status)?.label : 'Chưa ghi nhận',
      ]),
    )

    downloadCsv(
      `diem-danh-${safeFilename(classCode)}.csv`,
      ['Ngày buổi học', 'Mã lớp', 'Họ tên học viên', 'Email học viên', 'Nội dung buổi học', 'Trạng thái'],
      rows,
    )
  }

  async function handleCreateSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsCreating(true)

    try {
      const created = await createClassAttendanceSession(accessToken, classId, {
        sessionDate,
        ...(topic.trim() && { topic: topic.trim() }),
      })
      setSessions((current) => [created, ...current])
      setSelectedSessionId(created.id)
      setAttendanceDraft(getDraft(created))
      setTopic('')
      setNotice('Đã tạo buổi học. Hãy ghi nhận trạng thái cho từng học viên.')
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể tạo buổi học',
      )
    } finally {
      setIsCreating(false)
    }
  }

  async function handleSaveAttendance() {
    if (!selectedSession || !completeDraft) return

    setError('')
    setNotice('')
    setIsSaving(true)

    try {
      const saved = await saveClassAttendance(
        accessToken,
        selectedSession.id,
        selectedSession.records.map((record) => ({
          enrollmentId: record.enrollmentId,
          status: attendanceDraft[record.enrollmentId] as AttendanceStatus,
        })),
      )
      setSessions((current) =>
        current.map((session) => (session.id === saved.id ? saved : session)),
      )
      setAttendanceDraft(getDraft(saved))
      setIsWarningsLoading(true)
      setWarningsError('')
      setWarningsRefreshKey((current) => current + 1)
      setNotice('Đã lưu điểm danh cho buổi học.')
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể lưu điểm danh',
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="attendance-panel" aria-label={`Điểm danh lớp ${classCode}`}>
      <div className="teacher-roster-heading">
        <h4>Điểm danh</h4>
        <div className="attendance-heading-actions">
          {sessions.length > 0 && (
            <button
              className="secondary-button attendance-export-button"
              type="button"
              onClick={exportAttendance}
            >
              Xuất CSV
            </button>
          )}
          <span className="enrollment-count">{sessions.length}</span>
        </div>
      </div>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      <aside className="attendance-warning-panel" aria-label="Cảnh báo chuyên cần">
        <h4>Cảnh báo chuyên cần</h4>
        <p className="enrollments-message">
          Ngưỡng hiện tại: vắng trên {attendanceWarnings?.thresholdPercent ?? 20}% sau ít nhất {attendanceWarnings?.minMarkedSessions ?? 3} buổi đã điểm danh. Buổi học bù không tính vào tỷ lệ này.
        </p>
        {warningsError ? (
          <p className="enrollments-error" role="alert">{warningsError}</p>
        ) : isWarningsLoading ? (
          <p className="enrollments-message">Đang kiểm tra chuyên cần…</p>
        ) : attendanceWarnings?.items.length ? (
          <ul className="attendance-record-list">
            {attendanceWarnings.items.map((warning) => (
              <li className="attendance-record" key={warning.enrollmentId}>
                <strong>{warning.studentName}</strong>
                <span>
                  Vắng {warning.absentCount}/{warning.markedSessions} buổi đã điểm danh ({warning.absentRatePercent}%).
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="enrollments-message">Chưa có học viên nào vượt ngưỡng cảnh báo.</p>
        )}
      </aside>

      {confirmedStudentCount === 0 ? (
        <p className="enrollments-message">
          Cần có học viên được xác nhận trước khi tạo buổi điểm danh.
        </p>
      ) : (
        <form className="attendance-create-form" onSubmit={handleCreateSession}>
          <div className="attendance-create-fields">
            <div>
              <label htmlFor={`attendance-date-${classId}`}>Ngày buổi học</label>
              <input
                id={`attendance-date-${classId}`}
                type="date"
                value={sessionDate}
                min={startDate.slice(0, 10)}
                max={endDate.slice(0, 10)}
                onChange={(event) => setSessionDate(event.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor={`attendance-topic-${classId}`}>Nội dung (không bắt buộc)</label>
              <input
                id={`attendance-topic-${classId}`}
                type="text"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                maxLength={120}
                placeholder="Ví dụ: Unit 1 - Introductions"
              />
            </div>
          </div>
          <button className="secondary-button" type="submit" disabled={isCreating}>
            {isCreating ? 'Đang tạo…' : 'Tạo buổi điểm danh'}
          </button>
        </form>
      )}

      {isLoading ? (
        <p className="enrollments-message">Đang tải buổi học…</p>
      ) : sessions.length === 0 ? (
        <p className="enrollments-message">Lớp chưa có buổi điểm danh nào.</p>
      ) : (
        <div className="attendance-session">
          <label htmlFor={`attendance-session-${classId}`}>Chọn buổi học</label>
          <select
            id={`attendance-session-${classId}`}
            value={selectedSessionId}
            onChange={(event) => selectSession(event.target.value)}
          >
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {formatSessionDate(session.sessionDate)}
                {session.topic ? ` · ${session.topic}` : ''}
              </option>
            ))}
          </select>

          {selectedSession && (
            <>
              <ul className="attendance-record-list">
                {selectedSession.records.map((record) => (
                  <li className="attendance-record" key={record.id}>
                    <div>
                      <strong>{record.enrollment.student.fullName}</strong>
                      <span>{record.enrollment.student.email}</span>
                    </div>
                    <select
                      aria-label={`Trạng thái điểm danh: ${record.enrollment.student.fullName}`}
                      value={attendanceDraft[record.enrollmentId] ?? ''}
                      onChange={(event) =>
                        setAttendanceDraft((current) => ({
                          ...current,
                          [record.enrollmentId]: event.target.value as
                            | AttendanceStatus
                            | '',
                        }))
                      }
                    >
                      <option value="">Chưa ghi nhận</option>
                      {statusOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
              <button
                className="primary-button attendance-save-button"
                type="button"
                onClick={() => void handleSaveAttendance()}
                disabled={!completeDraft || isSaving}
              >
                {isSaving ? 'Đang lưu…' : 'Lưu điểm danh'}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
