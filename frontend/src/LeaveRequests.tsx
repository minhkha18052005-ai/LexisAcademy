import { useEffect, useState } from 'react'
import {
  createLeaveRequest,
  decideLeaveRequest,
  deleteLeaveRequest,
  getAvailableLeaveSessions,
  getMyLeaveRequests,
  getPendingLeaveRequests,
  type LeaveRequestItem,
  type LeaveRequestPage,
  type LeaveSessionOption,
} from './leaveRequestsApi'

type Role = 'STUDENT' | 'PARENT' | 'TRAINING_STAFF'
type Props = { accessToken: string; role: Role }

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Ngày không hợp lệ'
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

const statusLabel = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt · nghỉ có phép',
  REJECTED: 'Không được duyệt',
} as const

function RequestDetails({ item, showRequester = false }: { item: LeaveRequestItem; showRequester?: boolean }) {
  return (
    <div className="leave-request-details">
      <p className="enrollment-course-code">{item.session.trainingClass.code} · {formatDate(item.session.sessionDate)}</p>
      <h3>{item.session.trainingClass.course.name} — {item.session.trainingClass.name}</h3>
      {showRequester && <p>Học viên: <strong>{item.enrollment.student.fullName}</strong> · Người gửi: {item.requester.fullName}</p>}
      <p>Lý do: {item.reason}</p>
      {item.session.topic && <p>Buổi học: {item.session.topic}</p>}
      <span className={`leave-request-status is-${item.status.toLowerCase()}`}>{statusLabel[item.status]}</span>
      {item.decisionNote && <p>Phản hồi: {item.decisionNote}</p>}
    </div>
  )
}

