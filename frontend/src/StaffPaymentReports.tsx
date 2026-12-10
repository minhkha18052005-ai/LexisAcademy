import { useEffect, useState, type FormEvent } from 'react'
import { DonutChart, HorizontalBarChart } from './components/ui/Charts'
import { downloadCsv } from './csv'
import { getPaymentsReport, type PaymentsReport } from './reports'

function toDateInputValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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

function paymentProviderLabel(provider: 'OFFLINE' | 'VNPAY') {
  return provider === 'VNPAY' ? 'VNPAY Sandbox' : 'Thu tại trung tâm'
}

export default function StaffPaymentReports({
  accessToken,
}: {
  accessToken: string
}) {
  const [to, setTo] = useState(() => toDateInputValue(new Date()))
  const [from, setFrom] = useState(() => {
    const date = new Date()
    date.setDate(date.getDate() - 29)
    return toDateInputValue(date)
  })
  const [report, setReport] = useState<PaymentsReport | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadReport(startDate: string, endDate: string) {
    setIsLoading(true)
    setError('')
    setReport(null)
    try {
      setReport(await getPaymentsReport(accessToken, startDate, endDate))
    } catch (caughtError: unknown) {
      setReport(null)
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể tải báo cáo học phí',
      )
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let isActive = true
    getPaymentsReport(accessToken, from, to)
      .then((result) => {
        if (isActive) setReport(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setReport(null)
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải báo cáo học phí',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
    // Load the default date range once for this authenticated page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void loadReport(from, to)
  }

  function exportReport() {
    if (!report) return
    downloadCsv(
      `bao-cao-hoc-phi-${report.from}-${report.to}.csv`,
      [
        'Từ ngày',
        'Đến ngày',
        'Mã khóa học',
        'Khóa học',
        'Mã lớp',
        'Lớp học',
        'Hình thức thanh toán',
        'Số phiếu đã thu',
        'Tổng đã thu',
        'Tiền tệ',
      ],
      report.classes.map((item) => [
        report.from,
        report.to,
        item.courseCode,
        item.courseName,
        item.classCode,
        item.className,
        paymentProviderLabel(item.provider),
        item.paymentCount,
        item.amount,
        item.currency,
      ]),
    )
  }

  const paymentCount = report?.totals.reduce(
    (total, item) => total + item.paymentCount,
    0,
  ) ?? 0

  return (
    <section className="enrollments-panel" aria-labelledby="payment-report-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">BÁO CÁO THU HỌC PHÍ</p>
          <h2 id="payment-report-title">Khoản đã thu tại trung tâm</h2>
        </div>
        <button
          className="secondary-button attendance-export-button"
          type="button"
          onClick={exportReport}
          disabled={!report || report.classes.length === 0 || isLoading}
        >
          Xuất CSV
        </button>
      </div>

      <p className="enrollments-message">
        Báo cáo tính phiếu thu tại trung tâm và giao dịch VNPAY Sandbox đã được
        xác nhận thành công ở backend. Ngày tính theo múi giờ Việt Nam.
      </p>

      <form className="class-form payment-report-filters" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="payment-report-from">Từ ngày</label>
          <input
            id="payment-report-from"
            type="date"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="payment-report-to">Đến ngày</label>
          <input
            id="payment-report-to"
            type="date"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
            required
          />
        </div>
        <button className="primary-button" type="submit" disabled={isLoading}>
          {isLoading ? 'Đang tải…' : 'Xem báo cáo'}
        </button>
      </form>

      {error && <p className="enrollments-error" role="alert">{error}</p>}

      {report && (
        <>
          <div className="admin-metric-grid payment-report-metrics" aria-label="Tổng hợp học phí">
            <article className="admin-metric">
                <span>Giao dịch đã thanh toán</span>
              <strong>{paymentCount}</strong>
              <small>{formatDate(report.from)} – {formatDate(report.to)}</small>
            </article>
            {report.totals.map((total) => (
              <article className="admin-metric" key={total.currency}>
                <span>Tổng thu ({total.currency})</span>
                <strong>{formatAmount(total.amount, total.currency)}</strong>
              </article>
            ))}
          </div>

          {report.classes.length > 0 && (() => {
            const vnpayAmount = report.classes.filter((c) => c.provider === 'VNPAY').reduce((s, c) => s + Number(c.amount || 0), 0)
            const offlineAmount = report.classes.filter((c) => c.provider === 'OFFLINE').reduce((s, c) => s + Number(c.amount || 0), 0)
            const byCourseMap = new Map<string, { name: string; amount: number; count: number }>()
            for (const row of report.classes) {
              const cur = byCourseMap.get(row.courseCode) ?? { name: row.courseName, amount: 0, count: 0 }
              cur.amount += Number(row.amount || 0)
              cur.count += row.paymentCount
              byCourseMap.set(row.courseCode, cur)
            }
            const courseBars = Array.from(byCourseMap.entries())
              .sort((a, b) => b[1].amount - a[1].amount)
              .slice(0, 6)
              .map(([code, info]) => ({
                id: code,
                label: info.name,
                sublabel: `${info.count} GD`,
                value: info.amount,
                displayValue: formatAmount(String(info.amount), 'VND'),
                tone: 'primary' as const,
              }))
            return (
              <div className="v2-chart-panel-grid" style={{ marginTop: 14 }}>
                <section className="v2-chart-panel" aria-label="Phân bố phương thức thanh toán">
                  <div className="v2-chart-panel-head"><h3>Phân bố phương thức thu</h3></div>
                  <DonutChart
                    centerLabel="VND"
                    slices={[
                      { id: 'offline', label: 'Thu tại trung tâm', value: offlineAmount, tone: 'success' },
                      { id: 'vnpay', label: 'VNPAY Sandbox', value: vnpayAmount, tone: 'primary' },
                    ]}
                  />
                </section>
                <section className="v2-chart-panel" aria-label="Doanh thu theo khóa học">
                  <div className="v2-chart-panel-head"><h3>Khoản thu theo khóa học</h3></div>
                  <HorizontalBarChart items={courseBars} />
                </section>
              </div>
            )
          })()}

          <div className="payment-report-results">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">CHI TIẾT THEO LỚP</p>
                <h3>Các khoản đã thu</h3>
              </div>
              <span className="enrollment-count">{report.classes.length}</span>
            </div>

            {isLoading ? (
              <p className="enrollments-message">Đang cập nhật báo cáo…</p>
            ) : report.classes.length === 0 ? (
              <p className="enrollments-message">
                Không có giao dịch thanh toán thành công trong khoảng ngày này.
              </p>
            ) : (
              <div className="payment-report-table-wrap">
                <table className="payment-report-table">
                  <thead>
                    <tr>
                      <th scope="col">Khóa học / lớp</th>
                      <th scope="col">Hình thức</th>
                      <th scope="col">Số phiếu</th>
                      <th scope="col">Tổng đã thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.classes.map((item) => (
                      <tr key={`${item.classId}-${item.currency}-${item.provider}`}>
                        <td>
                          <strong>{item.courseCode} · {item.classCode}</strong>
                          <span>{item.courseName} — {item.className}</span>
                        </td>
                        <td>{paymentProviderLabel(item.provider)}</td>
                        <td>{item.paymentCount}</td>
                        <td>{formatAmount(item.amount, item.currency)}</td>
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
