import { useEffect, useMemo, useState } from 'react'
import { downloadCsv } from './csv'
import {
  filterAcademicReportClasses,
  getAcademicReport,
  summarizeAcademicLearning,
  type AcademicReport,
} from './reports'

const classStatusLabels: Record<string, string> = {
  PLANNED: 'Đã lên kế hoạch',
  OPEN: 'Đang mở ghi danh',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
}

function formatAmount(amount: string, currency: string) {
  try {
    return `${new Intl.NumberFormat('vi-VN').format(BigInt(amount))} ${currency}`
  } catch {
    return `${amount} ${currency}`
  }
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

export default function StaffAcademicReports({
  accessToken,
}: {
  accessToken: string
}) {
  const [report, setReport] = useState<AcademicReport | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  useEffect(() => {
    let isActive = true
    getAcademicReport(accessToken)
      .then((result) => {
        if (isActive) setReport(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải báo cáo đào tạo',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken])

  const filteredClasses = useMemo(
    () => filterAcademicReportClasses(report?.classes ?? [], { query, status: statusFilter }),
    [report, query, statusFilter],
  )
  const learningTotals = useMemo(
    () => summarizeAcademicLearning(filteredClasses),
    [filteredClasses],
  )

  const totals = useMemo(() => {
    const classes = filteredClasses
    const attendanceMarked = classes.reduce(
      (sum, item) => sum + item.attendance.marked,
      0,
    )
    const attended = classes.reduce(
      (sum, item) => sum + item.attendance.present + item.attendance.late,
      0,
    )
    const gradedCount = classes.reduce(
      (sum, item) => sum + item.progress.gradedEnrollmentCount,
      0,
    )
    const scoreTotal = classes.reduce(
      (sum, item) =>
        sum + (item.progress.averageScore ?? 0) * item.progress.gradedEnrollmentCount,
      0,
    )

    return {
      classCount: classes.length,
      enrollmentCount: classes.reduce((sum, item) => sum + item.enrollmentCount, 0),
      sessionCount: classes.reduce((sum, item) => sum + item.sessionCount, 0),
      attendanceRate:
        attendanceMarked > 0
          ? Math.round((attended / attendanceMarked) * 10000) / 100
          : null,
      averageScore: gradedCount > 0 ? scoreTotal / gradedCount : null,
    }
  }, [filteredClasses])

  function exportReport() {
    if (!report || filteredClasses.length === 0) return
    const headers = [
      'Mã khóa học',
      'Khóa học',
      'Mã lớp',
      'Lớp học',
      'Trạng thái lớp',
      'Giáo viên',
      'Ngày bắt đầu',
      'Ngày kết thúc',
      'Sĩ số',
      'Sức chứa',
      'Số buổi',
      'Có mặt',
      'Đi trễ',
      'Vắng',
      'Có phép',
      'Chưa điểm danh',
      'Tỷ lệ có mặt hoặc đi trễ (%)',
      'Số bài đánh giá',
      'Số học viên đã có điểm',
      'Điểm trung bình / 10',
      'Tài liệu đã công bố',
      'Bài tập đã công bố',
      'Lượt nộp bài tập',
      'Lượt học viên tham gia bài tập',
      'Tỷ lệ tham gia bài tập (%)',
      'Bài kiểm tra đã công bố',
      'Lượt làm bài đã nộp',
      'Lượt học viên tham gia kiểm tra',
      'Tỷ lệ tham gia kiểm tra (%)',
      'Phiếu đã thu',
      'Phiếu chờ',
      'Tiền tệ',
      'Tổng đã thu',
    ]
    const rows = filteredClasses.flatMap((item) => {
      const currencies = item.fees.paidByCurrency.length
        ? item.fees.paidByCurrency
        : [{ currency: '', count: 0, amount: '0' }]
      return currencies.map((fee) => [
        item.courseCode,
        item.courseName,
        item.classCode,
        item.className,
        classStatusLabels[item.status] ?? item.status,
        item.teacherName ?? '',
        item.startDate,
        item.endDate,
        item.enrollmentCount,
        item.capacity,
        item.sessionCount,
        item.attendance.present,
        item.attendance.late,
        item.attendance.absent,
        item.attendance.excused,
        item.attendance.unmarked,
        item.attendance.ratePercent ?? '',
        item.progress.assessmentCount,
        item.progress.gradedEnrollmentCount,
        item.progress.averageScore ?? '',
        item.learning.materialCount,
        item.learning.publishedAssignmentCount,
        item.learning.assignmentSubmissionCount,
        item.learning.assignmentParticipantCount,
        item.learning.assignmentCompletionRatePercent ?? '',
        item.learning.publishedQuizCount,
        item.learning.quizAttemptCount,
        item.learning.quizParticipantCount,
        item.learning.quizCompletionRatePercent ?? '',
        item.fees.paidCount,
        item.fees.pendingCount,
        fee.currency,
        fee.amount,
      ])
    })
    downloadCsv('bao-cao-dao-tao.csv', headers, rows)
  }

  return (
    <section className="enrollments-panel" aria-labelledby="academic-report-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">BÁO CÁO ĐÀO TẠO</p>
          <h2 id="academic-report-title">Tình hình lớp học</h2>
        </div>
        <button
          className="secondary-button attendance-export-button"
          type="button"
          onClick={exportReport}
          disabled={!report || filteredClasses.length === 0 || isLoading}
        >
          Xuất CSV
        </button>
      </div>

      <p className="enrollments-message">
        Tổng hợp sĩ số, chuyên cần, kết quả, hoạt động LMS và học phí của từng lớp.
        Chỉ tính học viên có ghi danh đã xác nhận hoặc hoàn thành; bài tập và bài kiểm tra chỉ tính nội dung đã công bố.
      </p>

      {report && (
        <div className="class-form academic-report-filters" aria-label="Lọc báo cáo đào tạo">
          <div>
            <label htmlFor="academic-report-query">Tìm khóa học, lớp hoặc giáo viên</label>
            <input
              id="academic-report-query"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nhập mã hoặc tên"
            />
          </div>
          <div>
            <label htmlFor="academic-report-status">Trạng thái lớp</label>
            <select
              id="academic-report-status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">Tất cả trạng thái</option>
              {Object.entries(classStatusLabels).map(([status, label]) => (
                <option key={status} value={status}>{label}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="enrollments-message" role="status">Đang tải báo cáo đào tạo…</p>
      ) : report && (
        <>
          <div className="admin-metric-grid payment-report-metrics" aria-label="Tổng quan đào tạo">
            <article className="admin-metric">
              <span>Số lớp</span>
              <strong>{totals.classCount}</strong>
            </article>
            <article className="admin-metric">
              <span>Ghi danh đang học / hoàn thành</span>
              <strong>{totals.enrollmentCount}</strong>
            </article>
            <article className="admin-metric">
              <span>Buổi học đã tạo</span>
              <strong>{totals.sessionCount}</strong>
            </article>
            <article className="admin-metric">
              <span>Tỷ lệ có mặt hoặc đi trễ</span>
              <strong>{totals.attendanceRate === null ? '—' : `${totals.attendanceRate}%`}</strong>
              <small>Tính trên các lượt đã điểm danh</small>
            </article>
            <article className="admin-metric">
              <span>Điểm trung bình hiện có</span>
              <strong>{totals.averageScore === null ? '—' : totals.averageScore.toFixed(2)}</strong>
              <small>Quy đổi thang 10</small>
            </article>
          </div>

          <div className="admin-metric-grid payment-report-metrics" aria-label="Tổng quan hoạt động LMS">
            <article className="admin-metric">
              <span>Tài liệu đã công bố</span>
              <strong>{learningTotals.materialCount}</strong>
              <small>Trong các lớp đang hiển thị</small>
            </article>
            <article className="admin-metric">
              <span>Bài tập đã công bố</span>
              <strong>{learningTotals.publishedAssignmentCount}</strong>
              <small>{learningTotals.assignmentSubmissionCount} lượt nộp · {learningTotals.assignmentParticipantCount} lượt học viên/bài</small>
            </article>
            <article className="admin-metric">
              <span>Tham gia bài tập</span>
              <strong>{learningTotals.assignmentCompletionRatePercent === null ? '—' : `${learningTotals.assignmentCompletionRatePercent}%`}</strong>
              <small>{learningTotals.assignmentParticipantCount} / {learningTotals.assignmentOpportunityCount} lượt học viên/bài</small>
            </article>
            <article className="admin-metric">
              <span>Bài kiểm tra đã công bố</span>
              <strong>{learningTotals.publishedQuizCount}</strong>
              <small>{learningTotals.quizAttemptCount} lượt đã nộp · {learningTotals.quizParticipantCount} lượt học viên/bài</small>
            </article>
            <article className="admin-metric">
              <span>Tham gia kiểm tra</span>
              <strong>{learningTotals.quizCompletionRatePercent === null ? '—' : `${learningTotals.quizCompletionRatePercent}%`}</strong>
              <small>{learningTotals.quizParticipantCount} / {learningTotals.quizOpportunityCount} lượt học viên/bài</small>
            </article>
          </div>

          <div className="payment-report-results">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">CHI TIẾT THEO LỚP</p>
                <h3>Tiến độ và vận hành lớp</h3>
              </div>
              <span className="enrollment-count">
                {filteredClasses.length} / {report.classes.length}
              </span>
            </div>

            {filteredClasses.length === 0 ? (
              <p className="enrollments-message">
                {report.classes.length === 0
                  ? 'Chưa có lớp học nào trong hệ thống.'
                  : 'Không tìm thấy lớp phù hợp với bộ lọc.'}
              </p>
            ) : (
              <div className="payment-report-table-wrap">
                <table className="payment-report-table academic-report-table">
                  <thead>
                    <tr>
                      <th scope="col">Khóa học / lớp</th>
                      <th scope="col">Trạng thái / giáo viên</th>
                      <th scope="col">Sĩ số</th>
                      <th scope="col">Buổi học</th>
                      <th scope="col">Chuyên cần</th>
                      <th scope="col">Điểm</th>
                      <th scope="col">Hoạt động LMS</th>
                      <th scope="col">Học phí đã thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClasses.map((item) => (
                      <tr key={item.classId}>
                        <td>
                          <strong>{item.courseCode} · {item.classCode}</strong>
                          <span>{item.courseName} — {item.className}</span>
                          <span>{formatDate(item.startDate)} – {formatDate(item.endDate)}</span>
                        </td>
                        <td>
                          <strong>{classStatusLabels[item.status] ?? item.status}</strong>
                          <span>{item.teacherName ?? 'Chưa phân công giáo viên'}</span>
                        </td>
                        <td>{item.enrollmentCount} / {item.capacity}</td>
                        <td>{item.sessionCount}</td>
                        <td>
                          {item.attendance.ratePercent === null
                            ? 'Chưa có dữ liệu'
                            : `${item.attendance.ratePercent}%`}
                          <span>
                            Có mặt {item.attendance.present} · Trễ {item.attendance.late}
                            {' · '}Vắng {item.attendance.absent} · Phép {item.attendance.excused}
                            {item.attendance.unmarked > 0 && ` · Chưa ghi ${item.attendance.unmarked}`}
                          </span>
                        </td>
                        <td>
                          {item.progress.averageScore === null
                            ? 'Chưa có điểm'
                            : `${item.progress.averageScore.toFixed(2)} / 10`}
                          <span>
                            {item.progress.gradedEnrollmentCount} học viên có điểm ·{' '}
                            {item.progress.assessmentCount} bài đánh giá
                          </span>
                        </td>
                        <td>
                          <strong>{item.learning.materialCount} tài liệu · {item.learning.publishedAssignmentCount} bài tập · {item.learning.publishedQuizCount} bài kiểm tra</strong>
                          <span>{item.learning.assignmentSubmissionCount} lượt nộp bài tập, {item.learning.quizAttemptCount} lượt kiểm tra đã nộp</span>
                          <span>Tỷ lệ tham gia: bài tập {item.learning.assignmentCompletionRatePercent === null ? 'chưa có dữ liệu' : `${item.learning.assignmentCompletionRatePercent}%`}, kiểm tra {item.learning.quizCompletionRatePercent === null ? 'chưa có dữ liệu' : `${item.learning.quizCompletionRatePercent}%`}</span>
                        </td>
                        <td>
                          {item.fees.paidByCurrency.length === 0
                            ? 'Chưa ghi nhận'
                            : item.fees.paidByCurrency.map((fee) => (
                                <span key={fee.currency}>
                                  {formatAmount(fee.amount, fee.currency)} ({fee.count} phiếu)
                                </span>
                              ))}
                          {item.fees.pendingCount > 0 && (
                            <span>{item.fees.pendingCount} phiếu đang chờ</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
