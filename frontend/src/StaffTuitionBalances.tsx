import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { StackedBarChart } from './components/ui/Charts'
import { Drawer } from './components/ui/Drawer'
import { downloadCsv } from './csv'
import { adjustEnrollmentTuition, getTuitionBalancesReport, type TuitionBalanceItem, type TuitionBalancesReport } from './reports'

function formatAmount(amount: string | null) {
  if (amount === null) return 'Chưa xác minh'
  const value = Number(amount)
  return Number.isFinite(value)
    ? `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value)} VND`
    : `${amount} VND`
}

function balanceStatus(item: TuitionBalanceItem) {
  if (item.tuitionAmount === null) return { label: 'Cần xác minh học phí', className: 'balance-review' }
  if (item.unmatchedPaymentCount > 0 || Number(item.overpaidAmount) > 0) {
    return { label: 'Cần đối soát', className: 'balance-review' }
  }
  if (Number(item.outstandingAmount) === 0) {
    return { label: 'Đã đủ học phí', className: 'balance-paid' }
  }
  if (Number(item.pendingAmount) > 0) {
    return { label: 'Phiếu đang chờ', className: 'balance-pending' }
  }
  return { label: 'Còn phải thu', className: 'balance-due' }
}

function newRequestKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

function TuitionDecision({ item, accessToken, onSaved }: { item: TuitionBalanceItem; accessToken: string; onSaved: () => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [requestKey, setRequestKey] = useState(newRequestKey)
  const verify = item.baseTuition === null
  if (!verify && (Number(item.tuitionAmount) <= 0 || Number(item.paidAmount) > 0 || Number(item.pendingAmount) > 0 || item.unmatchedPaymentCount > 0)) return null
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const data = new FormData(form)
    setSaving(true)
    setError('')
    try {
      await adjustEnrollmentTuition(accessToken, item.enrollmentId, {
        kind: verify ? 'VERIFY' : 'DISCOUNT', requestKey, amount: Number(data.get('amount')), reason: String(data.get('reason')).trim(),
      })
      form.reset()
      setRequestKey(newRequestKey())
      onSaved()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể ghi nhận quyết định')
    } finally { setSaving(false) }
  }
  return <details><summary>{verify ? 'Xác minh học phí gốc' : 'Ghi nhận ưu đãi'}</summary>
    <form className="class-form" onSubmit={submit} onChange={() => setRequestKey(newRequestKey())}>
      <label>{verify ? 'Học phí gốc theo chứng từ (VND)' : 'Số tiền được giảm (VND)'}
        <input name="amount" required type="number" step="1" min={verify ? 0 : 1} max={verify ? 9999999999 : Number(item.tuitionAmount)} disabled={saving} />
      </label>
      <label>Căn cứ xác minh hoặc quyết định ưu đãi
        <input name="reason" required pattern={'.*\\S.*'} maxLength={300} disabled={saving} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="secondary-button" type="submit" disabled={saving}>Lưu quyết định</button>
    </form></details>
}

