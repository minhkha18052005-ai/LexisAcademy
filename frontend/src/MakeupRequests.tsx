import { useEffect, useState } from 'react'
import {
  cancelMakeupRequest,
  createMakeupRequest,
  decideMakeupRequest,
  getAssignedMakeupRequests,
  getMakeupOptions,
  getMyMakeupRequests,
  getPendingMakeupRequests,
  recordMakeupAttendance,
  type MakeupOption,
  type MakeupRequestItem,
  type MakeupRequestPage,
  type MakeupStatus,
} from './makeupRequestsApi'

type Role = 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'
type Props = { accessToken: string; role: Role }

const labels: Record<MakeupStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt · chờ học bù',
  REJECTED: 'Không được duyệt',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Đã hết hạn',
  COMPLETED: 'Đã hoàn thành',
}

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Ngày không hợp lệ'
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
  }).format(date)
}

function RequestCard({ item, isManager, isAdmin, isTeacher, busy, note, exceptionReason, onInputChange, onDecision, onCancel, onAttendance }: {
  item: MakeupRequestItem
  isManager: boolean
  isAdmin: boolean
  isTeacher: boolean
  busy: string
  note: string
  exceptionReason: string
  onInputChange: (id: string, field: 'note' | 'exceptionReason', value: string) => void
  onDecision: (item: MakeupRequestItem, decision: 'APPROVED' | 'REJECTED', note: string, exceptionReason: string) => void
  onCancel: (item: MakeupRequestItem) => void
  onAttendance: (item: MakeupRequestItem, status: 'PRESENT' | 'LATE') => void
}) {
  return (
    <li className="leave-request-card makeup-request-card">
      <div className="leave-request-details">
        <p className="enrollment-course-code">{item.sourceSession.trainingClass.code} · {formatDate(item.sourceSession.sessionDate)}</p>
        <h3>{item.sourceSession.trainingClass.course.name} — {item.sourceSession.trainingClass.name}</h3>
        <p>Học viên: <strong>{item.enrollment.student.fullName}</strong> · Người gửi: {item.requester.fullName}</p>
        <p>Buổi vắng: {item.sourceSession.topic || 'Chưa ghi nội dung'} · điểm danh gốc: {item.sourceAttendanceRecord.status}</p>
        <p>Buổi bù: {item.targetSession.trainingClass.code} · {formatDate(item.targetSession.sessionDate)} · {item.targetSession.topic || 'Chưa ghi nội dung'}</p>
        <p>Lớp nhận: {item.targetSession.trainingClass.name}{item.targetSession.trainingClass.startTime ? ` · ${item.targetSession.trainingClass.startTime}${item.targetSession.trainingClass.endTime ? `–${item.targetSession.trainingClass.endTime}` : ''}` : ''}{item.targetSession.trainingClass.roomName ? ` · ${item.targetSession.trainingClass.roomName}` : ''}</p>
        <p>Lý do: {item.reason}</p>
        <span className={`leave-request-status is-${item.status.toLowerCase()}`}>{labels[item.status]}</span>
        {item.decisionNote && <p>Phản hồi: {item.decisionNote}</p>}
        {item.exceptionReason && <p>ADMIN ngoại lệ: {item.exceptionReason}</p>}
        {item.attendance && <p>Điểm danh bù: {item.attendance.status === 'PRESENT' ? 'Có mặt' : 'Đi trễ'} · {formatDate(item.attendance.recordedAt)}</p>}
        {item.history?.length ? (
          <details>
            <summary>Lịch sử xử lý ({item.history.length})</summary>
            <ul>{item.history.map((event, index) => <li key={`${event.action}-${index}`}>{event.action} · {formatDate(event.createdAt)}{event.note ? ` · ${event.note}` : ''}</li>)}</ul>
          </details>
        ) : null}
      </div>
      {isManager && item.status === 'PENDING' && (
        <>
          <label>Ghi chú xử lý (không bắt buộc)<textarea rows={2} maxLength={500} value={note} onChange={(event) => onInputChange(item.id, 'note', event.target.value)} /></label>
          {isAdmin && <label>Ngoại lệ chính sách (chỉ ghi nếu thật sự cần; tối thiểu 8 ký tự)<textarea rows={2} maxLength={500} value={exceptionReason} onChange={(event) => onInputChange(item.id, 'exceptionReason', event.target.value)} /></label>}
          <div className="leave-request-actions">
            <button className="primary-button" type="button" disabled={busy !== ''} onClick={() => onDecision(item, 'APPROVED', note, exceptionReason)}>{busy === `approve:${item.id}` ? 'Đang duyệt…' : 'Duyệt học bù'}</button>
            <button className="secondary-button" type="button" disabled={busy !== ''} onClick={() => onDecision(item, 'REJECTED', note, exceptionReason)}>{busy === `reject:${item.id}` ? 'Đang lưu…' : 'Từ chối'}</button>
          </div>
        </>
      )}
      {!isManager && !isTeacher && item.status === 'PENDING' && (
        <button className="secondary-button" type="button" disabled={busy !== ''} onClick={() => onCancel(item)}>{busy === `cancel:${item.id}` ? 'Đang hủy…' : 'Hủy yêu cầu'}</button>
      )}
      {isTeacher && item.status === 'APPROVED' && (
        <div className="leave-request-actions">
          <button className="primary-button" type="button" disabled={busy !== ''} onClick={() => onAttendance(item, 'PRESENT')}>{busy === `attendance:${item.id}` ? 'Đang lưu…' : 'Ghi nhận có mặt'}</button>
          <button className="secondary-button" type="button" disabled={busy !== ''} onClick={() => onAttendance(item, 'LATE')}>Ghi nhận đi trễ</button>
        </div>
      )}
    </li>
  )
}

