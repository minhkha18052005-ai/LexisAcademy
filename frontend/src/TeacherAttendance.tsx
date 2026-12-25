import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  closeSessionCheckIn,
  createClassAttendanceSession,
  getClassAttendanceSessions,
  getClassAttendanceWarnings,
  getSessionCheckInCode,
  openSessionCheckIn,
  saveClassAttendance,
  updateSingleAttendanceRecord,
  type AttendanceStatus,
  type ClassAttendanceSession,
  type ClassAttendanceWarnings,
  type SessionCheckInCode,
} from './trainingClasses'
import { downloadCsv } from './csv'

const statusOptions: { value: AttendanceStatus | ''; label: string; tone: string }[] = [
  { value: '', label: 'Chưa điểm danh', tone: 'unmarked' },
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

function formatCountdown(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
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
  const [qrData, setQrData] = useState<SessionCheckInCode | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [onTimeRemainingSeconds, setOnTimeRemainingSeconds] = useState(0)
  const [qrError, setQrError] = useState('')
  const [isOpeningCheckIn, setIsOpeningCheckIn] = useState(false)
  const [isClosingCheckIn, setIsClosingCheckIn] = useState(false)
  const [busyEnrollmentId, setBusyEnrollmentId] = useState('')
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

  const selectedSession =
    sessions.find((session) => session.id === selectedSessionId) ?? null
  const isCheckInOpen = selectedSession?.checkInStatus === 'OPEN'

  const fetchActiveQr = useCallback(async (sessionId: string) => {
    setQrError('')
    try {
      const data = await getSessionCheckInCode(accessToken, sessionId)
      setQrData(data)
      setRemainingSeconds(data.remainingSeconds)
      setOnTimeRemainingSeconds(data.onTimeRemainingSeconds)
    } catch (caught) {
      setQrData(null)
      setQrError(caught instanceof Error ? caught.message : 'Không thể tải thông tin phiên điểm danh')
    }
  }, [accessToken])

  useEffect(() => {
    if (!isCheckInOpen || !selectedSessionId) {
      setQrData(null)
      setQrError('')
      return
    }

    void fetchActiveQr(selectedSessionId)

    const tickTimer = window.setInterval(() => {
      setQrData((current) => {
        if (!current) return current
        const left = Math.ceil((new Date(current.expiresAt).getTime() - Date.now()) / 1000)
        const onTimeLeft = current.onTimeUntil
          ? Math.ceil((new Date(current.onTimeUntil).getTime() - Date.now()) / 1000)
          : left
        setRemainingSeconds(Math.max(0, left))
        setOnTimeRemainingSeconds(Math.max(0, onTimeLeft))
        if (left <= 0) {
          void loadSessions(selectedSessionId)
        }
        return current
      })
    }, 1000)

    // Auto-sync roster from server every 4s while session is OPEN
    const syncTimer = window.setInterval(() => {
      void getClassAttendanceSessions(accessToken, classId)
        .then((fresh) => {
          setSessions(fresh)
          const cur = fresh.find((s) => s.id === selectedSessionId)
          if (cur) {
            setAttendanceDraft(getDraft(cur))
            if (cur.checkInStatus !== 'OPEN') {
              setQrData(null)
              setWarningsRefreshKey((k) => k + 1)
            }
          }
        })
        .catch(() => {})
    }, 4_000)

    return () => {
      window.clearInterval(tickTimer)
      window.clearInterval(syncTimer)
    }
  }, [isCheckInOpen, selectedSessionId, fetchActiveQr, accessToken, classId, loadSessions])

  const hasRecords = Boolean(selectedSession?.records.length)
  const unmarkedInSession = selectedSession
    ? selectedSession.records.filter((r) => !attendanceDraft[r.enrollmentId]).length
    : 0
  const markedInSession = selectedSession
    ? selectedSession.records.length - unmarkedInSession
    : 0
  const checkedInCount = selectedSession
    ? selectedSession.records.filter(
        (r) => attendanceDraft[r.enrollmentId] === 'PRESENT' || attendanceDraft[r.enrollmentId] === 'LATE',
      ).length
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
    if (!selectedSession || !hasRecords) return
    setError('')
    setNotice('')
    setIsSaving(true)
    try {
      const saved = await saveClassAttendance(
        accessToken,
        selectedSession.id,
        selectedSession.records.map((record) => ({
          enrollmentId: record.enrollmentId,
          status: (attendanceDraft[record.enrollmentId] || null) as AttendanceStatus | null,
        })),
      )
      setSessions((current) =>
        current.map((session) => (session.id === saved.id ? saved : session)),
      )
      setAttendanceDraft(getDraft(saved))
      setIsWarningsLoading(true)
      setWarningsError('')
      setWarningsRefreshKey((current) => current + 1)
      setNotice('Đã lưu điểm danh (các học viên chưa chọn vẫn giữ trạng thái Chưa điểm danh).')
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể lưu điểm danh')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleOpenCheckIn() {
    if (!selectedSession) return
    setIsOpeningCheckIn(true)
    setError('')
    setNotice('')
    setQrError('')
    try {
      const opened = await openSessionCheckIn(accessToken, selectedSession.id)
      setQrData(opened)
      setRemainingSeconds(opened.remainingSeconds)
      setOnTimeRemainingSeconds(opened.onTimeRemainingSeconds)
      await loadSessions(selectedSession.id)
      setNotice('Đã mở phiên điểm danh QR/Mã. Danh sách sẽ tự động đồng bộ mỗi 4 giây.')
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể mở phiên điểm danh')
    } finally {
      setIsOpeningCheckIn(false)
    }
  }

  async function handleCloseCheckIn() {
    if (!selectedSession) return
    setIsClosingCheckIn(true)
    setError('')
    setNotice('')
    try {
      const closed = await closeSessionCheckIn(accessToken, selectedSession.id)
      setSessions((current) =>
        current.map((session) => (session.id === closed.id ? closed : session)),
      )
      setAttendanceDraft(getDraft(closed))
      setQrData(null)
      setWarningsRefreshKey((k) => k + 1)
      setNotice('Đã đóng & chốt phiên điểm danh. Các học viên chưa quét đã được đánh dấu Vắng.')
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể đóng phiên điểm danh')
    } finally {
      setIsClosingCheckIn(false)
    }
  }

  async function handleSelectStudentStatus(enrollmentId: string, nextStatus: AttendanceStatus | '') {
    if (!selectedSession) return
    if (isCheckInOpen) {
      setBusyEnrollmentId(enrollmentId)
      setError('')
      try {
        const updated = await updateSingleAttendanceRecord(
          accessToken,
          selectedSession.id,
          enrollmentId,
          nextStatus || null,
        )
        setSessions((current) =>
          current.map((session) => (session.id === updated.id ? updated : session)),
        )
        setAttendanceDraft(getDraft(updated))
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : 'Không thể cập nhật trạng thái học viên')
      } finally {
        setBusyEnrollmentId('')
      }
      return
    }
    setAttendanceDraft((current) => ({
      ...current,
      [enrollmentId]: nextStatus,
    }))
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
          {selectedSession && !isCheckInOpen && (
            <button
              className="primary-button"
              type="button"
              disabled={isOpeningCheckIn || isClosingCheckIn}
              onClick={() => void handleOpenCheckIn()}
            >
              {isOpeningCheckIn ? 'Đang mở phiên…' : 'Mở điểm danh QR/Mã'}
            </button>
          )}
          {selectedSession && isCheckInOpen && (
            <button
              className="primary-button"
              type="button"
              disabled={isClosingCheckIn}
              onClick={() => void handleCloseCheckIn()}
            >
              {isClosingCheckIn ? 'Đang chốt…' : 'Đóng & Chốt điểm danh'}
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

      {/* Active OPEN QR & Code Check-in Session Panel */}
      {isCheckInOpen && selectedSession && (
        <div className="att-qr-card" aria-label="Phiên điểm danh QR và mã đang mở">
          {qrError ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <p className="enrollments-error" role="alert" style={{ margin: 0 }}>{qrError}</p>
              <button className="secondary-button" type="button" onClick={() => void fetchActiveQr(selectedSession.id)}>
                Thử lại
              </button>
            </div>
          ) : !qrData ? (
            <p className="enrollments-message">Đang tải phiên điểm danh…</p>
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
                <span className="att-qr-badge">
                  Phiên đang mở · Đã quét {checkedInCount}/{selectedSession.records.length}
                </span>
                <p className="att-qr-label">Mã điểm danh buổi {formatSessionDate(qrData.sessionDate)}</p>
                <div className="att-qr-code-row">
                  <strong className="att-qr-digits">{formatCodeDisplay(qrData.code)}</strong>
                  <button className="secondary-button" type="button" onClick={handleCopyCode}>
                    {copiedCode ? 'Đã sao chép' : 'Sao chép mã'}
                  </button>
                </div>
                <p className="att-qr-timer">
                  {onTimeRemainingSeconds > 0 ? (
                    <>Đúng giờ còn <strong>{formatCountdown(onTimeRemainingSeconds)}</strong> · </>
                  ) : (
                    <>Đã qua mốc đúng giờ (quét lúc này tính <strong>Đi muộn</strong>) · </>
                  )}
                  Đóng phiên sau <strong>{formatCountdown(remainingSeconds)}</strong> · Tự đồng bộ mỗi 4 giây.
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
              <strong>Danh sách điểm danh ({markedInSession}/{selectedSession.records.length} đã ghi nhận)</strong>
              <span className="att-roster-sub">Có mặt: {presentInSession} · Chưa điểm danh: {unmarkedInSession}</span>
            </div>
            <div className="att-roster-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={markAllPresent}
                disabled={isCheckInOpen}
                title={isCheckInOpen ? 'Đang mở phiên QR/Mã — hãy đóng phiên trước khi đánh dấu hàng loạt' : undefined}
              >
                Đánh dấu tất cả có mặt
              </button>
              {!isCheckInOpen && unmarkedInSession > 0 && (
                <button
                  className="secondary-button"
                  type="button"
                  disabled={isClosingCheckIn || isSaving}
                  onClick={() => void handleCloseCheckIn()}
                >
                  {isClosingCheckIn ? 'Đang chốt…' : 'Chốt vắng chưa điểm danh'}
                </button>
              )}
              <button
                className="primary-button"
                type="button"
                onClick={() => void handleSaveAttendance()}
                disabled={isCheckInOpen || !hasRecords || isSaving}
                title={isCheckInOpen ? 'Đang mở phiên QR/Mã — bấm từng học viên để cập nhật đơn lẻ hoặc Đóng & Chốt phiên' : undefined}
              >
                {isSaving ? 'Đang lưu…' : isCheckInOpen ? 'Đang mở QR (tự lưu đơn lẻ)' : 'Lưu điểm danh'}
              </button>
            </div>
          </div>

          <div className="att-table-wrap">
            <table className="att-table">
              <thead>
                <tr>
                  <th style={{ width: 48 }}>#</th>
                  <th>Học viên</th>
                  <th style={{ minWidth: 470 }}>Trạng thái điểm danh</th>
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
                              disabled={busyEnrollmentId === record.enrollmentId}
                              className={`att-status-pill is-${option.tone}${currentStatus === option.value ? ' is-selected' : ''}`}
                              onClick={() => void handleSelectStudentStatus(record.enrollmentId, option.value)}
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
