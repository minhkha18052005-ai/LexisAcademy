import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  cancelClassTransfer,
  createClassTransfer,
  decideClassTransfer,
  getClassTransferSources,
  getClassTransferTargets,
  getMyClassTransfers,
  getPendingClassTransfers,
  type ClassTransferPage,
  type ClassTransferRequestItem,
  type ClassTransferSource,
  type ClassTransferTargetResponse,
} from './classTransfersApi'

type Role = 'STUDENT' | 'PARENT' | 'ADMIN' | 'TRAINING_STAFF'
type Props = { accessToken: string; role: Role }

const statusLabels = {
  PENDING: 'Chờ xác nhận',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
} as const

const actionLabels = {
  CREATED: 'Đã gửi yêu cầu',
  APPROVED: 'Đã duyệt chuyển lớp',
  REJECTED: 'Đã từ chối yêu cầu',
  CANCELLED: 'Người gửi đã hủy',
} as const

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Ngày không hợp lệ'
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(date)
}

function TransferCard({
  item,
  showStudent,
  actions,
}: {
  item: ClassTransferRequestItem
  showStudent?: boolean
  actions?: ReactNode
}) {
  return (
    <li className="leave-request-card class-transfer-card">
      <div className="leave-request-details">
        <div className="class-transfer-card-heading">
          <div>
            <p className="enrollment-course-code">{item.sourceEnrollment.trainingClass.code} → {item.targetClass.code}</p>
            <h3>{item.sourceEnrollment.trainingClass.name} → {item.targetClass.name}</h3>
          </div>
          <span className={`leave-request-status is-${item.status.toLowerCase()}`}>{statusLabels[item.status]}</span>
        </div>
        {showStudent && <p>Học viên: <strong>{item.sourceEnrollment.student.fullName}</strong> · Người gửi: {item.requester.fullName}</p>}
        <p>{item.sourceEnrollment.trainingClass.course.name} → {item.targetClass.course.name}</p>
        <p>Lý do: {item.reason}</p>
        <p>Gửi ngày {formatDate(item.createdAt)}</p>
        {item.decisionNote && <p>Phản hồi của trung tâm: {item.decisionNote}</p>}
        {item.tuitionReviewNote && <p>Ghi nhận học phí: {item.tuitionReviewNote}</p>}
        {item.resultingEnrollment && <p className="enrollments-notice">Ghi danh mới đã tạo; hồ sơ lớp cũ và các khoản thu được giữ nguyên.</p>}
        {item.history.length > 0 && (
          <details className="class-transfer-history">
            <summary>Lịch sử xử lý ({item.history.length})</summary>
            <ol>
              {item.history.map((entry) => (
                <li key={entry.id}>
                  <strong>{actionLabels[entry.action]}</strong> · {formatDate(entry.createdAt)}
                  {entry.actor && <> · {entry.actor.fullName}</>}
                  {entry.note && <p>{entry.note}</p>}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
      {actions}
    </li>
  )
}

export default function ClassTransfers({ accessToken, role }: Props) {
  const isStaff = role === 'ADMIN' || role === 'TRAINING_STAFF'
  const [sources, setSources] = useState<ClassTransferSource[]>([])
  const [targets, setTargets] = useState<ClassTransferTargetResponse | null>(null)
  const [requests, setRequests] = useState<ClassTransferRequestItem[]>([])
  const [pending, setPending] = useState<ClassTransferPage | null>(null)
  const [selectedSourceId, setSelectedSourceId] = useState('')
  const [selectedTargetId, setSelectedTargetId] = useState('')
  const [reason, setReason] = useState('')
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})
  const [tuitionNotes, setTuitionNotes] = useState<Record<string, string>>({})
  const [equivalenceReviewed, setEquivalenceReviewed] = useState<Record<string, boolean>>({})
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState('')
  const [loading, setLoading] = useState(true)
  const [targetLoading, setTargetLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [selectedSourceClassCode, setSelectedSourceClassCode] = useState<string>('ALL')

  useEffect(() => {
    let active = true
    const load = isStaff
      ? getPendingClassTransfers(accessToken, page, 20).then((result) => ({ pending: result }))
      : Promise.all([getClassTransferSources(accessToken), getMyClassTransfers(accessToken)])
        .then(([availableSources, history]) => ({ sources: availableSources, requests: history }))
    void load.then((result) => {
      if (!active) return
      if ('pending' in result) setPending(result.pending)
      else {
        setSources(result.sources)
        setRequests(result.requests)
        setSelectedSourceId((current) => result.sources.some((source) => source.id === current)
          ? current
          : result.sources[0]?.id ?? '')
        if (result.sources.length) setTargetLoading(true)
      }
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải yêu cầu chuyển lớp.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [accessToken, isStaff, page, refreshKey])

  useEffect(() => {
    if (isStaff || !selectedSourceId) return
    let active = true
    void getClassTransferTargets(accessToken, selectedSourceId).then((result) => {
      if (active) {
        setTargets(result)
        setSelectedTargetId((current) => result.items.some((item) => item.id === current) ? current : result.items[0]?.id ?? '')
      }
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải lớp phù hợp.')
    }).finally(() => { if (active) setTargetLoading(false) })
    return () => { active = false }
  }, [accessToken, isStaff, selectedSourceId, refreshKey])

  function refresh() {
    setError('')
    setLoading(true)
    setTargetLoading(Boolean(selectedSourceId) && !isStaff)
    setRefreshKey((current) => current + 1)
  }

  const currentTargets = targets?.source?.id === selectedSourceId ? targets : null

  async function submit() {
    setError('')
    setNotice('')
    setBusy('create')
    try {
      await createClassTransfer(accessToken, {
        sourceEnrollmentId: selectedSourceId,
        targetClassId: selectedTargetId,
        reason: reason.trim(),
      })
      setReason('')
      setNotice('Đã gửi yêu cầu. Nhân viên đào tạo sẽ kiểm tra điều kiện và phản hồi.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể gửi yêu cầu chuyển lớp.')
    } finally { setBusy('') }
  }

  async function cancel(item: ClassTransferRequestItem) {
    setError('')
    setNotice('')
    setBusy(`cancel:${item.id}`)
    try {
      await cancelClassTransfer(accessToken, item.id)
      setNotice('Đã hủy yêu cầu chuyển lớp.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể hủy yêu cầu.')
    } finally { setBusy('') }
  }

  async function decide(item: ClassTransferRequestItem, decision: 'APPROVED' | 'REJECTED') {
    const crossCourse = item.sourceEnrollment.trainingClass.course.id !== item.targetClass.course.id
    const hasSuccessfulPayment = item.sourceEnrollment.payments.some((payment) => payment.status === 'SUCCESS')
    setError('')
    setNotice('')
    setBusy(`${decision}:${item.id}`)
    try {
      await decideClassTransfer(accessToken, item.id, {
        decision,
        ...(decisionNotes[item.id]?.trim() && { decisionNote: decisionNotes[item.id].trim() }),
        ...(crossCourse && role === 'ADMIN' && { equivalenceReviewed: equivalenceReviewed[item.id] === true }),
        ...((crossCourse || hasSuccessfulPayment) && role === 'ADMIN' && tuitionNotes[item.id]?.trim() && { tuitionReviewNote: tuitionNotes[item.id].trim() }),
      })
      setNotice(decision === 'APPROVED' ? 'Đã duyệt và tạo ghi danh mới; lịch sử lớp cũ được giữ nguyên.' : 'Đã từ chối yêu cầu chuyển lớp.')
      refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể xử lý yêu cầu chuyển lớp.')
    } finally { setBusy('') }
  }

  const rawVisibleRequests = useMemo(
    () => (isStaff ? pending?.items ?? [] : requests),
    [isStaff, pending, requests],
  )
  const transferClassGroups = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>()
    for (const item of rawVisibleRequests) {
      const code = item.sourceEnrollment.trainingClass.code
      const existing = map.get(code)
      if (existing) existing.count += 1
      else map.set(code, { code, name: item.sourceEnrollment.trainingClass.name, count: 1 })
    }
    return [...map.values()]
  }, [rawVisibleRequests])
  const visibleRequests = useMemo(
    () =>
      isStaff && selectedSourceClassCode !== 'ALL'
        ? rawVisibleRequests.filter((item) => item.sourceEnrollment.trainingClass.code === selectedSourceClassCode)
        : rawVisibleRequests,
    [isStaff, rawVisibleRequests, selectedSourceClassCode],
  )

  return (
    <section className="enrollments-panel class-transfers-page" aria-label="Quản lý chuyển lớp">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">{isStaff ? 'QUẢN LÝ ĐÀO TẠO' : role === 'PARENT' ? 'GIA ĐÌNH' : 'HỌC TẬP'}</p>
          <h2>{isStaff ? 'Yêu cầu chuyển lớp' : role === 'PARENT' ? 'Chuyển lớp cho con' : 'Yêu cầu chuyển lớp'}</h2>
        </div>
        <div className="action-center-heading-actions">
          {isStaff && <span className="enrollment-count">{loading ? '…' : pending?.total ?? 0}</span>}
          <button className="secondary-button attendance-export-button" type="button" disabled={loading} onClick={refresh}>
            {loading ? 'Đang tải…' : 'Làm mới'}
          </button>
        </div>
      </div>
      <p className="action-center-note">
        {isStaff
          ? 'Khi duyệt, hệ thống giữ ghi danh lớp cũ ở trạng thái đã chuyển, tạo ghi danh mới trong cùng giao dịch và lưu toàn bộ lịch sử.'
          : 'Hệ thống kiểm tra lịch, sĩ số và khoản học phí đang chờ. Các khoản thu, điểm và điểm danh vẫn gắn với lớp cũ; không tự chuyển học phí.'}
      </p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="enrollments-notice" role="status">{notice}</p>}
      {loading && <p className="enrollments-message" role="status">Đang tải yêu cầu chuyển lớp…</p>}

      {!loading && !isStaff && (
        <section className="leave-request-section" aria-labelledby="transfer-form-heading">
          <div className="enrollments-heading">
            <div><p className="eyebrow">GHI DANH ĐANG HỌC</p><h3 id="transfer-form-heading">Chọn lớp muốn chuyển</h3></div>
            <span className="enrollment-count">{sources.length}</span>
          </div>
          {sources.length ? (
            <div className="class-transfer-form">
              <label htmlFor="transfer-source">Học viên và lớp hiện tại</label>
              <select id="transfer-source" value={selectedSourceId} onChange={(event) => {
                setTargetLoading(true)
                setTargets(null)
                setSelectedTargetId('')
                setSelectedSourceId(event.target.value)
              }}>
                {sources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {role === 'PARENT' ? `${source.student.fullName} · ` : ''}{source.trainingClass.code} · {source.trainingClass.name}
                  </option>
                ))}
              </select>
              {currentTargets?.blockedReason && <p className="enrollments-error" role="status">{currentTargets.blockedReason}</p>}
              {sources.find((source) => source.id === selectedSourceId)?.hasPaymentHistory && !currentTargets?.blockedReason && (
                <p className="enrollments-error" role="status">Ghi danh đã có khoản thu thành công. Yêu cầu vẫn có thể gửi, nhưng chỉ ADMIN được duyệt sau khi ghi nhận đã xem xét việc đối soát; khoản thu không tự chuyển sang lớp mới.</p>
              )}
              <label htmlFor="transfer-target">Lớp muốn chuyển tới</label>
              <select id="transfer-target" value={selectedTargetId} onChange={(event) => setSelectedTargetId(event.target.value)} disabled={targetLoading || !currentTargets?.items.length}>
                {targetLoading && <option value="">Đang kiểm tra lớp phù hợp…</option>}
                {!targetLoading && !currentTargets?.items.length && <option value="">Chưa có lớp phù hợp</option>}
                {currentTargets?.items.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.code} · {target.name} — {target.course.name}{target.requiresAdminApproval ? ' (cần ADMIN duyệt)' : ''}
                  </option>
                ))}
              </select>
              {currentTargets?.items.find((target) => target.id === selectedTargetId) && (() => {
                const target = currentTargets.items.find((item) => item.id === selectedTargetId)!
                return <p className="enrollments-message">
                  {target.weekday && target.startTime && target.endTime ? `Thứ ${target.weekday} · ${target.startTime}–${target.endTime}` : 'Lịch học đang cập nhật'} · {formatDate(target.startDate)} – {formatDate(target.endDate)}
                  {target.requiresEquivalenceReview && ' · Lớp khác khóa học, cần ADMIN rà soát chương trình, cấp độ và tiến độ.'}
                  {target.requiresFinancialReview && ' · Có khoản thu thành công cần ADMIN ghi nhận việc đối soát.'}
                </p>
              })()}
              <label htmlFor="transfer-reason">Lý do</label>
              <textarea id="transfer-reason" maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Cho trung tâm biết lý do bạn muốn đổi lớp." />
              <button className="primary-button" type="button" disabled={busy === 'create' || targetLoading || !selectedSourceId || !selectedTargetId || !reason.trim()} onClick={() => void submit()}>
                {busy === 'create' ? 'Đang gửi…' : 'Gửi yêu cầu chuyển lớp'}
              </button>
            </div>
          ) : <p className="enrollments-message">Chưa có ghi danh đang học đủ điều kiện để chuyển lớp.</p>}
        </section>
      )}

      <section className="leave-request-section" aria-labelledby="transfer-list-heading">
        <div className="enrollments-heading">
          <div><p className="eyebrow">{isStaff ? 'HÀNG ĐỢI' : 'LỊCH SỬ'}</p><h3 id="transfer-list-heading">{isStaff ? 'Chờ trung tâm xử lý' : 'Yêu cầu của tôi'}</h3></div>
          <span className="enrollment-count">{isStaff ? pending?.total ?? 0 : requests.length}</span>
        </div>
        {isStaff && transferClassGroups.length > 1 && (
          <div className="v2-subtabs" role="tablist" aria-label="Lọc yêu cầu chuyển lớp theo lớp hiện tại">
            <button
              type="button"
              role="tab"
              aria-selected={selectedSourceClassCode === 'ALL'}
              className={`v2-subtab${selectedSourceClassCode === 'ALL' ? ' is-active' : ''}`}
              onClick={() => setSelectedSourceClassCode('ALL')}
            >
              Tất cả lớp <span className="v2-subtab-count">{rawVisibleRequests.length}</span>
            </button>
            {transferClassGroups.map((group) => (
              <button
                key={group.code}
                type="button"
                role="tab"
                aria-selected={selectedSourceClassCode === group.code}
                className={`v2-subtab${selectedSourceClassCode === group.code ? ' is-active' : ''}`}
                onClick={() => setSelectedSourceClassCode(group.code)}
              >
                {group.code} <span className="v2-subtab-count">{group.count}</span>
              </button>
            ))}
          </div>
        )}
        {visibleRequests.length ? (
          <ul className="leave-request-list">
            {visibleRequests.map((item) => {
              const crossCourse = item.sourceEnrollment.trainingClass.course.id !== item.targetClass.course.id
              const hasSuccessfulPayment = item.sourceEnrollment.payments.some((payment) => payment.status === 'SUCCESS')
              const needsAdmin = (crossCourse || hasSuccessfulPayment) && item.status === 'PENDING'
              const canApprove = !needsAdmin || role === 'ADMIN'
              return (
                <TransferCard
                  key={item.id}
                  item={item}
                  showStudent={isStaff}
                  actions={isStaff && item.status === 'PENDING' ? (
                    <div className="class-transfer-review">
                      {needsAdmin && <p className="enrollments-error">{crossCourse ? 'Lớp thuộc khóa học khác: chỉ ADMIN có thể duyệt sau khi xác nhận tương đương.' : ''}{crossCourse && hasSuccessfulPayment ? ' ' : ''}{hasSuccessfulPayment ? 'Ghi danh cũ có khoản đã thu; chỉ ADMIN duyệt sau khi ghi nhận việc đối soát, không tự chuyển khoản thu.' : ''}</p>}
                      {crossCourse && needsAdmin && role === 'ADMIN' && (
                        <label><input type="checkbox" checked={equivalenceReviewed[item.id] === true} onChange={(event) => setEquivalenceReviewed((current) => ({ ...current, [item.id]: event.target.checked }))} /> Đã rà soát chương trình, cấp độ và tiến độ</label>
                      )}
                      {needsAdmin && role === 'ADMIN' && (crossCourse || hasSuccessfulPayment) && (
                        <>
                          <label htmlFor={`transfer-tuition-${item.id}`}>Ghi nhận đã xem xét/đối soát học phí</label>
                          <textarea id={`transfer-tuition-${item.id}`} maxLength={500} rows={2} value={tuitionNotes[item.id] ?? ''} onChange={(event) => setTuitionNotes((current) => ({ ...current, [item.id]: event.target.value }))} />
                        </>
                      )}
                      <label htmlFor={`transfer-decision-${item.id}`}>{crossCourse ? 'Lý do xác nhận tương đương' : 'Phản hồi (không bắt buộc)'}</label>
                      <textarea id={`transfer-decision-${item.id}`} maxLength={500} rows={2} value={decisionNotes[item.id] ?? ''} onChange={(event) => setDecisionNotes((current) => ({ ...current, [item.id]: event.target.value }))} />
                      <div className="class-transfer-review-actions">
                        <button className="primary-button" type="button" disabled={!canApprove || busy === `APPROVED:${item.id}` || (crossCourse && (!equivalenceReviewed[item.id] || !decisionNotes[item.id]?.trim())) || (hasSuccessfulPayment && !tuitionNotes[item.id]?.trim())} onClick={() => void decide(item, 'APPROVED')}>
                          {busy === `APPROVED:${item.id}` ? 'Đang duyệt…' : 'Duyệt chuyển lớp'}
                        </button>
                        <button className="secondary-button" type="button" disabled={busy === `REJECTED:${item.id}`} onClick={() => void decide(item, 'REJECTED')}>Từ chối</button>
                      </div>
                    </div>
                  ) : !isStaff && item.status === 'PENDING' ? (
                    <button className="secondary-button" type="button" disabled={busy === `cancel:${item.id}`} onClick={() => void cancel(item)}>
                      {busy === `cancel:${item.id}` ? 'Đang hủy…' : 'Hủy yêu cầu'}
                    </button>
                  ) : undefined}
                />
              )
            })}
          </ul>
        ) : !loading ? (
          <p className="enrollments-message">{isStaff ? 'Không có yêu cầu chuyển lớp đang chờ.' : 'Bạn chưa gửi yêu cầu chuyển lớp nào.'}</p>
        ) : null}
        {isStaff && (pending?.totalPages ?? 0) > 1 && (
          <div className="pagination-controls">
            <button className="secondary-button" type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((current) => current - 1) }}>Trước</button>
            <span>Trang {pending?.page} / {pending?.totalPages}</span>
            <button className="secondary-button" type="button" disabled={page >= (pending?.totalPages ?? 1) || loading} onClick={() => { setLoading(true); setPage((current) => current + 1) }}>Sau</button>
          </div>
        )}
      </section>
    </section>
  )
}