export default function MakeupRequests({ accessToken, role }: Props) {
  const [options, setOptions] = useState<MakeupOption[]>([])
  const [requests, setRequests] = useState<MakeupRequestItem[]>([])
  const [pending, setPending] = useState<MakeupRequestPage | null>(null)
  const [reasonByKey, setReasonByKey] = useState<Record<string, string>>({})
  const [decisionInputs, setDecisionInputs] = useState<Record<string, { note: string; exceptionReason: string }>>({})
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState('')
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const isManager = role === 'ADMIN' || role === 'TRAINING_STAFF'
  const isTeacher = role === 'TEACHER'
  const requestKey = `${role}:${accessToken}:${page}:${refreshKey}`
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true
    const load = isManager
      ? getPendingMakeupRequests(accessToken, page)
      : isTeacher
        ? getAssignedMakeupRequests(accessToken)
        : Promise.all([getMakeupOptions(accessToken), getMyMakeupRequests(accessToken)])
          .then(([available, mine]) => ({ available, mine }))
    void load.then((result) => {
      if (!active) return
      if (isManager) setPending(result as MakeupRequestPage)
      else if (isTeacher) setRequests(result as MakeupRequestItem[])
      else {
        const learner = result as { available: MakeupOption[]; mine: MakeupRequestItem[] }
        setOptions(learner.available)
        setRequests(learner.mine)
      }
      setError('')
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải thông tin học bù.')
    }).finally(() => { if (active) setLoadedKey(requestKey) })
    return () => { active = false }
  }, [accessToken, isManager, isTeacher, page, refreshKey, requestKey])

  function refresh() {
    setError('')
    setRefreshKey((value) => value + 1)
  }

  async function submit(option: MakeupOption) {
    const key = `${option.enrollmentId}:${option.source.sessionId}:${option.target.sessionId}`
    const reason = reasonByKey[key]?.trim() ?? ''
    setBusy(`create:${key}`)
    setError('')
    setNotice('')
    try {
      await createMakeupRequest(accessToken, {
        enrollmentId: option.enrollmentId,
        sourceSessionId: option.source.sessionId,
        targetSessionId: option.target.sessionId,
        reason,
      })
      setNotice('Đã gửi yêu cầu. Điểm danh buổi vắng ban đầu vẫn được giữ nguyên.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể gửi yêu cầu học bù.')
    } finally { setBusy('') }
  }

  async function cancel(item: MakeupRequestItem) {
    setBusy(`cancel:${item.id}`)
    setError('')
    setNotice('')
    try {
      await cancelMakeupRequest(accessToken, item.id)
      setNotice('Đã hủy yêu cầu học bù đang chờ.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể hủy yêu cầu học bù.')
    } finally { setBusy('') }
  }

  async function decide(item: MakeupRequestItem, decision: 'APPROVED' | 'REJECTED', note: string, exceptionReason: string) {
    setBusy(`${decision === 'APPROVED' ? 'approve' : 'reject'}:${item.id}`)
    setError('')
    setNotice('')
    try {
      await decideMakeupRequest(accessToken, item.id, {
        decision,
        ...(note.trim() && { decisionNote: note.trim() }),
        ...(role === 'ADMIN' && exceptionReason.trim() && { exceptionReason: exceptionReason.trim() }),
      })
      setNotice(decision === 'APPROVED' ? 'Đã duyệt và thêm buổi học bù vào lịch.' : 'Đã từ chối yêu cầu học bù.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể xử lý yêu cầu học bù.')
    } finally { setBusy('') }
  }

  async function markAttendance(item: MakeupRequestItem, status: 'PRESENT' | 'LATE') {
    setBusy(`attendance:${item.id}`)
    setError('')
    setNotice('')
    try {
      await recordMakeupAttendance(accessToken, item.id, status)
      setNotice('Đã lưu điểm danh riêng của buổi học bù; điểm danh buổi vắng không bị thay đổi.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể lưu điểm danh học bù.')
    } finally { setBusy('') }
  }

  const list = isManager ? pending?.items ?? [] : requests
  const heading = role === 'ADMIN' ? 'Quản lý học bù' : role === 'TRAINING_STAFF' ? 'Duyệt yêu cầu học bù' : role === 'TEACHER' ? 'Điểm danh buổi học bù' : role === 'PARENT' ? 'Học bù cho con' : 'Đăng ký học bù'

  return (
    <section className="enrollments-panel leave-requests-page makeup-requests-page" aria-label="Quản lý học bù">
      <div className="enrollments-heading">
        <div><p className="eyebrow">{isManager ? 'QUẢN LÝ ĐÀO TẠO' : isTeacher ? 'GIẢNG DẠY' : role === 'PARENT' ? 'GIA ĐÌNH' : 'HỌC TẬP'}</p><h2>{heading}</h2></div>
        <div className="action-center-heading-actions">
          {isManager && <span className="enrollment-count">{loading ? '…' : pending?.total ?? 0}</span>}
          <button className="secondary-button attendance-export-button" type="button" disabled={loading} onClick={refresh}>{loading ? 'Đang tải…' : 'Làm mới'}</button>
        </div>
      </div>
      <p className="action-center-note">Ưu tiên buổi học bù cùng lớp. Lớp khác chỉ được đề xuất khi cùng khóa học, cùng nội dung bài và cùng thời lượng; hệ thống kiểm tra sức chứa và lịch. Buổi vắng gốc không bị sửa.</p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="enrollments-notice" role="status">{notice}</p>}
      {loading && <p className="enrollments-message" role="status">Đang tải yêu cầu học bù…</p>}

      {!loading && !isManager && !isTeacher && (
        <section className="leave-request-section" aria-labelledby="makeup-options-heading">
          <div className="enrollments-heading"><div><p className="eyebrow">CÁC BUỔI ĐỦ ĐIỀU KIỆN</p><h3 id="makeup-options-heading">Chọn buổi vắng và buổi học bù</h3></div><span className="enrollment-count">{options.length}</span></div>
          {options.length ? <ul className="leave-request-list">
            {options.map((option) => {
              const key = `${option.enrollmentId}:${option.source.sessionId}:${option.target.sessionId}`
              return <li className="leave-request-card" key={key}>
                <div className="leave-request-details">
                  <p className="enrollment-course-code">{option.source.trainingClass.code} · Buổi vắng {formatDate(option.source.sessionDate)}</p>
                  <h3>{option.source.trainingClass.course.name} — {option.source.trainingClass.name}</h3>
                  {role === 'PARENT' && <p>Học viên: <strong>{option.student.fullName}</strong></p>}
                  <p>Nội dung: {option.source.topic} · {option.source.excused ? 'Nghỉ có phép' : 'Vắng'}</p>
                  {option.source.leaveApproved && <p>Đơn xin nghỉ đã được duyệt.</p>}
                  <p>Học bù: {option.target.trainingClass.code} — {option.target.trainingClass.name} · {formatDate(option.target.sessionDate)}</p>
                  <p>{option.target.topic}{option.target.trainingClass.startTime ? ` · ${option.target.trainingClass.startTime}${option.target.trainingClass.endTime ? `–${option.target.trainingClass.endTime}` : ''}` : ''}{option.target.trainingClass.roomName ? ` · ${option.target.trainingClass.roomName}` : ''}</p>
                </div>
                <label>Lý do học bù<textarea rows={2} maxLength={500} value={reasonByKey[key] ?? ''} onChange={(event) => setReasonByKey((current) => ({ ...current, [key]: event.target.value }))} placeholder="Nhập lý do ngắn gọn (3–500 ký tự)" /></label>
                <button className="primary-button" type="button" disabled={busy !== '' || (reasonByKey[key]?.trim().length ?? 0) < 3} onClick={() => void submit(option)}>{busy === `create:${key}` ? 'Đang gửi…' : 'Gửi yêu cầu học bù'}</button>
              </li>
            })}
          </ul> : <p className="enrollments-message">Không có buổi vắng nào đủ điều kiện hoặc chưa có buổi học nhận phù hợp. Hạn mức mặc định là 2 lượt trong 30 ngày.</p>}
        </section>
      )}

      {!loading && (
        <section className="leave-request-section" aria-labelledby="makeup-history-heading">
          <div className="enrollments-heading"><div><p className="eyebrow">{isManager ? 'HÀNG ĐỢI' : isTeacher ? 'LỊCH ĐƯỢC PHÂN CÔNG' : 'LỊCH SỬ'}</p><h3 id="makeup-history-heading">{isManager ? 'Yêu cầu chờ xử lý' : isTeacher ? 'Buổi học bù đã duyệt' : 'Yêu cầu đã gửi'}</h3></div><span className="enrollment-count">{isManager ? pending?.total ?? 0 : list.length}</span></div>
          {list.length ? <ul className="leave-request-list">{list.map((item) => <RequestCard
            key={item.id}
            item={item}
            isManager={isManager}
            isAdmin={role === 'ADMIN'}
            isTeacher={isTeacher}
            busy={busy}
            note={decisionInputs[item.id]?.note ?? ''}
            exceptionReason={decisionInputs[item.id]?.exceptionReason ?? ''}
            onInputChange={(id, field, value) => setDecisionInputs((current) => ({ ...current, [id]: { ...(current[id] ?? { note: '', exceptionReason: '' }), [field]: value } }))}
            onDecision={(selected, decision, note, exceptionReason) => void decide(selected, decision, note, exceptionReason)}
            onCancel={(selected) => void cancel(selected)}
            onAttendance={(selected, status) => void markAttendance(selected, status)}
          />)}</ul> : <p className="enrollments-message">{isManager ? 'Hiện không có yêu cầu học bù chờ duyệt.' : isTeacher ? 'Chưa có buổi học bù nào được duyệt thuộc lớp bạn phụ trách.' : 'Bạn chưa gửi yêu cầu học bù nào.'}</p>}
          {isManager && pending && pending.totalPages > 1 && <div className="leave-request-pagination"><button className="secondary-button" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Trước</button><span>Trang {pending.page}/{pending.totalPages}</span><button className="secondary-button" type="button" disabled={page >= pending.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Sau</button></div>}
        </section>
      )}
    </section>
  )
}
