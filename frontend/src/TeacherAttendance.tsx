import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  createClassAttendanceSession,
  getClassAttendanceSessions,
  getClassAttendanceWarnings,
  getSessionCheckInCode,
  saveClassAttendance,
  type AttendanceStatus,
  type ClassAttendanceSession,
  type ClassAttendanceWarnings,
  type SessionCheckInCode,
} from './trainingClasses'
import { downloadCsv } from './csv'

const statusOptions: { value: AttendanceStatus; label: string; tone: string }[] = [
  { value: 'PRESENT', label: 'Có mặt', tone: 'present' },
  { value: 'LATE', label: 'Đi muộn', tone: 'late' },
  { value: 'ABSENT', label: 'Vắng', tone: 'absent' },
  { value: 'EXCUSED', label: 'Có phép', tone: 'excused' },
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

function formatCodeDisplay(code: string) {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code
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
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, AttendanceStatus | ''>>({})
  const [sessionDate, setSessionDate] = useState(getLocalDateInputValue())
  const [topic, setTopic] = useState('')
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [showQrPanel, setShowQrPanel] = useState(false)
  const [qrData, setQrData] = useState<SessionCheckInCode | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(60)
  const [qrError, setQrError] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadSessions = useCallback(async (preserveSelectedId?: string) => {
    const result = await getClassAttendanceSessions(accessToken, classId)
    setSessions(result)
    const todayStr = getLocalDateInputValue()
    const target =
      (preserveSelectedId ? result.find((s) => s.id === preserveSelectedId) : null) ??
      result.find((s) => s.sessionDate.slice(0, 10) === todayStr) ??
      result[0] ??
      null
    setSelectedSessionId(target?.id ?? '')
    setAttendanceDraft(getDraft(target))
  }, [accessToken, classId])

  useEffect(() => {
    let isActive = true
    setIsLoading(true)
    loadSessions()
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
    return () => { isActive = false }
  }, [loadSessions])

  useEffect(() => {
    let isActive = true
    getClassAttendanceWarnings(accessToken, classId)
      .then((result) => { if (isActive) setAttendanceWarnings(result) })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setWarningsError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải cảnh báo chuyên cần',
          )
        }
      })
      .finally(() => { if (isActive) setIsWarningsLoading(false) })
    return () => { isActive = false }
  }, [accessToken, classId, warningsRefreshKey])

  // Live 60-second auto-rotating QR & 6-digit code (drift-free using server expiresAt)
  const fetchQrCode = useCallback(async (sessionId: string) => {
    setQrError('')
    try {
      const data = await getSessionCheckInCode(accessToken, sessionId)
      setQrData(data)
      setRemainingSeconds(data.remainingSeconds)
    } catch (caught) {
      setQrError(caught instanceof Error ? caught.message : 'Không thể tạo mã điểm danh')
    }
  }, [accessToken])

  useEffect(() => {
    if (!showQrPanel || !selectedSessionId) return
    void fetchQrCode(selectedSessionId)

    const tickTimer = window.setInterval(() => {
      setQrData((current) => {
        if (!current) return current
        const left = Math.ceil((new Date(current.expiresAt).getTime() - Date.now()) / 1000)
        if (left <= 0) {
          void fetchQrCode(selectedSessionId)
          setRemainingSeconds(60)
        } else {
          setRemainingSeconds(Math.min(60, left))
        }
        return current
      })
    }, 1000)

    // Auto-refresh roster every 10s while QR check-in is open so teacher sees students appear live
    const syncTimer = window.setInterval(() => {
      void getClassAttendanceSessions(accessToken, classId).then((fresh) => {
        setSessions(fresh)
        const cur = fresh.find((s) => s.id === selectedSessionId)
        if (cur) {
          setAttendanceDraft((prev) => {
            const next = { ...prev }
            for (const rec of cur.records) {
              if (rec.status && !next[rec.enrollmentId]) {
                next[rec.enrollmentId] = rec.status
              }
            }
            return next
          })
        }
      }).catch(() => {})
    }, 10_000)

    return () => {
      window.clearInterval(tickTimer)
      window.clearInterval(syncTimer)
    }
  }, [showQrPanel, selectedSessionId, fetchQrCode, accessToken, classId])

  const selectedSession =
    sessions.find((session) => session.id === selectedSessionId) ?? null
  const completeDraft = Boolean(
    selectedSession?.records.length &&
      selectedSession.records.every((record) => attendanceDraft[record.enrollmentId]),
  )

  const markedInSession = selectedSession
    ? selectedSession.records.filter((r) => Boolean(attendanceDraft[r.enrollmentId])).length
    : 0
  const presentInSession = selectedSession
    ? selectedSession.records.filter((r) => attendanceDraft[r.enrollmentId] === 'PRESENT').length
    : 0

  function selectSession(nextSessionId: string) {
    const nextSession = sessions.find((session) => session.id === nextSessionId)
    setSelectedSessionId(nextSessionId)
    setAttendanceDraft(getDraft(nextSession ?? null))
    setError('')
    setNotice('')
  }

  function markAllPresent() {
    if (!selectedSession) return
    const next: Record<string, AttendanceStatus | ''> = {}
    for (const rec of selectedSession.records) {
      next[rec.enrollmentId] = attendanceDraft[rec.enrollmentId] === 'EXCUSED' ? 'EXCUSED' : 'PRESENT'
    }
    setAttendanceDraft(next)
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
      setShowCreateForm(false)
      setNotice('Đã tạo buổi điểm danh mới.')
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể tạo buổi học')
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
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể lưu điểm danh')
    } finally {
      setIsSaving(false)
    }
  }

  function handleCopyCode() {
    if (!qrData) return
    void navigator.clipboard?.writeText(qrData.code)
    setCopiedCode(true)
    window.setTimeout(() => setCopiedCode(false), 1800)
  }

  return (
    <section className="att-workspace" aria-label={`Điểm danh lớp ${classCode}`}>
      {/* Top Toolbar */}
      <div className="att-toolbar">
        <div className="att-session-picker">
          <label htmlFor={`attendance-session-${classId}`}>Buổi học ({sessions.length})</label>
          {sessions.length > 0 ? (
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
          ) : (
            <span className="att-muted">Chưa có buổi học nào</span>
          )}
        </div>

        <div className="att-toolbar-actions">
          {selectedSession && (
            <button
              className={showQrPanel ? 'primary-button' : 'secondary-button'}
              type="button"
              onClick={() => setShowQrPanel((v) => !v)}
            >
              {showQrPanel ? 'Ẩn mã QR / Code' : 'Mở mã QR / Code (60s)'}
            </button>
          )}
          {confirmedStudentCount > 0 && (
            <button
              className="secondary-button"
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
            >
              {showCreateForm ? 'Đóng tạo buổi' : '+ Tạo buổi mới'}
            </button>
          )}
          {sessions.length > 0 && (
            <button className="secondary-button" type="button" onClick={exportAttendance}>
              Xuất CSV
            </button>
          )}
        </div>
      </div>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      {/* Collapsible Create Session Form */}
      {showCreateForm && confirmedStudentCount > 0 && (
        <form className="att-create-card" onSubmit={handleCreateSession}>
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
              <label htmlFor={`attendance-topic-${classId}`}>Nội dung buổi học</label>
              <input
                id={`attendance-topic-${classId}`}
                type="text"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                maxLength={120}
                placeholder="Ví dụ: Unit 7 – Thực hành kỹ năng"
              />
            </div>
          </div>
          <button className="primary-button" type="submit" disabled={isCreating}>
            {isCreating ? 'Đang tạo…' : 'Tạo buổi điểm danh'}
          </button>
        </form>
      )}

      {/* Live 60s QR & Code Check-in Panel */}
      {showQrPanel && selectedSession && (
        <div className="att-qr-card" aria-label="Mã QR và mã số điểm danh học viên">
          {qrError ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <p className="enrollments-error" role="alert" style={{ margin: 0 }}>{qrError}</p>
              <button className="secondary-button" type="button" onClick={() => void fetchQrCode(selectedSession.id)}>
                Thử lại
              </button>
            </div>
          ) : !qrData ? (
            <p className="enrollments-message">Đang tạo mã điểm danh…</p>
          ) : (
            <div className="att-qr-grid">
              <div className="att-qr-image-wrap">
                <img
                  src={qrData.qrDataUrl}
                  alt={`Mã QR điểm danh lớp ${qrData.classCode}`}
                  width={184}
                  height={184}
                />
              </div>
              <div className="att-qr-info">
                <span className="att-qr-badge">Tự làm mới mỗi 60 giây</span>
                <p className="att-qr-label">Mã điểm danh buổi {formatSessionDate(qrData.sessionDate)}</p>
                <div className="att-qr-code-row">
                  <strong className="att-qr-digits">{formatCodeDisplay(qrData.code)}</strong>
                  <button className="secondary-button" type="button" onClick={handleCopyCode}>
                    {copiedCode ? 'Đã sao chép' : 'Sao chép mã'}
                  </button>
                </div>
                <div className="att-qr-countdown-bar" aria-hidden="true">
                  <div
                    className="att-qr-countdown-fill"
                    style={{ width: `${Math.max(2, Math.round((remainingSeconds / 60) * 100))}%` }}
                  />
                </div>
                <p className="att-qr-timer">
                  Hết hạn sau <strong>{remainingSeconds} giây</strong> · Học viên quét QR hoặc nhập mã 6 số tại mục <em>Điểm danh</em>.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compact Attendance Warning Banner (only if warnings exist) */}
      {!isWarningsLoading && !warningsError && attendanceWarnings && attendanceWarnings.items.length > 0 && (
        <aside className="att-warning-strip" aria-label="Cảnh báo chuyên cần">
          <strong>Cảnh báo chuyên cần (&gt;{attendanceWarnings.thresholdPercent}% vắng):</strong>
          <span>
            {attendanceWarnings.items
              .map((w) => `${w.studentName} (${w.absentCount}/${w.markedSessions} buổi · ${w.absentRatePercent}%)`)
              .join(' · ')}
          </span>
        </aside>
      )}

      {/* Spacious Breathable Attendance Roster Table */}
      {isLoading ? (
        <p className="enrollments-message">Đang tải danh sách điểm danh…</p>
      ) : !selectedSession ? (
        <p className="enrollments-message">Lớp chưa có buổi điểm danh nào.</p>
      ) : (
        <div className="att-roster-card">
          <div className="att-roster-head">
            <div>
              <strong>Danh sách điểm danh ({markedInSession}/{selectedSession.records.length} đã chọn)</strong>
              <span className="att-roster-sub">Có mặt: {presentInSession}</span>
            </div>
            <div className="att-roster-actions">
              <button className="secondary-button" type="button" onClick={markAllPresent}>
                Đánh dấu tất cả có mặt
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={() => void handleSaveAttendance()}
                disabled={!completeDraft || isSaving}
              >
                {isSaving ? 'Đang lưu…' : 'Lưu điểm danh'}
              </button>
            </div>
          </div>

          <div className="att-table-wrap">
            <table className="att-table">
              <thead>
                <tr>
                  <th style={{ width: 48 }}>#</th>
                  <th>Học viên</th>
                  <th style={{ width: 380 }}>Trạng thái điểm danh</th>
                </tr>
              </thead>
              <tbody>
                {selectedSession.records.map((record, idx) => {
                  const currentStatus = attendanceDraft[record.enrollmentId] ?? ''
                  return (
                    <tr key={record.id}>
                      <td className="att-col-num">{idx + 1}</td>
                      <td>
                        <div className="att-student-cell">
                          <strong>{record.enrollment.student.fullName}</strong>
                          <span>{record.enrollment.student.email}</span>
                        </div>
                      </td>
                      <td>
                        <div className="att-status-group" role="group" aria-label={`Trạng thái: ${record.enrollment.student.fullName}`}>
                          {statusOptions.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              className={`att-status-pill is-${option.tone}${currentStatus === option.value ? ' is-selected' : ''}`}
                              onClick={() =>
                                setAttendanceDraft((current) => ({
                                  ...current,
                                  [record.enrollmentId]: option.value,
                                }))
                              }
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
