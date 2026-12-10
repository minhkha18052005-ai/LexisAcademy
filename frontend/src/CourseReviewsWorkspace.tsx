import { useEffect, useState, type FormEvent } from 'react'
import { RatingDistributionChart } from './components/ui/Charts'
import {
  getCourseReviews,
  getMyCourseReviews,
  saveCourseReview,
  type StaffCourseReviewItem,
  type StudentCourseReviewItem,
} from './courseReviews'

type Role = 'STUDENT' | 'ADMIN' | 'TRAINING_STAFF'

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value))
}

export default function CourseReviewsWorkspace({ accessToken, role }: { accessToken: string; role: Role }) {
  const isStaff = role !== 'STUDENT'
  const [studentItems, setStudentItems] = useState<StudentCourseReviewItem[]>([])
  const [staffItems, setStaffItems] = useState<StaffCourseReviewItem[]>([])
  const [drafts, setDrafts] = useState<Record<string, { rating: string; comment: string }>>({})
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function loadStaff(targetPage = page) {
    const result = await getCourseReviews(accessToken, { page: targetPage, pageSize: 10 })
    setStaffItems(result.items)
    setPage(result.page)
    setTotal(result.total)
    setTotalPages(result.totalPages)
  }

  useEffect(() => {
    let active = true
    const load = isStaff
      ? getCourseReviews(accessToken, { page: 1, pageSize: 10 }).then((result) => {
        if (!active) return
        setStaffItems(result.items); setPage(result.page); setTotal(result.total); setTotalPages(result.totalPages)
      })
      : getMyCourseReviews(accessToken).then((items) => {
        if (!active) return
        setStudentItems(items)
        setDrafts(Object.fromEntries(items.map((item) => [item.enrollmentId, {
          rating: String(item.review?.rating ?? 5),
          comment: item.review?.comment ?? '',
        }])))
      })
    load.catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải đánh giá khóa học')
    }).finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [accessToken, isStaff])

  async function handleSave(event: FormEvent<HTMLFormElement>, item: StudentCourseReviewItem) {
    event.preventDefault()
    const draft = drafts[item.enrollmentId] ?? { rating: '5', comment: '' }
    setSavingId(item.enrollmentId); setError(''); setNotice('')
    try {
      await saveCourseReview(accessToken, item.enrollmentId, { rating: Number(draft.rating), comment: draft.comment.trim() })
      const next = await getMyCourseReviews(accessToken)
      setStudentItems(next)
      setDrafts(Object.fromEntries(next.map((entry) => [entry.enrollmentId, {
        rating: String(entry.review?.rating ?? 5), comment: entry.review?.comment ?? '',
      }])))
      setNotice(`Đã lưu đánh giá cho lớp ${item.trainingClass.code}.`)
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Không thể lưu đánh giá khóa học')
    } finally { setSavingId('') }
  }

  return (
    <section className="course-reviews-page" aria-labelledby="course-reviews-heading">
      <p className="eyebrow">PHẢN HỒI HỌC TẬP</p>
      <div className="section-heading">
        <div>
          <h2 id="course-reviews-heading">Đánh giá khóa học</h2>
          <p className="quick-help-intro">{isStaff ? 'Xem phản hồi do học viên gửi sau khi hoàn thành lớp.' : 'Chia sẻ trải nghiệm sau khi lớp học đã hoàn thành. Bạn có thể cập nhật đánh giá của mình.'}</p>
        </div>
        <span className="feature-count">{isStaff ? `${total} đánh giá` : `${studentItems.length} lớp`}</span>
      </div>
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {notice && <p className="form-message form-success" role="status">{notice}</p>}
      {isLoading ? <p className="enrollments-message">Đang tải đánh giá…</p> : isStaff ? (
        staffItems.length === 0 ? <p className="enrollments-message">Chưa có đánh giá khóa học nào.</p> : <>
          <section className="v2-chart-panel" style={{ marginBottom: 14 }} aria-label="Phân bố đánh giá sao">
            <div className="v2-chart-panel-head"><h3>Phân bố đánh giá</h3></div>
            <RatingDistributionChart ratings={staffItems.map((i) => i.rating)} />
          </section>
          <ul className="course-review-list">
            {staffItems.map((item) => <li className="course-review-card" key={item.id}>
              <div className="course-review-heading">
                <div><p className="eyebrow">{item.enrollment.trainingClass.code}</p><h3>{item.enrollment.trainingClass.course.name} · {item.enrollment.trainingClass.name}</h3></div>
                <span className="course-review-rating" aria-label={`${item.rating} trên 5 điểm`}>{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)} <strong>{item.rating}/5</strong></span>
              </div>
              <p className="course-review-meta">Học viên: {item.enrollment.student.fullName} · Gửi ngày {formatDate(item.createdAt)}</p>
              <p className="course-review-comment">{item.comment || 'Học viên không để lại nhận xét.'}</p>
            </li>)}
          </ul>
          {totalPages > 1 && <nav className="admission-pagination" aria-label="Trang đánh giá khóa học">
            <button className="secondary-button" type="button" disabled={page <= 1} onClick={() => { void loadStaff(page - 1).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Không thể tải trang trước')) }}>Trước</button>
            <span>Trang {page} / {totalPages}</span>
            <button className="secondary-button" type="button" disabled={page >= totalPages} onClick={() => { void loadStaff(page + 1).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Không thể tải trang tiếp')) }}>Tiếp</button>
          </nav>}
        </>
      ) : studentItems.length === 0 ? <p className="enrollments-message">Chưa có lớp học hoàn thành đủ điều kiện để đánh giá.</p> : (
        <ul className="course-review-list">
          {studentItems.map((item) => {
            const draft = drafts[item.enrollmentId] ?? { rating: '5', comment: '' }
            return <li className="course-review-card" key={item.enrollmentId}>
              <div className="course-review-heading">
                <div><p className="eyebrow">{item.trainingClass.code}</p><h3>{item.trainingClass.course.name} · {item.trainingClass.name}</h3></div>
                <span className={`support-status-badge ${item.review ? 'status-resolved' : 'status-open'}`}>{item.review ? 'Đã đánh giá' : 'Chưa đánh giá'}</span>
              </div>
              <p className="course-review-meta">Lớp kết thúc ngày {formatDate(item.trainingClass.endDate)}</p>
              <form className="course-review-form" onSubmit={(event) => { void handleSave(event, item) }}>
                <label htmlFor={`review-rating-${item.enrollmentId}`}>Mức độ hài lòng (1–5 sao)</label>
                <select id={`review-rating-${item.enrollmentId}`} value={draft.rating} onChange={(event) => setDrafts((current) => ({ ...current, [item.enrollmentId]: { ...draft, rating: event.target.value } }))}>
                  <option value="5">5 sao · Rất hài lòng</option><option value="4">4 sao · Hài lòng</option><option value="3">3 sao · Bình thường</option><option value="2">2 sao · Chưa hài lòng</option><option value="1">1 sao · Không hài lòng</option>
                </select>
                <label htmlFor={`review-comment-${item.enrollmentId}`}>Nhận xét (không bắt buộc)</label>
                <textarea id={`review-comment-${item.enrollmentId}`} maxLength={2000} rows={3} value={draft.comment} onChange={(event) => setDrafts((current) => ({ ...current, [item.enrollmentId]: { ...draft, comment: event.target.value } }))} />
                <button className="primary-button" type="submit" disabled={savingId === item.enrollmentId}>{savingId === item.enrollmentId ? 'Đang lưu…' : item.review ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}</button>
              </form>
            </li>
          })}
        </ul>
      )}
    </section>
  )
}
