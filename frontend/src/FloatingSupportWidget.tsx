import { useEffect, useState, type FormEvent } from 'react'
import { SupportBubbleIcon } from './components/ui/Icons'
import type { PortalPage } from './portalFeatures'
import {
  createSupportTicket,
  getSupportTickets,
  type SupportTicket,
  type SupportTicketCategory,
  type SupportTicketStatus,
} from './support'
import {
  resolveSupportDepartmentClient,
  searchCuratedFaq,
} from './supportRouting'

type Props = {
  accessToken: string
  role: 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'
  onNavigate: (page: PortalPage) => void
}

const categoryOptions: Array<{ value: SupportTicketCategory; label: string }> = [
  { value: 'ACCOUNT', label: 'Tài khoản & Kỹ thuật' },
  { value: 'TRAINING', label: 'Khóa học & Ghi danh' },
  { value: 'CLASS_SCHEDULE', label: 'Lịch học & Phòng học' },
  { value: 'ATTENDANCE', label: 'Điểm danh, Nghỉ & Học bù' },
  { value: 'PAYMENT', label: 'Học phí & Thanh toán' },
  { value: 'LEARNING', label: 'Học tập & Chứng nhận' },
  { value: 'OTHER', label: 'Khác' },
]

const statusLabels: Record<SupportTicketStatus, string> = {
  OPEN: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  WAITING_ON_USER: 'Chờ phản hồi',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
}

