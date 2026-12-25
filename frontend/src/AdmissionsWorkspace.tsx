import { useEffect, useState, type FormEvent } from 'react'
import {
  addAdmissionActivity,
  closeAdmissionLead,
  createAdmissionLead,
  getAdmissionCatalog,
  getAdmissionEnrollmentCandidates,
  getAdmissionLead,
  getAdmissionLeads,
  linkAdmissionEnrollment,
  type AdmissionActivityType,
  type AdmissionCatalog,
  type AdmissionEnrollmentCandidate,
  type AdmissionLead,
  type AdmissionLeadInput,
  type AdmissionLeadStatus,
} from './admissions'

const statusLabel: Record<AdmissionLeadStatus, string> = {
  NEW: 'Mới tiếp nhận',
  CONTACTED: 'Đã liên hệ',
  TRIAL_SCHEDULED: 'Đã xếp lịch học thử',
  TRIAL_COMPLETED: 'Đã học thử',
  PLACEMENT_ASSESSED: 'Đã đánh giá đầu vào',
  ENROLLMENT_PENDING: 'Đang chờ xác nhận ghi danh',
  ENROLLED: 'Đã ghi danh',
  LOST: 'Đã đóng hồ sơ',
}

const activityLabel: Record<AdmissionActivityType, string> = {
  CONSULTATION: 'Tư vấn',
  TRIAL_SCHEDULED: 'Xếp lịch học thử',
  TRIAL_COMPLETED: 'Hoàn tất học thử',
  PLACEMENT_ASSESSED: 'Đánh giá đầu vào',
  NOTE: 'Ghi chú',
  ENROLLMENT_LINKED: 'Liên kết ghi danh',
}

const emptyLead: AdmissionLeadInput = { fullName: '', email: '', phone: '', guardianName: '', guardianPhone: '', source: 'Trực tiếp', desiredLevel: '', interestCourseId: '' }

