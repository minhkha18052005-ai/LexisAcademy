import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  createSessionChangeRequest,
  getClassSessionsForCalendar,
  getMySessionChangeRequests,
  type ManagedClassSession,
  type SessionChangeRequest,
  type SessionChangeRequestType,
} from './trainingClasses'

const requestLabels: Record<SessionChangeRequestType, string> = {
  RESCHEDULE: 'Đề xuất đổi lịch',
  CANCEL: 'Đề nghị hủy buổi',
  TEACHER_ABSENCE: 'Báo vắng giáo viên',
}

const requestStatusLabels = {
  PENDING: 'Đang chờ trung tâm',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
} as const

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateAfter(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return dayKey(date)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${value.slice(0, 10)}T00:00:00.000Z`))
}

function formatTime(value: string | null | undefined, fallback: string | null) {
  if (!value) return fallback ?? 'Chưa có giờ'
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value))
}

function sessionTime(session: ManagedClassSession) {
  return `${formatTime(session.startsAt, session.trainingClass.startTime)} – ${formatTime(session.endsAt, session.trainingClass.endTime)}`
}

export default function TeacherSessionRequests({ accessToken }: { accessToken: string }) {
  const [sessions, setSessions] = useState<ManagedClassSession[]>([])
  const [requests, setRequests] = useState<SessionChangeRequest[]>([])
  const [selectedSessionId, setSelectedSessionId] = useState('')
  const [type, setType] = useState<SessionChangeRequestType>('TEACHER_ABSENCE')
  const [reason, setReason] = useState('')
  const [proposedDate, setProposedDate] = useState(dateAfter(1))
  const [proposedStartTime, setProposedStartTime] = useState('')
  const [proposedEndTime, setProposedEndTime] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    const [sessionRows, requestRows] = await Promise.all([
      getClassSessionsForCalendar(accessToken, { from: dateAfter(-14), to: dateAfter(62) }),
      getMySessionChangeRequests(accessToken),
    ])
    setSessions(sessionRows)
    setRequests(requestRows)
    setSelectedSessionId((current) => sessionRows.some(({ id }) => id === current)
      ? current
      : sessionRows.find(({ status }) => status !== 'CANCELLED' && status !== 'COMPLETED')?.id ?? '')
    setError('')
  }, [accessToken])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(load).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải lịch buổi học')
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => { active = false }
  }, [load])

  const selectedSession = useMemo(
    () => sessions.find(({ id }) => id === selectedSessionId) ?? null,
    [sessions, selectedSessionId],
  )
  const actionableSessions = sessions.filter(({ status }) => status !== 'CANCELLED' && status !== 'COMPLETED')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedSession) return
    setIsSubmitting(true)
    setError('')
    setNotice('')
    try {
      await createSessionChangeRequest(accessToken, selectedSession.id, {
        type,
        reason: reason.trim(),
        ...(type === 'RESCHEDULE' ? { proposedDate, proposedStartTime, proposedEndTime } : {}),
      })
      setReason('')
      setNotice('Đã gửi đề xuất cho trung tâm.')
      const requestRows = await getMySessionChangeRequests(accessToken)
      setRequests(requestRows)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể gửi đề xuất')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="teacher-session-requests" aria-labelledby="teacher-session-requests-heading">
      <header className="session-operations-heading">
        <div>
          <p className="eyebrow">GIẢNG DẠY</p>
          <h2 id="teacher-session-requests-heading">Đề xuất lịch buổi học</h2>
          <p>Xem các buổi được phân công, báo vắng hoặc đề xuất thay đổi để trung tâm xử lý.</p>
        </div>
        <button className="secondary-button" type="button" disabled={isLoading} onClick={() => {
          setIsLoading(true)
          load().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Không thể tải lịch buổi học'))
            .finally(() => setIsLoading(false))
        }}>Tải lại</button>
      </header>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      <section className="session-operations-panel" aria-labelledby="teacher-request-create-heading">
        <h3 id="teacher-request-create-heading">Gửi đề xuất</h3>
        {isLoading ? <p className="enrollments-message" role="status">Đang tải lịch giảng dạy…</p> : actionableSessions.length === 0 ? (
          <p className="enrollments-message">Chưa có buổi học được phân công có thể gửi đề xuất.</p>
        ) : (
          <form className="session-operations-form" onSubmit={(event) => void submit(event)}>
            <label>Buổi học
              <select value={selectedSessionId} onChange={(event) => setSelectedSessionId(event.target.value)} required>
                {actionableSessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.trainingClass.code} · {formatDate(session.sessionDate)} · {sessionTime(session)}
                  </option>
                ))}
              </select>
            </label>
            <label>Loại đề xuất
              <select value={type} onChange={(event) => setType(event.target.value as SessionChangeRequestType)}>
                <option value="TEACHER_ABSENCE">Báo vắng giáo viên (đề nghị hoãn)</option>
                <option value="RESCHEDULE">Đề xuất ngày giờ mới</option>
                <option value="CANCEL">Đề nghị hủy buổi</option>
              </select>
            </label>
            {type === 'RESCHEDULE' && <>
              <label>Ngày đề xuất<input type="date" value={proposedDate} onChange={(event) => setProposedDate(event.target.value)} required /></label>
              <label>Giờ bắt đầu<input type="time" value={proposedStartTime} onChange={(event) => setProposedStartTime(event.target.value)} required /></label>
              <label>Giờ kết thúc<input type="time" value={proposedEndTime} onChange={(event) => setProposedEndTime(event.target.value)} required /></label>
            </>}
            <label className="session-operations-form-wide">Lý do (ít nhất 10 ký tự)
              <textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={10} maxLength={500} rows={3} required />
            </label>
            {selectedSession && <p className="session-operations-context session-operations-form-wide">
              {selectedSession.trainingClass.name} · {formatDate(selectedSession.sessionDate)} · {sessionTime(selectedSession)}
            </p>}
            <button className="primary-button" type="submit" disabled={isSubmitting || reason.trim().length < 10}>
              {isSubmitting ? 'Đang gửi…' : 'Gửi trung tâm'}
            </button>
          </form>
        )}
      </section>

      <section className="session-operations-panel" aria-labelledby="teacher-request-history-heading">
        <div className="session-operations-subheading"><h3 id="teacher-request-history-heading">Đề xuất đã gửi</h3><span className="enrollment-count">{requests.length}</span></div>
        {requests.length === 0 ? <p className="enrollments-message">Bạn chưa gửi đề xuất nào.</p> : (
          <ul className="teacher-session-request-history">
            {requests.map((request) => (
              <li key={request.id}>
                <div className="session-operations-subheading">
                  <strong>{requestLabels[request.type]} · {request.session.trainingClass.code}</strong>
                  <span className={`leave-request-status${request.status === 'APPROVED' ? ' is-approved' : request.status === 'REJECTED' ? ' is-rejected' : ''}`}>
                    {requestStatusLabels[request.status]}
                  </span>
                </div>
                <p>{request.session.trainingClass.name} · {formatDate(request.session.sessionDate)} · {request.reason}</p>
                {request.proposedDate && <p>Đề xuất: {formatDate(request.proposedDate)} · {request.proposedStartTime}–{request.proposedEndTime}</p>}
                {request.decisionNote && <p>Phản hồi trung tâm: {request.decisionNote}</p>}
                <small>Gửi lúc {new Date(request.createdAt).toLocaleString('vi-VN')}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}
