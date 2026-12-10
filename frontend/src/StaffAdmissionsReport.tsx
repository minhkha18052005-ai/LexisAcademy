import { useEffect, useState, type FormEvent } from 'react'
import { FunnelChart, HorizontalBarChart } from './components/ui/Charts'
import { downloadCsv } from './csv'
import {
  getAdmissionsReport,
  type AdmissionsPipelineActivityType,
  type AdmissionsReport,
  type AdmissionsReportStatus,
} from './reports'

const statusLabels: Record<AdmissionsReportStatus, string> = {
  NEW: 'Mới tiếp nhận',
  CONTACTED: 'Đã liên hệ',
  TRIAL_SCHEDULED: 'Đã xếp lịch học thử',
  TRIAL_COMPLETED: 'Đã học thử',
  PLACEMENT_ASSESSED: 'Đã đánh giá đầu vào',
  ENROLLMENT_PENDING: 'Chờ hoàn tất ghi danh',
  ENROLLED: 'Đã ghi danh',
  LOST: 'Không tiếp tục',
}

const activityLabels: Record<AdmissionsPipelineActivityType, string> = {
  CONSULTATION: 'Tư vấn đã ghi nhận',
  TRIAL_SCHEDULED: 'Lịch học thử đã xếp',
  TRIAL_COMPLETED: 'Học thử đã hoàn tất',
  PLACEMENT_ASSESSED: 'Đánh giá đầu vào đã ghi nhận',
  ENROLLMENT_LINKED: 'Hồ sơ đã liên kết ghi danh',
}

function dateInputValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function displayDate(value: string) {
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

export default function StaffAdmissionsReport({ accessToken }: { accessToken: string }) {
  const [to, setTo] = useState(() => dateInputValue(new Date()))
  const [from, setFrom] = useState(() => {
    const start = new Date()
    start.setDate(start.getDate() - 29)
    return dateInputValue(start)
  })
  const [report, setReport] = useState<AdmissionsReport | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadReport(start: string, end: string) {
    setIsLoading(true)
    setError('')
    setReport(null)
    try {
      setReport(await getAdmissionsReport(accessToken, start, end))
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Không thể tải báo cáo tuyển sinh')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getAdmissionsReport(accessToken, from, to)
      .then((result) => { if (active) setReport(result) })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải báo cáo tuyển sinh')
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
    // The initial report uses a single default range for this authenticated page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void loadReport(from, to)
  }

  function exportCsv() {
    if (!report) return
    downloadCsv(
      `bao-cao-tuyen-sinh-${report.from}-${report.to}.csv`,
      ['Nhóm số liệu', 'Trạng thái hoặc nguồn quan tâm', 'Số hồ sơ', 'Từ ngày', 'Đến ngày'],
      [
        ...report.statuses.map(({ status, count }) => [
          'Trạng thái hiện tại', statusLabels[status], count, report.from, report.to,
        ]),
        ...report.sources.map(({ source, count }) => [
          'Nguồn quan tâm', source, count, report.from, report.to,
        ]),
        ...report.activities.map(({ type, count }) => [
          'Lượt hoạt động trong kỳ', activityLabels[type], count, report.from, report.to,
        ]),
      ],
    )
  }

  return (
    <section className="enrollments-panel" aria-labelledby="admissions-report-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">BÁO CÁO TUYỂN SINH</p>
          <h2 id="admissions-report-title">Hồ sơ quan tâm theo kỳ</h2>
        </div>
        <button
          className="secondary-button attendance-export-button"
          type="button"
          onClick={exportCsv}
          disabled={!report || isLoading}
        >
          Xuất CSV
        </button>
      </div>

      <p className="enrollments-message">
        Hồ sơ được tính theo ngày tạo và trạng thái hiện tại; lượt hoạt động được tính theo ngày ghi nhận, không phải số hồ sơ duy nhất. Không hiển thị thông tin liên hệ.
      </p>

      <form className="class-form admissions-report-filters" onSubmit={submit}>
        <div>
          <label htmlFor="admissions-report-from">Từ ngày</label>
          <input id="admissions-report-from" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} required />
        </div>
        <div>
          <label htmlFor="admissions-report-to">Đến ngày</label>
          <input id="admissions-report-to" type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} required />
        </div>
        <button className="primary-button" type="submit" disabled={isLoading}>
          {isLoading ? 'Đang tải…' : 'Xem báo cáo'}
        </button>
      </form>

      {error && <p className="enrollments-error" role="alert">{error}</p>}

      {report && (
        <>
          <div className="admin-metric-grid admissions-report-metrics" aria-label="Tổng hợp tuyển sinh">
            <article className="admin-metric">
              <span>Hồ sơ tạo trong kỳ</span>
              <strong>{report.summary.leadCount}</strong>
              <small>{displayDate(report.from)} – {displayDate(report.to)}</small>
            </article>
            <article className="admin-metric">
              <span>Đã ghi danh</span>
              <strong>{report.summary.enrolledCount}</strong>
              <small>Trong nhóm hồ sơ tạo trong kỳ</small>
            </article>
            <article className="admin-metric">
              <span>Tỷ lệ đã ghi danh</span>
              <strong>{report.summary.enrollmentRatePercent === null ? '—' : `${report.summary.enrollmentRatePercent}%`}</strong>
              <small>Theo trạng thái hiện tại</small>
            </article>
            <article className="admin-metric">
              <span>Lượt hoạt động tuyển sinh</span>
              <strong>{report.summary.pipelineActivityCount}</strong>
              <small>Trong khoảng ngày đã chọn</small>
            </article>
          </div>

          <div className="v2-chart-panel-grid" style={{ marginTop: 14 }}>
            <section className="v2-chart-panel" aria-label="Biểu đồ phễu trạng thái hồ sơ">
              <div className="v2-chart-panel-head"><h3>Phễu trạng thái hồ sơ trong kỳ</h3></div>
              <FunnelChart
                emptyText="Chưa có hồ sơ tuyển sinh trong khoảng ngày đã chọn."
                stages={report.statuses
                  .filter((s) => s.status !== 'LOST')
                  .map(({ status, count }) => ({
                    id: status,
                    label: statusLabels[status],
                    count,
                    tone: status === 'ENROLLED' ? 'success' : status === 'ENROLLMENT_PENDING' ? 'warning' : 'primary',
                  }))}
              />
            </section>
            <section className="v2-chart-panel" aria-label="Biểu đồ nguồn quan tâm">
              <div className="v2-chart-panel-head"><h3>Phân bố nguồn tuyển sinh</h3></div>
              <HorizontalBarChart
                emptyText="Chưa có dữ liệu nguồn quan tâm."
                items={report.sources.map(({ source, count }) => ({
                  id: source,
                  label: source,
                  value: count,
                  tone: 'violet',
                }))}
              />
            </section>
          </div>

          <div className="admissions-report-sections">
            <ReportTable
              title="Theo trạng thái hiện tại"
              rows={report.statuses.map(({ status, count }) => [statusLabels[status], count])}
            />
            <ReportTable
              title="Theo nguồn quan tâm"
              rows={report.sources.map(({ source, count }) => [source, count])}
              emptyMessage="Chưa có hồ sơ nào được ghi nhận trong khoảng ngày này."
            />
            <ReportTable
              title="Hoạt động tuyển sinh trong kỳ"
              rows={report.activities.map(({ type, count }) => [activityLabels[type], count])}
              emptyMessage="Chưa có hoạt động tuyển sinh nào được ghi nhận trong khoảng ngày này."
              countLabel="Lượt hoạt động"
            />
          </div>
        </>
      )}
    </section>
  )
}

function ReportTable({
  title,
  rows,
  emptyMessage = 'Không có hồ sơ ở trạng thái này trong kỳ.',
  countLabel = 'Số hồ sơ',
}: {
  title: string
  rows: Array<[string, number]>
  emptyMessage?: string
  countLabel?: string
}) {
  return (
    <section className="admissions-report-results" aria-label={title}>
      <div className="enrollments-heading">
        <div><p className="eyebrow">TUYỂN SINH</p><h3>{title}</h3></div>
        <span className="enrollment-count">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="enrollments-message">{emptyMessage}</p>
      ) : (
        <div className="admissions-report-table-wrap">
          <table className="admissions-report-table">
            <thead><tr><th scope="col">Phân loại</th><th scope="col">{countLabel}</th></tr></thead>
            <tbody>{rows.map(([label, count]) => (
              <tr key={label}><td>{label}</td><td>{count}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}