export default function FloatingSupportWidget({ accessToken, role, onNavigate }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'faq' | 'create' | 'history'>('faq')
  const [faqQuery, setFaqQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState<SupportTicketCategory>(
    role === 'TRAINING_STAFF' ? 'ACCOUNT' : 'TRAINING',
  )
  const [body, setBody] = useState('')
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [isLoadingTickets, setIsLoadingTickets] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const filteredFaqs = searchCuratedFaq(faqQuery)
  const routingPreview = resolveSupportDepartmentClient(category, subject, body)

  useEffect(() => {
    if (!isOpen || activeTab !== 'history') return
    let active = true
    void getSupportTickets(accessToken, { page: 1, pageSize: 6 })
      .then((result) => {
        if (active) setTickets(result.items)
      })
      .catch(() => {
        if (active) setError('Không tải được lịch sử yêu cầu hỗ trợ.')
      })
      .finally(() => {
        if (active) setIsLoadingTickets(false)
      })
    return () => { active = false }
  }, [accessToken, isOpen, activeTab])

  useEffect(() => {
    if (!isOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen])

  async function handleCreateTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSubmitting(true)
    setError('')
    setNotice('')
    try {
      await createSupportTicket(accessToken, {
        subject: subject.trim(),
        category,
        body: body.trim(),
      })
      setSubject('')
      setBody('')
      setNotice(`Đã gửi yêu cầu tới ${routingPreview.label}.`)
      setIsLoadingTickets(true)
      setActiveTab('history')
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Không thể gửi yêu cầu hỗ trợ.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="v2-floating-support">
      {isOpen && (
        <section
          className="v2-support-popover"
          role="dialog"
          aria-label="Hỗ trợ nhanh Lexis Academy"
        >
          <div className="v2-support-popover-header">
            <div>
              <strong>Hỗ trợ nhanh</strong>
              <span>FAQ biên soạn sẵn & Ticket theo bộ phận</span>
            </div>
            <button
              type="button"
              className="v2-btn v2-btn-icon v2-btn-ghost"
              aria-label="Đóng hộp hỗ trợ"
              onClick={() => setIsOpen(false)}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="v2-support-popover-tabs" role="tablist" aria-label="Chế độ hỗ trợ">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'faq'}
              className={`v2-support-tab${activeTab === 'faq' ? ' is-active' : ''}`}
              onClick={() => { setActiveTab('faq'); setError('') }}
            >
              FAQ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'create'}
              className={`v2-support-tab${activeTab === 'create' ? ' is-active' : ''}`}
              onClick={() => { setActiveTab('create'); setError('') }}
            >
              Gửi Ticket
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              className={`v2-support-tab${activeTab === 'history' ? ' is-active' : ''}`}
              onClick={() => { setIsLoadingTickets(true); setActiveTab('history'); setError('') }}
            >
              Lịch sử
            </button>
          </div>

          <div className="v2-support-popover-body">
            {error && <p className="form-message form-error" role="alert">{error}</p>}
            {notice && <p className="form-message form-success" role="status">{notice}</p>}

            {activeTab === 'faq' && (
              <div className="v2-support-faq-pane">
                <p className="v2-support-no-ai-note">
                  Gợi ý từ FAQ biên soạn sẵn (không dùng AI).
                </p>
                <input
                  type="search"
                  className="v2-support-search"
                  value={faqQuery}
                  onChange={(event) => setFaqQuery(event.target.value)}
                  placeholder="Tìm: học phí, VietQR, xin nghỉ, lịch học..."
                  aria-label="Tìm câu hỏi thường gặp"
                />
                {filteredFaqs.length === 0 ? (
                  <div className="v2-support-empty">
                    <p>Không tìm thấy câu hỏi phù hợp.</p>
                    <button
                      type="button"
                      className="v2-btn v2-btn-secondary"
                      onClick={() => {
                        setSubject(faqQuery.trim())
                        setActiveTab('create')
                      }}
                    >
                      Chuyển sang gửi yêu cầu hỗ trợ
                    </button>
                  </div>
                ) : (
                  <div className="v2-support-faq-list">
                    {filteredFaqs.map((faq) => (
                      <details key={faq.id} className="v2-support-faq-item">
                        <summary>
                          <span className="v2-support-topic-pill">{faq.topic}</span>
                          <span>{faq.question}</span>
                        </summary>
                        <p>{faq.answer}</p>
                        <button
                          type="button"
                          className="v2-notif-text-action"
                          onClick={() => {
                            setCategory(faq.category)
                            setSubject(`Cần hỗ trợ thêm: ${faq.topic}`)
                            setActiveTab('create')
                          }}
                        >
                          Vẫn cần hỗ trợ? Gửi ticket →
                        </button>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'create' && (
              <form className="v2-support-form" onSubmit={handleCreateTicket}>
                <label htmlFor="widget-support-category">Chủ đề</label>
                <select
                  id="widget-support-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value as SupportTicketCategory)}
                >
                  {categoryOptions.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>

                <label htmlFor="widget-support-subject">Tiêu đề *</label>
                <input
                  id="widget-support-subject"
                  required
                  minLength={3}
                  maxLength={160}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="Tóm tắt ngắn vấn đề cần hỗ trợ"
                />

                <label htmlFor="widget-support-body">Nội dung *</label>
                <textarea
                  id="widget-support-body"
                  required
                  rows={3}
                  maxLength={5000}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder="Mô tả màn hình, lớp học hoặc thông tin liên quan..."
                />

                <div className={`v2-routing-preview is-${routingPreview.department.toLowerCase()}`}>
                  <span>Bộ phận tiếp nhận:</span>
                  <strong>{routingPreview.label}</strong>
                </div>

                <button
                  type="submit"
                  className="v2-btn v2-btn-primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Đang gửi…' : 'Gửi yêu cầu hỗ trợ'}
                </button>
              </form>
            )}

            {activeTab === 'history' && (
              <div className="v2-support-history-pane">
                {isLoadingTickets ? (
                  <p className="v2-notif-empty">Đang tải lịch sử…</p>
                ) : tickets.length === 0 ? (
                  <p className="v2-notif-empty">Chưa có yêu cầu hỗ trợ nào.</p>
                ) : (
                  <ul className="v2-support-history-list">
                    {tickets.map((ticket) => {
                      const dept = resolveSupportDepartmentClient(ticket.category, ticket.subject)
                      return (
                        <li key={ticket.id} className="v2-support-history-item">
                          <div>
                            <strong>{ticket.subject}</strong>
                            <small>{dept.label}</small>
                          </div>
                          <span className={`support-status-badge status-${ticket.status.toLowerCase()}`}>
                            {statusLabels[ticket.status]}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="v2-support-popover-footer">
            <button
              type="button"
              className="v2-notif-footer-btn"
              onClick={() => {
                setIsOpen(false)
                onNavigate('support-center')
              }}
            >
              Mở Trung tâm hỗ trợ đầy đủ →
            </button>
          </div>
        </section>
      )}

      <button
        type="button"
        className="v2-floating-support-btn"
        aria-expanded={isOpen}
        aria-label="Mở hộp hỗ trợ nhanh"
        title="Hỗ trợ nhanh & Gửi Ticket"
        onClick={() => setIsOpen((open) => {
          const next = !open
          if (next && activeTab === 'history') setIsLoadingTickets(true)
          return next
        })}
      >
        <SupportBubbleIcon />
        <span>Hỗ trợ</span>
      </button>
    </div>
  )
}
