import { useEffect, useState } from 'react'
import { getAdminOverview, type AdminOverview as Overview } from './admin'
import { getAcademicReport, type AcademicReport } from './reports'

const roleLabels: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  TRAINING_STAFF: 'Nhân viên đào tạo',
  TEACHER: 'Giáo viên',
  PARENT: 'Phụ huynh',
  STUDENT: 'Học viên',
}

function formatAmount(amount: string, currency: string) {
  try {
    return `${new Intl.NumberFormat('vi-VN').format(BigInt(amount))} ${currency}`
  } catch {
    return `${amount} ${currency}`
  }
}

async function loadDashboardData(accessToken: string) {
  const [overviewResult, academicResult] = await Promise.allSettled([
    getAdminOverview(accessToken),
    getAcademicReport(accessToken),
  ])

  const errors: string[] = []
  if (overviewResult.status === 'rejected') {
    errors.push(overviewResult.reason instanceof Error
      ? `Số liệu quản trị: ${overviewResult.reason.message}`
      : 'Không thể tải số liệu quản trị')
  }
  if (academicResult.status === 'rejected') {
    errors.push(academicResult.reason instanceof Error
      ? `Báo cáo đào tạo: ${academicResult.reason.message}`
      : 'Không thể tải báo cáo đào tạo')
  }

  return {
    overview: overviewResult.status === 'fulfilled' ? overviewResult.value : null,
    academic: academicResult.status === 'fulfilled' ? academicResult.value : null,
    error: errors.join(' '),
  }
}

export default function AdminOverview({ accessToken }: { accessToken: string }) {
  const [overview, setOverview] = useState<Overview | null>(null)
  const [academic, setAcademic] = useState<AcademicReport | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isActive = true
    void loadDashboardData(accessToken).then((result) => {
      if (!isActive) return
      setOverview(result.overview)
      setAcademic(result.academic)
      setError(result.error)
    }).finally(() => {
      if (isActive) setIsLoading(false)
    })

    return () => {
      isActive = false
    }
  }, [accessToken])

  async function refreshOverview() {
    setError('')
    setIsLoading(true)
    const result = await loadDashboardData(accessToken)
    setOverview(result.overview)
    setAcademic(result.academic)
    setError(result.error)
    setIsLoading(false)
  }

  const students = overview?.accounts.byRole.find(({ role }) => role === 'STUDENT')
  const feesByCurrency = academic?.summary.fees.paidByCurrency ?? []

  return (
    <section className="enrollments-panel" aria-labelledby="admin-overview-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">QUẢN TRỊ HỆ THỐNG</p>
          <h2 id="admin-overview-title">Tổng quan trung tâm</h2>
        </div>
        <button
          className="secondary-button attendance-export-button"
          type="button"
          onClick={refreshOverview}
          disabled={isLoading}
        >
          {isLoading ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {isLoading && !overview && !academic ? (
        <p className="enrollments-message" role="status">Đang tải số liệu…</p>
      ) : (overview || academic) && (
        <>
          <div className="admin-metric-grid" aria-label="Chỉ số tổng quan">
            <article className="admin-metric"><span>Tài khoản đang hoạt động</span><strong>{overview?.accounts.active ?? '—'}</strong><small>{overview ? `${overview.accounts.total} tổng · ${overview.accounts.inactive} đã tạm khóa` : 'Không tải được số liệu tài khoản'}</small></article>
            <article className="admin-metric"><span>Tổng số học viên</span><strong>{students?.total ?? '—'}</strong><small>{students ? `${students.active} đang hoạt động · ${students.total - students.active} đã tạm khóa` : 'Không tải được số liệu học viên'}</small></article>
            <article className="admin-metric"><span>Khóa học đang hoạt động</span><strong>{overview?.activeCourses ?? '—'}</strong></article>
            <article className="admin-metric"><span>Tổng số lớp</span><strong>{overview?.classes.total ?? '—'}</strong></article>
            <article className="admin-metric"><span>Lớp đã lên kế hoạch</span><strong>{overview?.classes.planned ?? '—'}</strong></article>
            <article className="admin-metric"><span>Lớp đang mở</span><strong>{overview?.classes.open ?? '—'}</strong></article>
            <article className="admin-metric"><span>Lớp đang diễn ra</span><strong>{overview?.classes.inProgress ?? '—'}</strong></article>
            <article className="admin-metric"><span>Lớp đã hoàn thành</span><strong>{overview?.classes.completed ?? '—'}</strong></article>
            <article className="admin-metric"><span>Lớp đã hủy</span><strong>{overview?.classes.cancelled ?? '—'}</strong></article>
            <article className="admin-metric"><span>Ghi danh đã xác nhận / hoàn thành</span><strong>{academic?.summary.enrollmentCount ?? '—'}</strong></article>
            <article className="admin-metric"><span>Ghi danh chờ xử lý</span><strong>{overview?.operations.pendingEnrollments ?? '—'}</strong></article>
            <article className="admin-metric"><span>Tỷ lệ chuyên cần</span><strong>{academic?.summary.attendance.ratePercent == null ? '—' : `${academic.summary.attendance.ratePercent}%`}</strong><small>{academic ? `${academic.summary.attendance.marked} lượt đã điểm danh` : 'Báo cáo chưa tải được'}</small></article>
            <article className="admin-metric"><span>Điểm trung bình quy đổi / 10</span><strong>{academic?.summary.progress.averageScore == null ? '—' : academic.summary.progress.averageScore.toFixed(2)}</strong><small>{academic ? `${academic.summary.progress.gradedEnrollmentCount} lượt ghi danh có điểm` : 'Báo cáo chưa tải được'}</small></article>
            <article className="admin-metric"><span>Phiếu học phí đã thu</span><strong>{academic?.summary.fees.paidCount ?? '—'}</strong><small>{academic ? feesByCurrency.map(({ currency, amount }) => formatAmount(amount, currency)).join(' · ') || 'Chưa có khoản thu' : 'Báo cáo chưa tải được'}</small></article>
            <article className="admin-metric"><span>Phiếu học phí đang chờ</span><strong>{academic?.summary.fees.pendingCount ?? overview?.operations.pendingPayments ?? '—'}</strong></article>
          </div>

          {overview && <div className="admin-role-summary">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">TÀI KHOẢN</p>
                <h3>Phân bổ theo vai trò</h3>
              </div>
              <span className="enrollment-count">{overview.accounts.total}</span>
            </div>
            <ul className="admin-role-list">
              {overview.accounts.byRole.map(({ role, total, active }) => (
                <li key={role}>
                  <span>{roleLabels[role] ?? role}</span>
                  <span className="admin-role-counts"><strong>{total}</strong><small>{active} đang hoạt động</small></span>
                </li>
              ))}
            </ul>
          </div>}
        </>
      )}
    </section>
  )
}