export default function LeaveRequests({ accessToken, role }: Props) {
  const [sessions, setSessions] = useState<LeaveSessionOption[]>([])
  const [requests, setRequests] = useState<LeaveRequestItem[]>([])
  const [pending, setPending] = useState<LeaveRequestPage | null>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    const load = role === 'TRAINING_STAFF'
      ? getPendingLeaveRequests(accessToken, page)
      : Promise.all([
        getAvailableLeaveSessions(accessToken),
        getMyLeaveRequests(accessToken),
      ]).then(([available, history]) => ({ available, history }))

    void load.then((result) => {
      if (!active) return
      if (role === 'TRAINING_STAFF') setPending(result as LeaveRequestPage)
      else {
        const learnerData = result as { available: LeaveSessionOption[]; history: LeaveRequestItem[] }
        setSessions(learnerData.available)
        setRequests(learnerData.history)
      }
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải đơn nghỉ học.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [accessToken, page, refreshKey, role])

  function refresh() {
    setError('')
    setLoading(true)
    setRefreshKey((current) => current + 1)
  }

  async function submit(session: LeaveSessionOption) {
    const key = `${session.sessionId}:${session.enrollmentId}`
    const reason = reasons[key]?.trim() ?? ''
    setError('')
    setNotice('')
    setBusy(`create:${key}`)
    try {
      await createLeaveRequest(accessToken, {
        sessionId: session.sessionId,
        enrollmentId: session.enrollmentId,
        reason,
      })
      setReasons((current) => ({ ...current, [key]: '' }))
      setNotice('Đã gửi đơn xin nghỉ. Bạn có thể theo dõi trạng thái trong lịch sử đơn.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể gửi đơn xin nghỉ học.')
    } finally {
      setBusy('')
    }
  }

  async function decide(item: LeaveRequestItem, decision: 'APPROVED' | 'REJECTED') {
    setError('')
    setNotice('')
    setBusy(`${decision}:${item.id}`)
    try {
      await decideLeaveRequest(accessToken, item.id, decision, decisionNotes[item.id])
      setNotice(decision === 'APPROVED'
        ? 'Đã duyệt đơn và ghi nhận học viên nghỉ có phép cho buổi học này.'
        : 'Đã từ chối đơn xin nghỉ học.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể xử lý đơn xin nghỉ học.')
    } finally {
      setBusy('')
    }
  }

  const isStaff = role === 'TRAINING_STAFF'
  const visibleRequests = isStaff ? pending?.items ?? [] : requests

  return (
    <section className="enrollments-panel leave-requests-page" aria-label="Quản lý đơn xin nghỉ học">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">{isStaff ? 'QUẢN LÝ ĐÀO TẠO' : role === 'PARENT' ? 'GIA ĐÌNH' : 'HỌC TẬP'}</p>
          <h2>{isStaff ? 'Đơn xin nghỉ đang chờ' : role === 'PARENT' ? 'Xin nghỉ cho con' : 'Xin nghỉ học'}</h2>
        </div>
        <div className="action-center-heading-actions">
          {isStaff && <span className="enrollment-count">{loading ? '…' : pending?.total ?? 0}</span>}
          <button
            className="secondary-button attendance-export-button"
            type="button"
            disabled={loading}
            onClick={refresh}
          >
            {loading ? 'Đang tải…' : 'Làm mới'}
          </button>
        </div>
      </div>

      <p className="action-center-note">
        {isStaff
          ? 'Khi duyệt, hệ thống ghi trạng thái vắng có phép cho đúng buổi; đơn và người duyệt được giữ trong lịch sử.'
          : 'Chỉ các buổi học thực tế đã được tạo trong lịch mới xuất hiện. Đơn đã gửi được giữ lại để tránh gửi trùng.'}
      </p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="enrollments-notice" role="status">{notice}</p>}
      {loading && <p className="enrollments-message" role="status">Đang tải thông tin đơn nghỉ…</p>}

      {!loading && !isStaff && (
        <section className="leave-request-section" aria-labelledby="leave-sessions-heading">
          <div className="enrollments-heading">
            <div><p className="eyebrow">BUỔI HỌC THỰC TẾ</p><h3 id="leave-sessions-heading">Có thể gửi đơn nghỉ</h3></div>
            <span className="enrollment-count">{sessions.length}</span>
          </div>
          {sessions.length ? (
            <ul className="leave-request-list">
              {sessions.map((session) => {
                const key = `${session.sessionId}:${session.enrollmentId}`
                return (
                  <li className="leave-request-card" key={key}>
                    <div className="leave-request-details">
                      <p className="enrollment-course-code">{session.trainingClass.code} · {formatDate(session.sessionDate)}</p>
                      <h3>{session.trainingClass.course.name} — {session.trainingClass.name}</h3>
                      {role === 'PARENT' && <p>Học viên: <strong>{session.student.fullName}</strong></p>}
                      {session.topic && <p>Buổi học: {session.topic}</p>}
                      {(session.trainingClass.startTime || session.trainingClass.roomName) && (
                        <p>{session.trainingClass.startTime && `${session.trainingClass.startTime}${session.trainingClass.endTime ? `–${session.trainingClass.endTime}` : ''}`}{session.trainingClass.roomName && ` · ${session.trainingClass.roomName}`}</p>
                      )}
                    </div>
                    <label>
                      Lý do nghỉ
                      <textarea
                        value={reasons[key] ?? ''}
                        maxLength={500}
                        rows={3}
                        onChange={(event) => setReasons((current) => ({ ...current, [key]: event.target.value }))}
                        placeholder="Nhập lý do ngắn gọn (3–500 ký tự)"
                      />
                    </label>
                    <button
                      className="primary-button"
                      type="button"
                      disabled={(busy !== '' && busy !== `create:${key}`) || (reasons[key]?.trim().length ?? 0) < 3}
                      onClick={() => void submit(session)}
                    >
                      {busy === `create:${key}` ? 'Đang gửi…' : 'Gửi đơn xin nghỉ'}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="enrollments-message">Hiện không có buổi học thực tế sắp tới đủ điều kiện gửi đơn nghỉ.</p>
          )}
        </section>
      )}

      {!loading && (
        <section className="leave-request-section" aria-labelledby="leave-history-heading">
          <div className="enrollments-heading">
            <div><p className="eyebrow">LỊCH SỬ</p><h3 id="leave-history-heading">{isStaff ? 'Yêu cầu cần xử lý' : 'Đơn đã gửi'}</h3></div>
            {isStaff && <span className="enrollment-count">{pending?.total ?? 0}</span>}
          </div>
          {visibleRequests.length ? (
            <ul className="leave-request-list">
              {visibleRequests.map((item) => (
                <li className="leave-request-card" key={item.id}>
                  <RequestDetails item={item} showRequester={isStaff} />
                  {!isStaff && item.status === 'PENDING' && (
                    <div className="leave-request-actions">
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={busy !== ''}
                        style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                        onClick={() => {
                          if (!window.confirm('Xóa đơn xin nghỉ đang chờ duyệt này?')) return
                          setBusy(`DELETE:${item.id}`)
                          setError('')
                          setNotice('')
                          void deleteLeaveRequest(accessToken, item.id)
                            .then(() => {
                              setNotice('Đã xóa đơn xin nghỉ học.')
                              setRefreshKey((current) => current + 1)
                            })
                            .catch((caught: unknown) => {
                              setError(caught instanceof Error ? caught.message : 'Không thể xóa đơn xin nghỉ')
                            })
                            .finally(() => setBusy(''))
                        }}
                      >
                        {busy === `DELETE:${item.id}` ? 'Đang xóa…' : 'Xóa đơn'}
                      </button>
                    </div>
                  )}
                  {isStaff && item.status === 'PENDING' && (
                    <>
                      <label>
                        Ghi chú xử lý (không bắt buộc)
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={decisionNotes[item.id] ?? ''}
                          onChange={(event) => setDecisionNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                        />
                      </label>
                      <div className="leave-request-actions">
                        <button className="primary-button" type="button" disabled={busy !== ''} onClick={() => void decide(item, 'APPROVED')}>
                          {busy === `APPROVED:${item.id}` ? 'Đang lưu…' : 'Duyệt · ghi nhận có phép'}
                        </button>
                        <button className="secondary-button" type="button" disabled={busy !== ''} onClick={() => void decide(item, 'REJECTED')}>
                          {busy === `REJECTED:${item.id}` ? 'Đang lưu…' : 'Từ chối'}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="enrollments-message">{isStaff ? 'Hiện không có đơn nghỉ nào đang chờ.' : 'Bạn chưa gửi đơn xin nghỉ nào.'}</p>
          )}
          {isStaff && (pending?.totalPages ?? 0) > 1 && (
            <nav className="leave-request-pagination" aria-label="Phân trang đơn nghỉ">
              <button className="secondary-button" type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Trước</button>
              <span>Trang {pending?.page}/{pending?.totalPages}</span>
              <button className="secondary-button" type="button" disabled={page >= (pending?.totalPages ?? 1)} onClick={() => setPage((current) => current + 1)}>Sau</button>
            </nav>
          )}
        </section>
      )}
    </section>
  )
}
