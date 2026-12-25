import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  createManagedClassSession,
  decideSessionChangeRequest,
  deleteManagedClassSession,
  getActiveTeachers,
  getClassSessionHistory,
  getClassSessionsForCalendar,
  getManagedRooms,
  getManagedTrainingClassesForCalendar,
  getPendingSessionChangeRequests,
  updateManagedClassSession,
  type ClassSessionStatus,
  type ClassSessionType,
  type ManagedClassSession,
  type ManagedTrainingClass,
  type RoomOption,
  type SessionChangeRequest,
  type TeacherOption,
} from './trainingClasses'

const statusLabels: Record<ClassSessionStatus, string> = {
  SCHEDULED: 'Đã lên lịch',
  RESCHEDULED: 'Đã đổi lịch',
  POSTPONED: 'Đang hoãn',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Đã hoàn thành',
}

const requestTypeLabels = {
  RESCHEDULE: 'Đề xuất đổi lịch',
  CANCEL: 'Đề nghị hủy buổi',
  TEACHER_ABSENCE: 'Báo vắng giáo viên',
} as const

function todayKey() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function addDays(key: string, days: number) {
  const date = new Date(`${key}T12:00:00`)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function timeOf(value: string | null | undefined) {
  if (!value) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value))
}

function dateOf(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${value.slice(0, 10)}T00:00:00.000Z`))
}

function timeDraft(session: ManagedClassSession) {
  return {
    sessionDate: session.sessionDate.slice(0, 10),
    startTime: timeOf(session.startsAt) || session.trainingClass.startTime || '',
    endTime: timeOf(session.endsAt) || session.trainingClass.endTime || '',
    topic: session.topic ?? '',
    status: session.status,
    sessionType: session.sessionType,
    teacherId: session.teacher?.id ?? '',
    roomId: session.room?.id ?? '',
    reason: '',
  }
}

export default function SessionOperations({
  accessToken,
  role,
}: {
  accessToken: string
  role: 'ADMIN' | 'TRAINING_STAFF'
}) {
  const [sessions, setSessions] = useState<ManagedClassSession[]>([])
  const [classes, setClasses] = useState<ManagedTrainingClass[]>([])
  const [teachers, setTeachers] = useState<TeacherOption[]>([])
  const [rooms, setRooms] = useState<RoomOption[]>([])
  const [requests, setRequests] = useState<SessionChangeRequest[]>([])
  const [selectedSessionId, setSelectedSessionId] = useState('')
  const [drafts, setDrafts] = useState<Record<string, ReturnType<typeof timeDraft>>>({})
  const [history, setHistory] = useState<Record<string, Awaited<ReturnType<typeof getClassSessionHistory>>>>({})
  const [createClassId, setCreateClassId] = useState('')
  const [createDate, setCreateDate] = useState(todayKey())
  const [createStartTime, setCreateStartTime] = useState('')
  const [createEndTime, setCreateEndTime] = useState('')
  const [createTopic, setCreateTopic] = useState('')
  const [createType, setCreateType] = useState<ClassSessionType>('REGULAR')
  const [createTeacherId, setCreateTeacherId] = useState('')
  const [createRoomId, setCreateRoomId] = useState('')
  const [requestNotes, setRequestNotes] = useState<Record<string, string>>({})
  const [from, setFrom] = useState(addDays(todayKey(), -14))
  const [to, setTo] = useState(addDays(todayKey(), 47))
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const load = useCallback(async () => {
    const [sessionRows, classRows, teacherRows, roomRows, pending] = await Promise.all([
      getClassSessionsForCalendar(accessToken, { from, to }, true),
      getManagedTrainingClassesForCalendar(accessToken),
      getActiveTeachers(accessToken),
      getManagedRooms(accessToken),
      getPendingSessionChangeRequests(accessToken),
    ])
    setSessions(sessionRows)
    setClasses(classRows)
    setTeachers(teacherRows)
    setRooms(roomRows)
    setRequests(pending)
    setSelectedSessionId((current) => sessionRows.some(({ id }) => id === current)
      ? current
      : sessionRows[0]?.id ?? '')
    setError('')
  }, [accessToken, from, to])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(load).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải lịch buổi học')
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => { active = false }
  }, [load, refreshKey])

  const selectedSession = useMemo(
    () => sessions.find(({ id }) => id === selectedSessionId) ?? null,
    [selectedSessionId, sessions],
  )

  const draft = selectedSession
    ? drafts[selectedSession.id] ?? timeDraft(selectedSession)
    : null

  function updateDraft(update: Partial<ReturnType<typeof timeDraft>>) {
    if (!selectedSession) return
    setDrafts((current) => ({
      ...current,
      [selectedSession.id]: {
        ...timeDraft(selectedSession),
        ...current[selectedSession.id],
        ...update,
      },
    }))
  }

  async function refresh() {
    setIsLoading(true)
    setRefreshKey((value) => value + 1)
  }

  function updateRange(nextFrom: string, nextTo: string) {
    setIsLoading(true)
    setFrom(nextFrom)
    setTo(nextTo)
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!createClassId) return
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      const created = await createManagedClassSession(accessToken, {
        trainingClassId: createClassId,
        sessionDate: createDate,
        startTime: createStartTime || undefined,
        endTime: createEndTime || undefined,
        topic: createTopic.trim() || undefined,
        sessionType: createType,
        ...(createTeacherId && { teacherId: createTeacherId }),
        ...(createRoomId && { roomId: createRoomId }),
      })
      setNotice('Đã lên lịch buổi học thực tế.')
      setSelectedSessionId(created.id)
      setCreateTopic('')
      setCreateTeacherId('')
      setCreateRoomId('')
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể lên lịch buổi học')
    } finally {
      setIsSaving(false)
    }
  }

  async function submitUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedSession || !draft) return
    setIsSaving(true)
    setError('')
    setNotice('')
    const adjustment = role === 'ADMIN' && selectedSession.status === 'COMPLETED'
    try {
      await updateManagedClassSession(accessToken, selectedSession.id, {
        reason: draft.reason,
        sessionDate: draft.sessionDate,
        startTime: draft.startTime || undefined,
        endTime: draft.endTime || undefined,
        topic: draft.topic,
        status: draft.status,
        sessionType: draft.sessionType,
        teacherId: draft.teacherId || null,
        roomId: draft.roomId || null,
      }, adjustment)
      setDrafts((current) => {
        const next = { ...current }
        delete next[selectedSession.id]
        return next
      })
      setNotice(adjustment ? 'Đã lưu điều chỉnh có ghi lịch sử.' : 'Đã cập nhật buổi học và lưu lịch sử thay đổi.')
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể cập nhật buổi học')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDecision(id: string, decision: 'APPROVED' | 'REJECTED') {
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      await decideSessionChangeRequest(accessToken, id, {
        decision,
        decisionNote: requestNotes[id]?.trim() || undefined,
      })
      setNotice(decision === 'APPROVED' ? 'Đã duyệt đề xuất và áp dụng thay đổi.' : 'Đã từ chối đề xuất.')
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể xử lý đề xuất')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDeleteSession() {
    if (!selectedSession) return
    if (!window.confirm(`Xóa buổi học ngày ${dateOf(selectedSession.sessionDate)} của lớp ${selectedSession.trainingClass.code}?`)) return
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      await deleteManagedClassSession(accessToken, selectedSession.id)
      setNotice('Đã xóa buổi học.')
      setSelectedSessionId('')
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể xóa buổi học')
    } finally {
      setIsSaving(false)
    }
  }

  async function toggleHistory(sessionId: string) {
    if (history[sessionId]) {
      setHistory((current) => { const next = { ...current }; delete next[sessionId]; return next })
      return
    }
    try {
      const rows = await getClassSessionHistory(accessToken, sessionId)
      setHistory((current) => ({ ...current, [sessionId]: rows }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể tải lịch sử')
    }
  }

  return (
    <section className="session-operations" aria-labelledby="session-operations-heading">
      <header className="session-operations-heading">
        <div>
          <p className="eyebrow">VẬN HÀNH ĐÀO TẠO</p>
          <h2 id="session-operations-heading">Điều hành buổi học</h2>
          <p>Quản lý từng buổi thực tế; lịch lặp của lớp vẫn được giữ riêng.</p>
        </div>
        <button className="secondary-button" type="button" onClick={() => void refresh()} disabled={isLoading || isSaving}>Tải lại</button>
      </header>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      <div className="session-operations-range">
        <label>Từ ngày<input type="date" value={from} onChange={(event) => updateRange(event.target.value, to)} /></label>
        <label>Đến ngày<input type="date" value={to} onChange={(event) => updateRange(from, event.target.value)} /></label>
      </div>

      <section className="session-operations-panel" aria-labelledby="session-create-heading">
        <h3 id="session-create-heading">Lên lịch buổi học</h3>
        <form className="session-operations-form" onSubmit={(event) => void submitCreate(event)}>
          <label>Lớp học
            <select value={createClassId} onChange={(event) => {
              const nextId = event.target.value
              const trainingClass = classes.find(({ id }) => id === nextId)
              setCreateClassId(nextId)
              setCreateStartTime(trainingClass?.startTime ?? '')
              setCreateEndTime(trainingClass?.endTime ?? '')
            }} required>
              <option value="">Chọn lớp</option>
              {classes.filter(({ status }) => status !== 'CANCELLED' && status !== 'COMPLETED').map((item) => (
                <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
              ))}
            </select>
          </label>
          <label>Loại buổi
            <select value={createType} onChange={(event) => setCreateType(event.target.value as ClassSessionType)}>
              <option value="REGULAR">Buổi theo lịch tuần</option>
              <option value="SUPPLEMENTAL">Buổi bổ sung</option>
            </select>
          </label>
          <label>Ngày học<input type="date" value={createDate} onChange={(event) => setCreateDate(event.target.value)} required /></label>
          <label>Giờ bắt đầu<input type="time" value={createStartTime} onChange={(event) => setCreateStartTime(event.target.value)} required /></label>
          <label>Giờ kết thúc<input type="time" value={createEndTime} onChange={(event) => setCreateEndTime(event.target.value)} required /></label>
          <label>Giáo viên
            <select value={createTeacherId} onChange={(event) => setCreateTeacherId(event.target.value)}>
              <option value="">Theo phân công lớp</option>
              {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
            </select>
          </label>
          <label>Phòng học
            <select value={createRoomId} onChange={(event) => setCreateRoomId(event.target.value)}>
              <option value="">Theo phòng của lớp</option>
              {rooms.filter(({ isActive }) => isActive).map((room) => <option key={room.id} value={room.id}>{room.code} · {room.name}</option>)}
            </select>
          </label>
          <label className="session-operations-form-wide">Nội dung buổi học<input value={createTopic} onChange={(event) => setCreateTopic(event.target.value)} maxLength={120} placeholder="Ví dụ: Unit 3 – Daily routines" /></label>
          <button className="primary-button" type="submit" disabled={isSaving || !createClassId}>{isSaving ? 'Đang lưu…' : 'Tạo buổi học'}</button>
        </form>
      </section>

      <div className="session-operations-columns">
        <section className="session-operations-panel" aria-labelledby="session-list-heading">
          <div className="session-operations-subheading"><h3 id="session-list-heading">Buổi trong khoảng đã chọn</h3><span className="enrollment-count">{sessions.length}</span></div>
          {isLoading ? <p className="enrollments-message" role="status">Đang tải buổi học…</p> : sessions.length === 0 ? (
            <p className="enrollments-message">Chưa có buổi học thực tế trong khoảng ngày này.</p>
          ) : (
            <div className="session-operations-list" role="list">
              {sessions.map((session) => (
                <button
                  className={`session-operations-item${session.id === selectedSessionId ? ' is-selected' : ''}`}
                  type="button"
                  key={session.id}
                  onClick={() => setSelectedSessionId(session.id)}
                >
                  <strong>{session.trainingClass.code} · {session.trainingClass.name}</strong>
                  <span>{dateOf(session.sessionDate)} · {timeOf(session.startsAt) || session.trainingClass.startTime || 'Chưa có giờ'}</span>
                  <small>{statusLabels[session.status]} · {session.attendance?.unmarked ?? 0} điểm danh chưa cập nhật</small>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="session-operations-panel" aria-labelledby="session-edit-heading">
          <h3 id="session-edit-heading">Chi tiết và cập nhật</h3>
          {!selectedSession || !draft ? <p className="enrollments-message">Chọn một buổi học để xem và cập nhật.</p> : (
            <form className="session-operations-form" onSubmit={(event) => void submitUpdate(event)}>
              <p className="session-operations-context session-operations-form-wide">{selectedSession.trainingClass.course.name} · {selectedSession.trainingClass.code}</p>
              <label>Ngày<input type="date" value={draft.sessionDate} onChange={(event) => updateDraft({ sessionDate: event.target.value })} required /></label>
              <label>Trạng thái
                <select value={draft.status} onChange={(event) => updateDraft({ status: event.target.value as ClassSessionStatus })}>
                  {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>Giờ bắt đầu<input type="time" value={draft.startTime} onChange={(event) => updateDraft({ startTime: event.target.value })} /></label>
              <label>Giờ kết thúc<input type="time" value={draft.endTime} onChange={(event) => updateDraft({ endTime: event.target.value })} /></label>
              <label>Giáo viên
                <select value={draft.teacherId} onChange={(event) => updateDraft({ teacherId: event.target.value })}>
                  <option value="">Theo phân công lớp</option>
                  {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
                </select>
              </label>
              <label>Phòng học
                <select value={draft.roomId} onChange={(event) => updateDraft({ roomId: event.target.value })}>
                  <option value="">Theo phòng của lớp</option>
                  {rooms.filter(({ isActive }) => isActive).map((room) => <option key={room.id} value={room.id}>{room.code} · {room.name}</option>)}
                </select>
              </label>
              <label className="session-operations-form-wide">Nội dung<input value={draft.topic} onChange={(event) => updateDraft({ topic: event.target.value })} maxLength={120} /></label>
              <label className="session-operations-form-wide">Lý do thay đổi (tối thiểu 8 ký tự)<textarea value={draft.reason} onChange={(event) => updateDraft({ reason: event.target.value })} minLength={8} maxLength={500} rows={3} required /></label>
              <div className="session-operations-actions session-operations-form-wide">
                <button className="primary-button" type="submit" disabled={isSaving || draft.reason.trim().length < 8}>{isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
                <button className="secondary-button" type="button" onClick={() => void toggleHistory(selectedSession.id)}>{history[selectedSession.id] ? 'Ẩn lịch sử' : 'Xem lịch sử'}</button>
                <button className="secondary-button" type="button" disabled={isSaving} style={{ color: '#dc2626', borderColor: '#fca5a5' }} onClick={() => void handleDeleteSession()}>Xóa buổi học</button>
              </div>
              {history[selectedSession.id] && <ol className="session-operations-history session-operations-form-wide">
                {history[selectedSession.id].length === 0 ? <li>Chưa có thay đổi nào.</li> : history[selectedSession.id].map((change) => (
                  <li key={change.id}><strong>{change.actor?.fullName ?? 'Tài khoản đã ngừng hoạt động'}</strong> · {change.reason}<small>{new Date(change.createdAt).toLocaleString('vi-VN')}</small></li>
                ))}
              </ol>}
            </form>
          )}
        </section>
      </div>

      <section className="session-operations-panel" aria-labelledby="session-requests-heading">
        <div className="session-operations-subheading"><div><p className="eyebrow">ĐỀ XUẤT CỦA GIÁO VIÊN</p><h3 id="session-requests-heading">Yêu cầu cần xử lý</h3></div><span className="enrollment-count">{requests.length}</span></div>
        {requests.length === 0 ? <p className="enrollments-message">Không có đề xuất nào đang chờ xử lý.</p> : (
          <ul className="session-change-request-list">
            {requests.map((request) => (
              <li key={request.id}>
                <div><strong>{requestTypeLabels[request.type]} · {request.session.trainingClass.code}</strong>
                  <p>{request.requester?.fullName}: {request.reason}</p>
                  {request.proposedDate && <small>Đề xuất: {dateOf(request.proposedDate)} · {request.proposedStartTime}–{request.proposedEndTime}</small>}
                  <label>Phản hồi<textarea rows={2} maxLength={500} value={requestNotes[request.id] ?? ''} onChange={(event) => setRequestNotes((current) => ({ ...current, [request.id]: event.target.value }))} /></label>
                </div>
                <div className="session-operations-actions">
                  <button className="primary-button" type="button" disabled={isSaving} onClick={() => void handleDecision(request.id, 'APPROVED')}>Duyệt</button>
                  <button className="secondary-button" type="button" disabled={isSaving} onClick={() => void handleDecision(request.id, 'REJECTED')}>Từ chối</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}