function formatDate(value: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

export default function AdmissionsWorkspace({ accessToken }: { accessToken: string }) {
  const [catalog, setCatalog] = useState<AdmissionCatalog>({ courses: [], trialClasses: [] })
  const [leads, setLeads] = useState<AdmissionLead[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [totalLeads, setTotalLeads] = useState(0)
  const [selected, setSelected] = useState<AdmissionLead | null>(null)
  const [candidates, setCandidates] = useState<AdmissionEnrollmentCandidate[]>([])
  const [selectedEnrollment, setSelectedEnrollment] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [form, setForm] = useState<AdmissionLeadInput>(emptyLead)
  const [activityType, setActivityType] = useState<AdmissionActivityType>('CONSULTATION')
  const [activityDetails, setActivityDetails] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [trialClassId, setTrialClassId] = useState('')
  const [placementLevel, setPlacementLevel] = useState('')
  const [closeReason, setCloseReason] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function refreshList(selectLeadId?: string, targetPage = page) {
    const result = await getAdmissionLeads(accessToken, { search: query, status: statusFilter || undefined, page: targetPage })
    setLeads(result.items)
    setPage(result.page)
    setTotalPages(result.totalPages)
    setTotalLeads(result.total)
    const nextId = selectLeadId ?? selected?.id
    if (nextId) {
      try {
        setSelected(await getAdmissionLead(accessToken, nextId))
      } catch {
        setSelected(result.items[0] ? await getAdmissionLead(accessToken, result.items[0].id) : null)
      }
    }
  }

  useEffect(() => {
    let current = true
    Promise.all([getAdmissionCatalog(accessToken), getAdmissionLeads(accessToken)])
      .then(async ([nextCatalog, result]) => {
        if (!current) return
        setCatalog(nextCatalog)
        setLeads(result.items)
        setPage(result.page)
        setTotalPages(result.totalPages)
        setTotalLeads(result.total)
        if (result.items[0]) setSelected(await getAdmissionLead(accessToken, result.items[0].id))
      })
      .catch((caught: unknown) => { if (current) setError(caught instanceof Error ? caught.message : 'Không thể tải dữ liệu tuyển sinh') })
      .finally(() => { if (current) setIsLoading(false) })
    return () => { current = false }
  }, [accessToken])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSaving(true); setError(''); setNotice('')
    try {
      const created = await createAdmissionLead(accessToken, {
        ...form,
        fullName: form.fullName.trim(),
        email: form.email?.trim() || undefined,
        phone: form.phone?.trim() || undefined,
        guardianName: form.guardianName?.trim() || undefined,
        guardianPhone: form.guardianPhone?.trim() || undefined,
        source: form.source?.trim() || undefined,
        desiredLevel: form.desiredLevel?.trim() || undefined,
        interestCourseId: form.interestCourseId || undefined,
      })
      setForm(emptyLead)
      await refreshList(created.id, 1)
      setNotice('Đã tạo hồ sơ người quan tâm. Ghi lại từng lần tư vấn và cập nhật kết quả để theo dõi đến ghi danh.')
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể tạo hồ sơ tuyển sinh') }
    finally { setIsSaving(false) }
  }

  async function handleActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    setIsSaving(true); setError(''); setNotice('')
    try {
      await addAdmissionActivity(accessToken, selected.id, {
        type: activityType,
        details: activityDetails.trim(),
        ...(scheduledAt && { scheduledAt }),
        ...(activityType === 'TRIAL_SCHEDULED' && trialClassId && { trialClassId }),
        ...(activityType === 'PLACEMENT_ASSESSED' && { placementLevel }),
      })
      setActivityDetails(''); setScheduledAt(''); setTrialClassId(''); setPlacementLevel('')
      await refreshList(selected.id)
      setNotice('Đã lưu hoạt động và cập nhật trạng thái hồ sơ.')
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể lưu hoạt động') }
    finally { setIsSaving(false) }
  }

  async function handleClose() {
    if (!selected) return
    setIsSaving(true); setError(''); setNotice('')
    try {
      await closeAdmissionLead(accessToken, selected.id, closeReason)
      setCloseReason('')
      await refreshList(selected.id)
      setNotice('Đã đóng hồ sơ và lưu lý do vào lịch sử.')
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể đóng hồ sơ') }
    finally { setIsSaving(false) }
  }

  async function loadEnrollmentCandidates() {
    if (!selected) return
    setError(''); setNotice('')
    try {
      const result = await getAdmissionEnrollmentCandidates(accessToken, selected.id)
      setCandidates(result)
      setSelectedEnrollment(result[0]?.id ?? '')
      if (result.length === 0) setNotice('Chưa có ghi danh nào khớp email hoặc số điện thoại của hồ sơ.')
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể tra cứu ghi danh') }
  }

  async function linkEnrollment() {
    if (!selected || !selectedEnrollment) return
    setIsSaving(true); setError(''); setNotice('')
    try {
      await linkAdmissionEnrollment(accessToken, selected.id, selectedEnrollment)
      await refreshList(selected.id)
      setNotice('Đã liên kết hồ sơ với ghi danh khớp thông tin liên hệ.')
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể liên kết ghi danh') }
    finally { setIsSaving(false) }
  }

  async function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    try { await refreshList(undefined, 1) }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể lọc hồ sơ') }
  }

  const canAddActivity = selected && !['ENROLLED', 'LOST'].includes(selected.status)

  return (
    <section className="admissions-workspace" aria-labelledby="admissions-title">
      <div className="enrollments-panel admissions-panel">
        <div className="enrollments-heading">
          <div><p className="eyebrow">TUYỂN SINH</p><h2 id="admissions-title">Tư vấn và theo dõi ghi danh</h2></div>
          <span className="enrollment-count">{totalLeads}</span>
        </div>
        <p className="description">Quản lý người quan tâm, lịch tư vấn và học thử, đánh giá đầu vào, rồi nối hồ sơ với ghi danh thực tế.</p>
        {error && <p className="enrollments-error" role="alert">{error}</p>}
        {notice && <p className="success-message" role="status">{notice}</p>}
        <div className="admissions-grid">
          <div className="admissions-list-column">
            <form className="class-form admissions-filter" onSubmit={applyFilters}>
              <label htmlFor="admission-search">Tìm theo tên, email hoặc số điện thoại</label>
              <input id="admission-search" value={query} onChange={(event) => setQuery(event.target.value)} />
              <label htmlFor="admission-status">Trạng thái</label>
              <select id="admission-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">Tất cả trạng thái</option>
                {Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <button className="primary-button" type="submit">Lọc hồ sơ</button>
            </form>
            {isLoading ? <p className="enrollments-message">Đang tải hồ sơ tuyển sinh…</p> : leads.length === 0 ? <p className="enrollments-message">Chưa có hồ sơ phù hợp.</p> : (
              <ul className="enrollment-list">
                {leads.map((lead) => (
                  <li key={lead.id}>
                    <button className={`admission-lead-option${selected?.id === lead.id ? ' is-selected' : ''}`} type="button" onClick={async () => {
                      setError(''); setNotice(''); setCandidates([])
                      try { setSelected(await getAdmissionLead(accessToken, lead.id)) }
                      catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể mở hồ sơ') }
                    }}>
                      <span><strong>{lead.fullName}</strong><small>{lead.interestCourse?.name ?? 'Chưa chọn khóa học'}</small></span>
                      <span className="status-badge">{statusLabel[lead.status]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {totalPages > 1 && <nav className="admission-pagination" aria-label="Trang hồ sơ tuyển sinh"><button className="secondary-button" type="button" disabled={page <= 1} onClick={() => { void refreshList(undefined, page - 1) }}>Trước</button><span>Trang {page} / {totalPages}</span><button className="secondary-button" type="button" disabled={page >= totalPages} onClick={() => { void refreshList(undefined, page + 1) }}>Tiếp</button></nav>}
            <form className="class-form admissions-create" onSubmit={handleCreate}>
              <h3>Thêm người quan tâm</h3>
              <div className="class-form-grid">
                <div><label htmlFor="lead-name">Họ và tên *</label><input id="lead-name" required minLength={2} maxLength={150} value={form.fullName} onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))} /></div>
                <div><label htmlFor="lead-email">Email</label><input id="lead-email" type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></div>
                <div><label htmlFor="lead-phone">Số điện thoại</label><input id="lead-phone" type="tel" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} /></div>
                <div><label htmlFor="lead-course">Khóa học quan tâm</label><select id="lead-course" value={form.interestCourseId} onChange={(event) => setForm((current) => ({ ...current, interestCourseId: event.target.value }))}><option value="">Chưa xác định</option>{catalog.courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.name}</option>)}</select></div>
                <div><label htmlFor="lead-level">Trình độ mong muốn</label><input id="lead-level" maxLength={50} value={form.desiredLevel} onChange={(event) => setForm((current) => ({ ...current, desiredLevel: event.target.value }))} /></div>
                <div><label htmlFor="lead-source">Nguồn tiếp nhận</label><input id="lead-source" maxLength={80} value={form.source} onChange={(event) => setForm((current) => ({ ...current, source: event.target.value }))} /></div>
                <div><label htmlFor="lead-guardian">Người giám hộ</label><input id="lead-guardian" value={form.guardianName} onChange={(event) => setForm((current) => ({ ...current, guardianName: event.target.value }))} /></div>
                <div><label htmlFor="lead-guardian-phone">SĐT người giám hộ</label><input id="lead-guardian-phone" type="tel" value={form.guardianPhone} onChange={(event) => setForm((current) => ({ ...current, guardianPhone: event.target.value }))} /></div>
              </div>
              <button className="primary-button" disabled={isSaving} type="submit">{isSaving ? 'Đang lưu…' : 'Tạo hồ sơ'}</button>
            </form>
          </div>

          <div className="admissions-detail-column">
            {!selected ? <p className="enrollments-message">Chọn hồ sơ để xem lịch sử và cập nhật tiến trình.</p> : (
              <>
                <article className="enrollment-item admission-detail">
                  <div className="enrollment-item-heading"><div><p className="enrollment-course-code">{selected.interestCourse?.code ?? 'NGƯỜI QUAN TÂM'}</p><h3>{selected.fullName}</h3></div><span className="status-badge">{statusLabel[selected.status]}</span></div>
                  <p className="enrollment-class">Email: {selected.email ?? '—'} · Điện thoại: {selected.phone ?? '—'}</p>
                  <p className="enrollment-class">Người giám hộ: {selected.guardianName ?? '—'} · {selected.guardianPhone ?? '—'}</p>
                  <p className="enrollment-class">Khóa học: {selected.interestCourse?.name ?? 'Chưa chọn'} · Trình độ mong muốn: {selected.desiredLevel ?? '—'}</p>
                  {selected.trialAt && <p className="enrollment-class">Học thử: {formatDate(selected.trialAt)}{selected.trialClass ? ` · ${selected.trialClass.code} ${selected.trialClass.name}` : ''}</p>}
                  {selected.placementLevel && <p className="enrollment-class">Xếp lớp đầu vào: {selected.placementLevel}{selected.placementNotes ? ` · ${selected.placementNotes}` : ''}</p>}
                  {selected.linkedEnrollment && <p className="enrollment-class">Ghi danh: {selected.linkedEnrollment.trainingClass.code} · {selected.linkedEnrollment.trainingClass.name} ({selected.linkedEnrollment.status})</p>}
                </article>

                <section className="admission-activities" aria-labelledby="admission-activities-title">
                  <h3 id="admission-activities-title">Lịch sử tư vấn và xử lý</h3>
                  {!selected.activities?.length ? <p className="enrollments-message">Chưa có hoạt động.</p> : <ol className="admission-activity-list">{selected.activities.map((activity) => <li key={activity.id}><div><strong>{activityLabel[activity.type]}</strong><time dateTime={activity.createdAt}>{formatDate(activity.createdAt)}</time></div><p>{activity.details}</p>{activity.scheduledAt && <small>Lịch hẹn: {formatDate(activity.scheduledAt)}</small>}{activity.details.startsWith('Đăng ký tư vấn qua Website') ? <small>Nguồn: Khách gửi từ Website</small> : (activity.actor && <small> · Người xử lý: {activity.actor.fullName}</small>)}</li>)}</ol>}
                </section>

                {canAddActivity && <form className="class-form admission-activity-form" onSubmit={handleActivity}>
                  <h3>Ghi nhận hoạt động</h3>
                  <label htmlFor="activity-type">Loại hoạt động</label>
                  <select id="activity-type" value={activityType} onChange={(event) => setActivityType(event.target.value as AdmissionActivityType)}>{(['CONSULTATION', 'TRIAL_SCHEDULED', 'TRIAL_COMPLETED', 'PLACEMENT_ASSESSED', 'NOTE'] as AdmissionActivityType[]).map((value) => <option key={value} value={value}>{activityLabel[value]}</option>)}</select>
                  {(activityType === 'CONSULTATION' || activityType === 'TRIAL_SCHEDULED') && <><label htmlFor="activity-scheduled">Thời gian hẹn {activityType === 'TRIAL_SCHEDULED' ? '*' : ''}</label><input id="activity-scheduled" type="datetime-local" required={activityType === 'TRIAL_SCHEDULED'} value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></>}
                  {activityType === 'TRIAL_SCHEDULED' && <><label htmlFor="trial-class">Lớp học thử (nếu có)</label><select id="trial-class" value={trialClassId} onChange={(event) => setTrialClassId(event.target.value)}><option value="">Chưa xếp lớp cụ thể</option>{catalog.trialClasses.filter((item) => !selected.interestCourseId || item.course.id === selected.interestCourseId).map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name} · còn {item.availableSeats} chỗ</option>)}</select></>}
                  {activityType === 'PLACEMENT_ASSESSED' && <><label htmlFor="placement-level">Trình độ được đề xuất *</label><input id="placement-level" required maxLength={50} value={placementLevel} onChange={(event) => setPlacementLevel(event.target.value)} /></>}
                  <label htmlFor="activity-details">Nội dung / nhận xét *</label><textarea id="activity-details" required minLength={1} maxLength={2000} rows={3} value={activityDetails} onChange={(event) => setActivityDetails(event.target.value)} />
                  <button className="primary-button" disabled={isSaving} type="submit">Lưu hoạt động</button>
                </form>}

                {!selected.linkedEnrollmentId && selected.status !== 'LOST' && <section className="admission-link-enrollment">
                  <h3>Nối với ghi danh</h3>
                  <p className="enrollments-message">Chỉ hiện ghi danh khớp email hoặc số điện thoại và khóa học quan tâm.</p>
                  <button className="secondary-button" type="button" onClick={loadEnrollmentCandidates}>Tra cứu ghi danh khớp</button>
                  {candidates.length > 0 && <div className="admission-link-controls"><select aria-label="Ghi danh khớp" value={selectedEnrollment} onChange={(event) => setSelectedEnrollment(event.target.value)}>{candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.student.fullName} · {candidate.trainingClass.code} · {candidate.status}</option>)}</select><button className="primary-button" type="button" disabled={isSaving || !selectedEnrollment} onClick={linkEnrollment}>Liên kết ghi danh</button></div>}
                </section>}

                {selected.status !== 'ENROLLED' && selected.status !== 'LOST' && <form className="admission-close-form" onSubmit={(event) => { event.preventDefault(); void handleClose() }}><label htmlFor="close-reason">Đóng hồ sơ nếu không tiếp tục</label><div><input id="close-reason" required minLength={3} maxLength={500} value={closeReason} onChange={(event) => setCloseReason(event.target.value)} placeholder="Lý do đóng hồ sơ" /><button className="secondary-button" type="submit" disabled={isSaving}>Đóng hồ sơ</button></div></form>}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
