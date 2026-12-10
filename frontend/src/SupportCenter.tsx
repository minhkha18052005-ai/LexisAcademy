import { useEffect, useState, type FormEvent } from 'react'
import {
  addSupportMessage,
  createSupportTicket,
  getSupportTicket,
  getSupportTickets,
  updateSupportStatus,
  type SupportRole,
  type SupportTicket,
  type SupportTicketCategory,
  type SupportTicketStatus,
} from './support'
import { getSupportFaqs } from './supportFaqs'
import {
  resolveSupportDepartmentClient,
  type SupportDepartment,
} from './supportRouting'

const statusLabels: Record<SupportTicketStatus, string> = {
  OPEN: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  WAITING_ON_USER: 'Chờ người gửi phản hồi',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
}

const categoryLabels: Record<SupportTicketCategory, string> = {
  ACCOUNT: 'Tài khoản & Kỹ thuật',
  TRAINING: 'Đào tạo & Ghi danh',
  CLASS_SCHEDULE: 'Lịch học',
  ATTENDANCE: 'Điểm danh / Nghỉ / Bù',
  PAYMENT: 'Học phí & Thanh toán',
  LEARNING: 'Học tập & Chứng nhận',
  OTHER: 'Khác',
}

const departmentTabs: Array<{ value: 'ALL' | SupportDepartment; label: string }> = [
  { value: 'ALL', label: 'Tất cả bộ phận' },
  { value: 'ADMIN', label: 'Quản trị viên (Kỹ thuật)' },
  { value: 'TRAINING_STAFF', label: 'Nhân viên đào tạo' },
  { value: 'TRIAGE', label: 'Hàng chờ phân loại' },
]

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function SupportCenter({ accessToken, role }: { accessToken: string; role: SupportRole }) {
  const isStaff = role === 'ADMIN' || role === 'TRAINING_STAFF'
  const faqs = getSupportFaqs(role)
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [selected, setSelected] = useState<SupportTicket | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [total, setTotal] = useState(0)
  const [filter, setFilter] = useState<SupportTicketStatus | ''>('')
  const [departmentFilter, setDepartmentFilter] = useState<'ALL' | SupportDepartment>('ALL')
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState<SupportTicketCategory>('OTHER')
  const [initialBody, setInitialBody] = useState('')
  const [reply, setReply] = useState('')
  const [internal, setInternal] = useState(false)
  const [nextStatus, setNextStatus] = useState<SupportTicketStatus>('IN_PROGRESS')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const createRouting = resolveSupportDepartmentClient(category, subject, initialBody)

  const visibleTickets = isStaff && departmentFilter !== 'ALL'
    ? tickets.filter(
        (ticket) => resolveSupportDepartmentClient(ticket.category, ticket.subject).department === departmentFilter,
      )
    : tickets

  async function loadTickets(targetPage = page, selectedId?: string) {
    const result = await getSupportTickets(accessToken, {
      page: targetPage,
      pageSize: 10,
      status: filter || undefined,
      search: search.trim() || undefined,
    })
    setTickets(result.items)
    setPage(result.page)
    setTotalPages(result.totalPages)
    setTotal(result.total)
    const id = selectedId ?? selected?.id
    if (id && result.items.some((ticket) => ticket.id === id)) {
      setSelected(await getSupportTicket(accessToken, id))
    } else if (result.items[0]) {
      setSelected(await getSupportTicket(accessToken, result.items[0].id))
    } else {
      setSelected(null)
    }
  }

  useEffect(() => {
    let active = true
    getSupportTickets(accessToken, { page: 1, pageSize: 10 })
      .then(async (result) => {
        if (!active) return
        setTickets(result.items); setPage(result.page); setTotalPages(result.totalPages); setTotal(result.total)
        if (result.items[0]) setSelected(await getSupportTicket(accessToken, result.items[0].id))
      })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải yêu cầu hỗ trợ') })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [accessToken])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setIsSaving(true); setError(''); setNotice('')
    try {
      const created = await createSupportTicket(accessToken, { subject: subject.trim(), category, body: initialBody.trim() })
      setSubject(''); setInitialBody('')
      await loadTickets(1, created.id)
      setNotice(`Đã gửi yêu cầu hỗ trợ và phân luồng tới ${createRouting.label}.`)
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể tạo yêu cầu hỗ trợ') }
    finally { setIsSaving(false) }
  }

  async function handleReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return
    setIsSaving(true); setError(''); setNotice('')
    try {
      await addSupportMessage(accessToken, selected.id, reply.trim(), isStaff && internal)
      setReply(''); setInternal(false)
      await loadTickets(page, selected.id)
      setNotice(internal ? 'Đã lưu ghi chú nội bộ.' : 'Đã gửi phản hồi.')
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể gửi phản hồi') }
    finally { setIsSaving(false) }
  }

  async function handleStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return
    setIsSaving(true); setError(''); setNotice('')
    try {
      await updateSupportStatus(accessToken, selected.id, nextStatus)
      await loadTickets(page, selected.id)
      setNotice('Đã cập nhật trạng thái và lưu lịch sử xử lý.')
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể cập nhật trạng thái') }
    finally { setIsSaving(false) }
  }

  async function handleFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    try { await loadTickets(1) }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : 'Không thể lọc yêu cầu') }
  }

  const selectedRouting = selected
    ? resolveSupportDepartmentClient(selected.category, selected.subject)
    : null

  return (
    <section className="quick-help-page support-center" aria-labelledby="support-center-heading">
      <div className="section-heading">
        <div>
          <h2 id="support-center-heading">Yêu cầu hỗ trợ</h2>
        </div>
        <span className="feature-count">{total} yêu cầu</span>
      </div>
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {notice && <p className="form-message form-success" role="status">{notice}</p>}

      {isStaff && (
        <div className="v2-subtabs" role="tablist" aria-label="Phân luồng bộ phận hỗ trợ">
          {departmentTabs.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={departmentFilter === item.value}
              className={`v2-subtab${departmentFilter === item.value ? ' is-active' : ''}`}
              onClick={() => setDepartmentFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      <div className="support-center-grid">
        <div className="support-inbox-column">
          <form className="support-filter-form" onSubmit={handleFilter}>
            <label htmlFor="support-search">Tìm yêu cầu</label>
            <input id="support-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={isStaff ? 'Tiêu đề hoặc tên người gửi' : 'Tiêu đề'} />
            <label htmlFor="support-status-filter">Trạng thái</label>
            <select id="support-status-filter" value={filter} onChange={(event) => setFilter(event.target.value as SupportTicketStatus | '')}><option value="">Tất cả</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <button className="secondary-button" type="submit">Lọc</button>
          </form>
          {isLoading ? (
            <p className="enrollments-message">Đang tải yêu cầu hỗ trợ…</p>
          ) : visibleTickets.length === 0 ? (
            <p className="enrollments-message">{isStaff ? 'Chưa có yêu cầu nào khớp bộ lọc.' : 'Bạn chưa gửi yêu cầu hỗ trợ nào.'}</p>
          ) : (
            <ul className="support-ticket-list">
              {visibleTickets.map((ticket) => {
                const routing = resolveSupportDepartmentClient(ticket.category, ticket.subject)
                return (
                  <li key={ticket.id}>
                    <button
                      type="button"
                      className={`support-ticket-select${selected?.id === ticket.id ? ' is-active' : ''}`}
                      onClick={() => {
                        setError('')
                        void getSupportTicket(accessToken, ticket.id)
                          .then(setSelected)
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Không thể mở yêu cầu'))
                      }}
                    >
                      <span>
                        <strong>{ticket.subject}</strong>
                        <small>
                          {categoryLabels[ticket.category]}
                          {isStaff ? ` · ${ticket.requester.fullName}` : ''}
                          {` · ${routing.label}`}
                        </small>
                      </span>
                      <span className={`support-status-badge status-${ticket.status.toLowerCase()}`}>{statusLabels[ticket.status]}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {totalPages > 1 && <nav className="admission-pagination" aria-label="Trang yêu cầu hỗ trợ"><button className="secondary-button" type="button" disabled={page <= 1} onClick={() => { void loadTickets(page - 1) }}>Trước</button><span>Trang {page} / {totalPages}</span><button className="secondary-button" type="button" disabled={page >= totalPages} onClick={() => { void loadTickets(page + 1) }}>Tiếp</button></nav>}
          <form className="support-create-form" onSubmit={handleCreate}>
            <h3>Tạo yêu cầu mới</h3>
            <label htmlFor="support-subject">Tiêu đề *</label><input id="support-subject" required minLength={3} maxLength={160} value={subject} onChange={(event) => setSubject(event.target.value)} />
            <label htmlFor="support-category">Chủ đề</label><select id="support-category" value={category} onChange={(event) => setCategory(event.target.value as SupportTicketCategory)}>{Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <label htmlFor="support-initial-message">Nội dung *</label><textarea id="support-initial-message" required maxLength={5000} rows={4} value={initialBody} onChange={(event) => setInitialBody(event.target.value)} />
            <div className={`v2-routing-preview is-${createRouting.department.toLowerCase()}`}>
              <span>Điều phối theo quy tắc:</span>
              <strong>{createRouting.label}</strong>
            </div>
            <button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
          </form>
        </div>

        <div className="support-thread-column">
          {!selected ? <p className="enrollments-message">Chọn yêu cầu để xem lịch sử trao đổi.</p> : <article className="support-thread-card">
            <div className="support-thread-heading">
              <div>
                <p className="eyebrow">{categoryLabels[selected.category]} · {selected.requester.fullName}</p>
                <h3>{selected.subject}</h3>
                <p className="enrollments-message">
                  Tạo lúc {formatDate(selected.createdAt)} · cập nhật {formatDate(selected.updatedAt)}
                  {selectedRouting ? ` · Bộ phận: ${selectedRouting.label}` : ''}
                </p>
              </div>
              <span className={`support-status-badge status-${selected.status.toLowerCase()}`}>{statusLabels[selected.status]}</span>
            </div>
            {isStaff && <form className="support-status-form" onSubmit={handleStatus}><div className="v2-status-field"><label htmlFor="support-next-status">Cập nhật trạng thái</label><select id="support-next-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value as SupportTicketStatus)}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><button className="v2-btn v2-btn-secondary" disabled={isSaving} type="submit">Lưu trạng thái</button></form>}
            <ol className="support-message-list">{selected.messages?.map((message) => <li key={message.id} className={`${message.isSystemEvent ? 'is-system' : ''}${message.isInternal ? ' is-internal' : ''}`}><div className="support-message-meta"><strong>{message.isSystemEvent ? 'Lịch sử xử lý' : message.sender.fullName}{message.isInternal ? ' · Nội bộ' : ''}</strong><time dateTime={message.createdAt}>{formatDate(message.createdAt)}</time></div><p>{message.body}</p></li>)}</ol>
            {selected.status !== 'CLOSED' && <form className="support-reply-form" onSubmit={handleReply}><label htmlFor="support-reply">{isStaff ? 'Phản hồi hoặc ghi chú' : 'Phản hồi'}</label><textarea id="support-reply" required maxLength={5000} rows={3} value={reply} onChange={(event) => setReply(event.target.value)} />{isStaff && <label className="support-internal-toggle"><input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} /> Ghi chú chỉ nhân viên nhìn thấy</label>}<button className="primary-button" type="submit" disabled={isSaving}>{internal ? 'Lưu ghi chú' : 'Gửi phản hồi'}</button></form>}
            {selected.status === 'CLOSED' && <p className="enrollments-message">Yêu cầu đã đóng. Lịch sử vẫn được lưu để tra cứu.</p>}
          </article>}
        </div>
      </div>
      <section className="support-faq-section" aria-labelledby="support-faq-heading">
        <div>
          <h3 id="support-faq-heading">Câu hỏi thường gặp</h3>
          <p className="enrollments-message">Gợi ý từ FAQ biên soạn sẵn theo vai trò (không dùng AI).</p>
        </div>
        <div className="support-faq-list">{faqs.map((faq) => <details key={faq.id}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}</div>
      </section>
    </section>
  )
}