export default function StaffTuitionBalances({ accessToken, canAdjust = false }: { accessToken: string; canAdjust?: boolean }) {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [report, setReport] = useState<TuitionBalancesReport | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedClassCode, setSelectedClassCode] = useState<string>('ALL')
  const [inspectedBalance, setInspectedBalance] = useState<TuitionBalanceItem | null>(null)

  const classGroups = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>()
    for (const item of report?.items ?? []) {
      const existing = map.get(item.trainingClass.code)
      if (existing) existing.count += 1
      else map.set(item.trainingClass.code, { code: item.trainingClass.code, name: item.trainingClass.name, count: 1 })
    }
    return [...map.values()]
  }, [report])

  const visibleItems = useMemo(
    () =>
      (report?.items ?? []).filter(
        (item) => selectedClassCode === 'ALL' || item.trainingClass.code === selectedClassCode,
      ),
    [report, selectedClassCode],
  )

  useEffect(() => {
    let active = true
    getTuitionBalancesReport(accessToken, { q: search, page, pageSize: 20 })
      .then((result) => {
        if (!active) return
        setReport(result)
        if (result.page !== page) setPage(result.page)
      })
      .catch((caught: unknown) => {
        if (!active) return
        setReport(null)
        setError(caught instanceof Error ? caught.message : 'Không thể tải báo cáo công nợ')
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [accessToken, search, page, reloadKey])

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    setError('')
    setPage(1)
    setSearch(searchInput.trim())
    setReloadKey((current) => current + 1)
  }

  function changePage(nextPage: number) {
    setIsLoading(true)
    setError('')
    setPage(nextPage)
  }

  function exportCurrentPage() {
    if (!report || report.items.length === 0) return
    downloadCsv(
      `doi-chieu-cong-no-trang-${report.page}.csv`,
      [
        'Học viên', 'Email', 'Mã khóa học', 'Khóa học', 'Mã lớp', 'Lớp',
        'Trạng thái ghi danh', 'Học phí', 'Đã thu', 'Phiếu chờ', 'Còn phải thu',
        'Thu thừa', 'Giao dịch khác VND cần đối soát',
      ],
      report.items.map((item) => [
        item.student.fullName,
        item.student.email,
        item.trainingClass.courseCode,
        item.trainingClass.courseName,
        item.trainingClass.code,
        item.trainingClass.name,
        item.enrollmentStatus,
        item.tuitionAmount,
        item.paidAmount,
        item.pendingAmount,
        item.outstandingAmount,
        item.overpaidAmount,
        item.unmatchedPaymentCount,
      ]),
    )
  }

  return (
    <section className="enrollments-panel" aria-labelledby="tuition-balances-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">HỌC PHÍ</p>
          <h2 id="tuition-balances-title">Đối chiếu công nợ theo ghi danh</h2>
        </div>
        <button
          className="secondary-button attendance-export-button"
          type="button"
          onClick={exportCurrentPage}
          disabled={!report || report.items.length === 0 || isLoading}
        >
          Xuất CSV trang hiện tại
        </button>
      </div>

      <p className="enrollments-message">
        Số còn phải thu bằng học phí đã chốt của ghi danh sau ưu đãi trừ số tiền VND đã thu. Ghi danh thiếu mức phí gốc cần được đối chiếu với chứng từ.
      </p>

      <form className="class-form tuition-balance-filters" onSubmit={submitSearch}>
        <div>
          <label htmlFor="tuition-balance-search">Tìm học viên, khóa học hoặc lớp</label>
          <input
            id="tuition-balance-search"
            type="search"
            maxLength={100}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Tên, email hoặc mã lớp"
          />
        </div>
        <button className="primary-button" type="submit" disabled={isLoading}>
          {isLoading ? 'Đang tải…' : 'Tìm kiếm'}
        </button>
      </form>

      {error && <p className="enrollments-error" role="alert">{error}</p>}

      {report && report.items.length > 0 && (() => {
        const paid = report.items.reduce((s, i) => s + Number(i.paidAmount ?? 0), 0)
        const pending = report.items.reduce((s, i) => s + Number(i.pendingAmount ?? 0), 0)
        const outstanding = report.items.reduce((s, i) => s + Number(i.outstandingAmount ?? 0), 0)
        return (
          <section className="v2-chart-panel" style={{ marginBottom: 14 }} aria-label="Tổng hợp công nợ trang hiện tại">
            <div className="v2-chart-panel-head"><h3>Tỷ trọng học phí (trang hiện tại)</h3></div>
            <StackedBarChart
              segments={[
                { id: 'paid', label: 'Đã thu', value: paid, displayValue: `${paid.toLocaleString('vi-VN')} ₫`, tone: 'success' },
                { id: 'pending', label: 'Phiếu chờ', value: pending, displayValue: `${pending.toLocaleString('vi-VN')} ₫`, tone: 'warning' },
                { id: 'outstanding', label: 'Còn phải thu', value: outstanding, displayValue: `${outstanding.toLocaleString('vi-VN')} ₫`, tone: 'danger' },
              ]}
            />
          </section>
        )
      })()}

      {isLoading && !report ? (
        <p className="enrollments-message">Đang tải số dư học phí…</p>
      ) : report ? (
        <div className="payment-report-results">
          <div className="enrollments-heading">
            <div>
              <p className="eyebrow">GHI DANH ĐÃ XÁC NHẬN HOẶC HOÀN TẤT</p>
              <h3>Học phí và các khoản đã ghi nhận</h3>
            </div>
            <span className="enrollment-count">{report.total}</span>
          </div>

          {classGroups.length > 1 && (
            <div className="v2-subtabs v2-subtabs-scroll" role="tablist" aria-label="Lọc công nợ theo lớp">
              <button
                type="button"
                role="tab"
                aria-selected={selectedClassCode === 'ALL'}
                className={`v2-subtab${selectedClassCode === 'ALL' ? ' is-active' : ''}`}
                onClick={() => setSelectedClassCode('ALL')}
              >
                Tất cả lớp <span className="v2-subtab-count">{report.items.length}</span>
              </button>
              {classGroups.map((group) => (
                <button
                  key={group.code}
                  type="button"
                  role="tab"
                  aria-selected={selectedClassCode === group.code}
                  className={`v2-subtab${selectedClassCode === group.code ? ' is-active' : ''}`}
                  onClick={() => setSelectedClassCode(group.code)}
                >
                  {group.code} <span className="v2-subtab-count">{group.count}</span>
                </button>
              ))}
            </div>
          )}

          {visibleItems.length === 0 ? (
            <p className="enrollments-message">Không tìm thấy ghi danh phù hợp.</p>
          ) : (
            <div className="payment-report-table-wrap">
              <table className="payment-report-table tuition-balance-table">
                <thead>
                  <tr>
                    <th scope="col">Học viên</th>
                    <th scope="col">Khóa học / lớp</th>
                    <th scope="col">Học phí</th>
                    <th scope="col">Đã thu</th>
                    <th scope="col">Phiếu chờ</th>
                    <th scope="col">Còn phải thu</th>
                    <th scope="col">Đối chiếu</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleItems.map((item) => {
                    const status = balanceStatus(item)
                    return (
                      <tr key={item.enrollmentId}>
                        <td>
                          <strong>{item.student.fullName}</strong>
                          <span>{item.student.email}</span>
                        </td>
                        <td>
                          <strong>{item.trainingClass.courseCode} · {item.trainingClass.code}</strong>
                          <span>{item.trainingClass.courseName} — {item.trainingClass.name}</span>
                        </td>
                        <td>{formatAmount(item.tuitionAmount)}
                          {item.adjustments.length > 0 && <details><summary>Lịch sử học phí</summary>
                            <p>Học phí gốc {formatAmount(item.baseTuition)}</p>
                            <ul>{item.adjustments.map((entry, index) => <li key={index}>
                              {entry.kind === 'VERIFY' ? 'Xác minh mức phí gốc' : `Ưu đãi ${formatAmount(entry.amount)}`} · {entry.reason} · {entry.actor} · {new Date(entry.createdAt).toLocaleString('vi-VN')}
                            </li>)}</ul>
                          </details>}
                          {canAdjust && <TuitionDecision item={item} accessToken={accessToken} onSaved={() => setReloadKey((key) => key + 1)} />}
                        </td>
                        <td>{formatAmount(item.paidAmount)}</td>
                        <td>{formatAmount(item.pendingAmount)}</td>
                        <td><strong>{formatAmount(item.outstandingAmount)}</strong></td>
                        <td>
                          <div className="tuition-balance-cell-actions">
                            <span className={`balance-status ${status.className}`}>{status.label}</span>
                            <button
                              type="button"
                              className="v2-btn v2-btn-secondary v2-btn-sm"
                              onClick={() => setInspectedBalance(item)}
                            >
                              Chi tiết
                            </button>
                          </div>
                          {item.unmatchedPaymentCount > 0 && (
                            <small className="balance-status-note">Có {item.unmatchedPaymentCount} giao dịch ngoài VND</small>
                          )}
                          {Number(item.overpaidAmount) > 0 && (
                            <small className="balance-status-note">Thu thừa {formatAmount(item.overpaidAmount)}</small>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="tuition-balance-pagination" aria-label="Phân trang công nợ">
            <span>
              {report.total === 0 ? 'Không có kết quả' : `Trang ${report.page}/${report.totalPages} · ${report.total} ghi danh`}
            </span>
            <div>
              <button className="secondary-button" type="button" onClick={() => changePage(Math.max(1, report.page - 1))} disabled={isLoading || report.page <= 1}>
                Trước
              </button>
              <button className="secondary-button" type="button" onClick={() => changePage(Math.min(report.totalPages, report.page + 1))} disabled={isLoading || report.page >= report.totalPages}>
                Tiếp
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <Drawer
        open={Boolean(inspectedBalance)}
        title={inspectedBalance ? inspectedBalance.student.fullName : ''}
        subtitle={inspectedBalance ? `${inspectedBalance.trainingClass.code} · ${inspectedBalance.trainingClass.name}` : undefined}
        onClose={() => setInspectedBalance(null)}
        footer={
          <button
            type="button"
            className="v2-btn v2-btn-secondary"
            onClick={() => setInspectedBalance(null)}
          >
            Đóng
          </button>
        }
      >
        {inspectedBalance && (
          <div className="v2-kv-grid">
            <div className="v2-kv-item">
              <span>Học viên</span>
              <strong>{inspectedBalance.student.fullName}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Email</span>
              <strong>{inspectedBalance.student.email}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Học phí gốc</span>
              <strong>{formatAmount(inspectedBalance.baseTuition)}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Học phí sau ưu đãi</span>
              <strong>{formatAmount(inspectedBalance.tuitionAmount)}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Đã thu</span>
              <strong>{formatAmount(inspectedBalance.paidAmount)}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Phiếu đang chờ</span>
              <strong>{formatAmount(inspectedBalance.pendingAmount)}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Còn phải thu</span>
              <strong>{formatAmount(inspectedBalance.outstandingAmount)}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Trạng thái đối chiếu</span>
              <strong>{balanceStatus(inspectedBalance).label}</strong>
            </div>
            {inspectedBalance.adjustments.length > 0 && (
              <div className="v2-kv-item full">
                <span>Lịch sử điều chỉnh học phí</span>
                <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                  {inspectedBalance.adjustments.map((entry, idx) => (
                    <li key={idx} style={{ fontSize: 12.5, marginBottom: 4 }}>
                      {entry.kind === 'VERIFY' ? 'Xác minh' : `Ưu đãi ${formatAmount(entry.amount)}`} · {entry.reason} ({entry.actor})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </section>
  )
}
