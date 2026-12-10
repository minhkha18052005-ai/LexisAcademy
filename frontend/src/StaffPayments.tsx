import { useCallback, useEffect, useMemo, useState } from 'react'
import { TableSkeleton } from './components/ui/DataTable'
import { Drawer } from './components/ui/Drawer'
import {
  getVnpayAttemptsPage,
  getPendingOfflinePaymentsPage,
  recordOfflinePayment,
  type PendingOfflinePayment,
  type VnpayAttempt,
} from './payments'

function formatAmount(amount: string, currency: string) {
  const value = Number(amount)
  if (!Number.isFinite(value)) return `${amount} ${currency}`

  return `${new Intl.NumberFormat('vi-VN').format(value)} ${currency}`
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export default function StaffPayments({
  accessToken,
}: {
  accessToken: string
}) {
  const [payments, setPayments] = useState<PendingOfflinePayment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [actionId, setActionId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [selectedClassCode, setSelectedClassCode] = useState('ALL')
  const [inspectedPayment, setInspectedPayment] = useState<PendingOfflinePayment | null>(null)

  const classGroups = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of payments) {
      const code = p.enrollment.trainingClass.code
      map.set(code, (map.get(code) ?? 0) + 1)
    }
    return Array.from(map.entries()).map(([code, count]) => ({ code, count }))
  }, [payments])

  const visiblePayments = useMemo(
    () => selectedClassCode === 'ALL'
      ? payments
      : payments.filter((p) => p.enrollment.trainingClass.code === selectedClassCode),
    [payments, selectedClassCode],
  )
  const [search, setSearch] = useState('')
  const [createdFrom, setCreatedFrom] = useState('')
  const [createdTo, setCreatedTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [vnpayAttempts, setVnpayAttempts] = useState<VnpayAttempt[]>([])
  const [vnpayLoading, setVnpayLoading] = useState(true)
  const [vnpayError, setVnpayError] = useState('')
  const [vnpayPage, setVnpayPage] = useState(1)
  const [vnpayTotal, setVnpayTotal] = useState(0)
  const [vnpayTotalPages, setVnpayTotalPages] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const normalized = searchInput.trim()
      if (normalized !== search) {
        setSearch(normalized)
        setPage(1)
      }
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput, search])

  const fetchPayments = useCallback(() => getPendingOfflinePaymentsPage(accessToken, {
    q: search || undefined,
    createdFrom: createdFrom || undefined,
    createdTo: createdTo || undefined,
    page,
    pageSize,
  }), [accessToken, createdFrom, createdTo, page, pageSize, search])

  useEffect(() => {
    let isActive = true

    fetchPayments()
      .then((result) => {
        if (!isActive) return
        setPayments(result.items)
        setTotal(result.total)
        setPage(result.page)
        setTotalPages(result.totalPages)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải phiếu thanh toán',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [fetchPayments])

  const fetchVnpayAttempts = useCallback(() => getVnpayAttemptsPage(accessToken, {
    page: vnpayPage,
    pageSize: 10,
  }), [accessToken, vnpayPage])

  useEffect(() => {
    let isActive = true
    fetchVnpayAttempts()
      .then((result) => {
        if (!isActive) return
        setVnpayAttempts(result.items)
        setVnpayTotal(result.total)
        setVnpayPage(result.page)
        setVnpayTotalPages(result.totalPages)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setVnpayError(caughtError instanceof Error
            ? caughtError.message
            : 'Không thể tải trạng thái VNPAY')
        }
      })
      .finally(() => {
        if (isActive) setVnpayLoading(false)
      })
    return () => { isActive = false }
  }, [fetchVnpayAttempts])

  async function handleRecord(paymentId: string) {
    setActionId(paymentId)
    setError('')
    setNotice('')

    try {
      await recordOfflinePayment(accessToken, paymentId)
      setPayments((current) =>
        current.filter((payment) => payment.id !== paymentId),
      )
      const nextTotal = Math.max(0, total - 1)
      const nextTotalPages = Math.ceil(nextTotal / pageSize)
      setTotal(nextTotal)
      setTotalPages(nextTotalPages)
      if (page > Math.max(nextTotalPages, 1)) {
        setPage(Math.max(nextTotalPages, 1))
      }
      setNotice('Đã ghi nhận phiếu thanh toán.')
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể ghi nhận thanh toán',
      )
    } finally {
      setActionId('')
    }
  }

  return (
    <>
    <section className="enrollments-panel" aria-labelledby="staff-payments-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">THU HỌC PHÍ</p>
          <h2 id="staff-payments-title">Phiếu chờ ghi nhận</h2>
        </div>
        <span className="enrollment-count">{total}</span>
      </div>

      <p className="enrollments-message">
        Chỉ ghi nhận khi trung tâm đã nhận khoản tiền. Đây là phiếu ngoại tuyến,
        không phải giao dịch qua cổng online.
      </p>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      <div className="managed-class-filters" aria-label="Bộ lọc phiếu học phí">
        <div className="v2-filter-field">
          <label htmlFor="pending-payment-search">Tìm học viên, lớp hoặc khóa học</label>
          <input
            id="pending-payment-search"
            type="search"
            placeholder="Nhập tên, email hoặc mã lớp…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            maxLength={100}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="pending-payment-created-from">Tạo từ ngày</label>
          <input
            id="pending-payment-created-from"
            type="date"
            value={createdFrom}
            onChange={(event) => { setCreatedFrom(event.target.value); setPage(1) }}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="pending-payment-created-to">Tạo đến ngày</label>
          <input
            id="pending-payment-created-to"
            type="date"
            value={createdTo}
            onChange={(event) => { setCreatedTo(event.target.value); setPage(1) }}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="pending-payment-page-size">Số dòng</label>
          <select
            id="pending-payment-page-size"
            value={pageSize}
            onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
        <div className="v2-filter-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              setSearchInput('')
              setSearch('')
              setCreatedFrom('')
              setCreatedTo('')
              setSelectedClassCode('ALL')
              setPageSize(10)
              setPage(1)
            }}
          >Xóa bộ lọc</button>
        </div>
      </div>

      {classGroups.length > 1 && (
        <div className="v2-subtabs v2-subtabs-scroll" role="tablist" aria-label="Lọc phiếu thu theo lớp">
          <button
            type="button"
            role="tab"
            aria-selected={selectedClassCode === 'ALL'}
            className={`v2-subtab${selectedClassCode === 'ALL' ? ' is-active' : ''}`}
            onClick={() => setSelectedClassCode('ALL')}
          >
            Tất cả lớp <span className="v2-subtab-count">{payments.length}</span>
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

      <p className="enrollments-message" aria-live="polite">
        {total} phiếu · Trang {page} / {Math.max(totalPages, 1)}
      </p>

      {isLoading ? (
        <TableSkeleton cols={5} rows={5} label="Đang tải phiếu thanh toán…" />
      ) : visiblePayments.length === 0 ? (
        <p className="enrollments-message">
          Hiện không có phiếu ngoại tuyến nào đang chờ.
        </p>
      ) : (
        <div className="v2-table-shell">
          <div className="v2-table-wrap">
            <table className="v2-compact-table" aria-label="Danh sách phiếu thu ngoại tuyến đang chờ">
              <thead>
                <tr>
                  <th scope="col">Học viên</th>
                  <th scope="col">Lớp / Khóa học</th>
                  <th scope="col" style={{ textAlign: 'right', width: 140 }}>Số tiền</th>
                  <th scope="col" style={{ width: 112 }}>Ngày tạo</th>
                  <th scope="col" style={{ textAlign: 'right', width: 250 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visiblePayments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="is-clickable"
                    onClick={() => setInspectedPayment(payment)}
                  >
                    <td>
                      <span className="v2-cell-primary">{payment.enrollment.student.fullName}</span>
                    </td>
                    <td>
                      <code>{payment.enrollment.trainingClass.code}</code>{' '}
                      <span className="v2-cell-primary">{payment.enrollment.trainingClass.name}</span>
                      <div className="v2-cell-muted">{payment.enrollment.trainingClass.course.name}</div>
                    </td>
                    <td style={{ textAlign: 'right' }} className="v2-cell-num">
                      <strong>{formatAmount(payment.amount, payment.currency)}</strong>
                    </td>
                    <td className="v2-cell-num v2-cell-muted">{formatDate(payment.createdAt)}</td>
                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      <button
                        className="v2-btn v2-btn-primary v2-btn-sm staff-confirm-button"
                        type="button"
                        disabled={actionId !== ''}
                        onClick={() => handleRecord(payment.id)}
                      >
                        {actionId === payment.id
                          ? 'Đang ghi nhận…'
                          : 'Ghi nhận đã thu tại trung tâm'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {!isLoading && totalPages > 1 && (
        <nav className="managed-class-pagination" aria-label="Phân trang phiếu học phí">
          <button className="secondary-button" type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Trang trước</button>
          <span>Trang {page} / {totalPages}</span>
          <button className="secondary-button" type="button" disabled={page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Trang sau</button>
        </nav>
      )}

      <Drawer
        open={Boolean(inspectedPayment)}
        title={inspectedPayment ? inspectedPayment.enrollment.student.fullName : ''}
        subtitle={inspectedPayment ? `Phiếu thu ngoại tuyến · ${inspectedPayment.enrollment.trainingClass.code}` : undefined}
        onClose={() => setInspectedPayment(null)}
        footer={
          inspectedPayment && (
            <>
              <button type="button" className="v2-btn v2-btn-secondary" onClick={() => setInspectedPayment(null)}>
                Đóng
              </button>
              <button
                type="button"
                className="v2-btn v2-btn-primary"
                disabled={actionId !== ''}
                onClick={() => {
                  const id = inspectedPayment.id
                  setInspectedPayment(null)
                  void handleRecord(id)
                }}
              >
                Ghi nhận đã thu tại trung tâm
              </button>
            </>
          )
        }
      >
        {inspectedPayment && (
          <div className="v2-kv-grid">
            <div className="v2-kv-item">
              <span>Học viên</span>
              <strong>{inspectedPayment.enrollment.student.fullName}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Email</span>
              <strong>{inspectedPayment.enrollment.student.email}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Khóa học</span>
              <strong>{inspectedPayment.enrollment.trainingClass.course.name}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Lớp học</span>
              <strong>{inspectedPayment.enrollment.trainingClass.code} · {inspectedPayment.enrollment.trainingClass.name}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Số tiền</span>
              <strong>{formatAmount(inspectedPayment.amount, inspectedPayment.currency)}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Ngày tạo phiếu</span>
              <strong>{formatDate(inspectedPayment.createdAt)}</strong>
            </div>
          </div>
        )}
      </Drawer>
    </section>
    <section className="enrollments-panel" aria-labelledby="staff-vnpay-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">THANH TOÁN TRỰC TUYẾN</p>
          <h2 id="staff-vnpay-title">Theo dõi giao dịch VNPAY Sandbox</h2>
        </div>
        <span className="enrollment-count">{vnpayTotal}</span>
      </div>
      <p className="enrollments-message">
        Đây là danh sách chỉ đọc. Trạng thái chỉ được cập nhật qua xác minh từ VNPAY; nhân viên không thể tự duyệt giao dịch.
      </p>
      {vnpayError && <p className="enrollments-error" role="alert">{vnpayError}</p>}
      {vnpayLoading ? (
        <TableSkeleton cols={5} rows={4} label="Đang tải giao dịch VNPAY…" />
      ) : vnpayAttempts.length === 0 ? (
        <p className="enrollments-message">Chưa có giao dịch VNPAY Sandbox nào.</p>
      ) : (
        <div className="v2-table-shell">
          <div className="v2-table-wrap">
            <table className="v2-compact-table" aria-label="Danh sách giao dịch VNPAY Sandbox">
              <thead>
                <tr>
                  <th scope="col">Học viên</th>
                  <th scope="col">Lớp / Khóa học</th>
                  <th scope="col" style={{ textAlign: 'right', width: 140 }}>Số tiền</th>
                  <th scope="col" style={{ width: 130 }}>Ngày tạo</th>
                  <th scope="col" style={{ width: 170 }}>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {vnpayAttempts.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <span className="v2-cell-primary">{payment.enrollment.student.fullName}</span>
                      <div className="v2-cell-muted">{payment.enrollment.student.email}</div>
                    </td>
                    <td>
                      <code>{payment.enrollment.trainingClass.code}</code>{' '}
                      <span className="v2-cell-primary">{payment.enrollment.trainingClass.name}</span>
                      <div className="v2-cell-muted">{payment.enrollment.trainingClass.course.name}</div>
                    </td>
                    <td style={{ textAlign: 'right' }} className="v2-cell-num">
                      <strong>{formatAmount(payment.amount, payment.currency)}</strong>
                    </td>
                    <td className="v2-cell-num v2-cell-muted">
                      {formatDate(payment.createdAt)}
                      {payment.paidAt && <div>XN: {formatDate(payment.paidAt)}</div>}
                    </td>
                    <td>
                      <span className={`status-badge status-${payment.status.toLowerCase()}`}>
                        {payment.status === 'PENDING' ? 'Chờ VNPAY xác nhận'
                          : payment.status === 'SUCCESS' ? 'Đã thanh toán'
                            : 'Thanh toán thất bại'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {!vnpayLoading && vnpayTotalPages > 1 && (
        <nav className="managed-class-pagination" aria-label="Phân trang giao dịch VNPAY">
          <button className="secondary-button" type="button" disabled={vnpayPage <= 1} onClick={() => setVnpayPage((current) => Math.max(1, current - 1))}>Trang trước</button>
          <span>Trang {vnpayPage} / {vnpayTotalPages}</span>
          <button className="secondary-button" type="button" disabled={vnpayPage >= vnpayTotalPages} onClick={() => setVnpayPage((current) => Math.min(vnpayTotalPages, current + 1))}>Trang sau</button>
        </nav>
      )}
    </section>
    </>
  )
}
