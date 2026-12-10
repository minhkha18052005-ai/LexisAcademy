import { useCallback, useEffect, useMemo, useState } from 'react'
import { TableSkeleton } from './components/ui/DataTable'
import { Drawer } from './components/ui/Drawer'
import {
  confirmEnrollment,
  getPendingEnrollmentPage,
  getWaitlistedEnrollmentPage,
  promoteNextWaitlistedEnrollment,
  type PendingEnrollment,
  type WaitlistedEnrollment,
} from './enrollments'

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export default function StaffEnrollments({
  accessToken,
}: {
  accessToken: string
}) {
  const [enrollments, setEnrollments] = useState<PendingEnrollment[]>([])
  const [waitlisted, setWaitlisted] = useState<WaitlistedEnrollment[]>([])
  const [activeView, setActiveView] = useState<'pending' | 'waitlist'>('pending')
  const [isLoading, setIsLoading] = useState(true)
  const [actionId, setActionId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [createdFrom, setCreatedFrom] = useState('')
  const [createdTo, setCreatedTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [waitlistTotal, setWaitlistTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL')
  const [inspectedEnrollment, setInspectedEnrollment] = useState<PendingEnrollment | null>(null)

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

  const fetchEnrollments = useCallback(() => {
    const query = {
      q: search || undefined,
      createdFrom: createdFrom || undefined,
      createdTo: createdTo || undefined,
      page,
      pageSize,
    }
    return activeView === 'pending'
      ? getPendingEnrollmentPage(accessToken, query)
      : getWaitlistedEnrollmentPage(accessToken, query)
  }, [accessToken, activeView, createdFrom, createdTo, page, pageSize, search])

  useEffect(() => {
    let isActive = true

    fetchEnrollments()
      .then((result) => {
        if (!isActive) return
        if (activeView === 'pending') {
          setEnrollments(result.items as PendingEnrollment[])
          setTotal(result.total)
        } else {
          setWaitlisted(result.items as WaitlistedEnrollment[])
          setWaitlistTotal(result.total)
        }
        setPage(result.page)
        setTotalPages(result.totalPages)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải yêu cầu ghi danh',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [activeView, fetchEnrollments])

  const waitlistGroups = useMemo(() => {
    const groups = new Map<string, WaitlistedEnrollment[]>()
    for (const enrollment of waitlisted) {
      const group = groups.get(enrollment.trainingClass.id) ?? []
      group.push(enrollment)
      groups.set(enrollment.trainingClass.id, group)
    }
    return [...groups.values()]
  }, [waitlisted])

  const pendingClassGroups = useMemo(() => {
    const groups = new Map<string, { id: string; code: string; name: string; count: number }>()
    for (const item of enrollments) {
      const existing = groups.get(item.trainingClass.id)
      if (existing) {
        existing.count += 1
      } else {
        groups.set(item.trainingClass.id, {
          id: item.trainingClass.id,
          code: item.trainingClass.code,
          name: item.trainingClass.name,
          count: 1,
        })
      }
    }
    return [...groups.values()]
  }, [enrollments])

  const filteredPendingEnrollments = useMemo(
    () =>
      selectedClassFilter === 'ALL'
        ? enrollments
        : enrollments.filter((item) => item.trainingClass.id === selectedClassFilter),
    [enrollments, selectedClassFilter],
  )

  async function handleConfirm(enrollmentId: string) {
    setActionId(enrollmentId)
    setError('')
    setNotice('')

    try {
      await confirmEnrollment(accessToken, enrollmentId)
      setEnrollments((current) =>
        current.filter((enrollment) => enrollment.id !== enrollmentId),
      )
      const nextTotal = Math.max(0, total - 1)
      const nextTotalPages = Math.ceil(nextTotal / pageSize)
      setTotal(nextTotal)
      setTotalPages(nextTotalPages)
      if (page > Math.max(nextTotalPages, 1)) {
        setPage(Math.max(nextTotalPages, 1))
      }
      setNotice('Đã xác nhận ghi danh.')
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể xác nhận ghi danh',
      )
    } finally {
      setActionId('')
    }
  }

  async function handlePromoteNext(trainingClassId: string) {
    setActionId(trainingClassId)
    setError('')
    setNotice('')
    try {
      const promoted = await promoteNextWaitlistedEnrollment(accessToken, trainingClassId)
      setWaitlisted((current) => current.filter((item) => item.id !== promoted.id))
      const nextWaitlistTotal = Math.max(0, waitlistTotal - 1)
      const nextWaitlistPages = Math.ceil(nextWaitlistTotal / pageSize)
      setWaitlistTotal(nextWaitlistTotal)
      setTotalPages(nextWaitlistPages)
      if (page > Math.max(nextWaitlistPages, 1)) {
        setIsLoading(true)
        setPage(Math.max(nextWaitlistPages, 1))
      }
      setTotal((current) => current + 1)
      setNotice('Đã mời học viên đầu hàng chờ vào danh sách cần xác nhận. Hãy xử lý trong mục Chờ xác nhận.')
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể mời học viên tiếp theo',
      )
    } finally {
      setActionId('')
    }
  }

  const activeTotal = activeView === 'pending' ? total : waitlistTotal

  return (
    <section className="enrollments-panel" aria-labelledby="staff-enrollments-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">QUẢN LÝ ĐÀO TẠO</p>
          <h2 id="staff-enrollments-title">
            {activeView === 'pending' ? 'Yêu cầu ghi danh' : 'Danh sách chờ ghi danh'}
          </h2>
        </div>
        <span className="enrollment-count">{activeTotal}</span>
      </div>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      <div className="v2-segmented" role="group" aria-label="Loại danh sách ghi danh">
        <button
          className={activeView === 'pending' ? 'primary-button' : 'secondary-button'}
          type="button"
          aria-pressed={activeView === 'pending'}
          onClick={() => { if (activeView !== 'pending') setIsLoading(true); setActiveView('pending'); setPage(1); setError(''); setNotice('') }}
        >Chờ xác nhận ({total})</button>
        <button
          className={activeView === 'waitlist' ? 'primary-button' : 'secondary-button'}
          type="button"
          aria-pressed={activeView === 'waitlist'}
          onClick={() => { if (activeView !== 'waitlist') setIsLoading(true); setActiveView('waitlist'); setPage(1); setError(''); setNotice('') }}
        >Danh sách chờ ({waitlistTotal})</button>
      </div>

      <div className="managed-class-filters" aria-label="Bộ lọc danh sách ghi danh">
        <div className="v2-filter-field">
          <label htmlFor="pending-enrollment-search">Tìm học viên, lớp hoặc khóa học</label>
          <input
            id="pending-enrollment-search"
            type="search"
            placeholder="Nhập tên, email hoặc mã lớp…"
            value={searchInput}
            onChange={(event) => {
              setSearchInput(event.target.value)
              setIsLoading(event.target.value.trim() !== search)
            }}
            maxLength={100}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="pending-enrollment-created-from">Gửi yêu cầu từ ngày</label>
          <input
            id="pending-enrollment-created-from"
            type="date"
            value={createdFrom}
            onChange={(event) => { setIsLoading(true); setCreatedFrom(event.target.value); setPage(1) }}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="pending-enrollment-created-to">Gửi yêu cầu đến ngày</label>
          <input
            id="pending-enrollment-created-to"
            type="date"
            value={createdTo}
            onChange={(event) => { setIsLoading(true); setCreatedTo(event.target.value); setPage(1) }}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="pending-enrollment-page-size">Số dòng</label>
          <select
            id="pending-enrollment-page-size"
            value={pageSize}
            onChange={(event) => { setIsLoading(true); setPageSize(Number(event.target.value)); setPage(1) }}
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
              if (search || createdFrom || createdTo || pageSize !== 10 || page !== 1) setIsLoading(true)
              setSearchInput('')
              setSearch('')
              setCreatedFrom('')
              setCreatedTo('')
              setPageSize(10)
              setPage(1)
            }}
          >Xóa bộ lọc</button>
        </div>
      </div>
      <p className="enrollments-message" aria-live="polite">
        {activeTotal} mục · Trang {page} / {Math.max(totalPages, 1)}
      </p>

      {activeView === 'waitlist' && (
        <p className="enrollments-message">
          Hàng chờ được sắp theo thời điểm đăng ký trong từng lớp. Hệ thống luôn mời người đầu tiên trước và chỉ khi lớp còn chỗ.
        </p>
      )}

      {isLoading ? (
        <TableSkeleton cols={5} rows={5} label="Đang tải yêu cầu ghi danh…" />
      ) : activeView === 'pending' && enrollments.length === 0 ? (
        <p className="enrollments-message">
          Hiện không có yêu cầu nào đang chờ xác nhận.
        </p>
      ) : activeView === 'pending' ? (
        <>
          {pendingClassGroups.length > 1 && (
            <div className="v2-subtabs v2-subtabs-scroll" role="tablist" aria-label="Lọc ghi danh theo lớp">
              <button
                type="button"
                role="tab"
                aria-selected={selectedClassFilter === 'ALL'}
                className={`v2-subtab${selectedClassFilter === 'ALL' ? ' is-active' : ''}`}
                onClick={() => setSelectedClassFilter('ALL')}
              >
                Tất cả lớp <span className="v2-subtab-count">{enrollments.length}</span>
              </button>
              {pendingClassGroups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedClassFilter === group.id}
                  className={`v2-subtab${selectedClassFilter === group.id ? ' is-active' : ''}`}
                  onClick={() => setSelectedClassFilter(group.id)}
                >
                  {group.code} <span className="v2-subtab-count">{group.count}</span>
                </button>
              ))}
            </div>
          )}
          <div className="v2-table-shell">
            <div className="v2-table-wrap">
              <table className="v2-compact-table" aria-label="Danh sách yêu cầu ghi danh chờ xác nhận">
                <thead>
                  <tr>
                    <th scope="col">Học viên</th>
                    <th scope="col">Lớp / Khóa học</th>
                    <th scope="col" style={{ width: 170 }}>Thời gian lớp</th>
                    <th scope="col" style={{ width: 130 }}>Trạng thái</th>
                    <th scope="col" style={{ width: 180, textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPendingEnrollments.map((enrollment) => (
                    <tr
                      key={enrollment.id}
                      className="is-clickable"
                      onClick={() => setInspectedEnrollment(enrollment)}
                    >
                      <td>
                        <span className="v2-cell-primary">{enrollment.student.fullName}</span>
                      </td>
                      <td>
                        <code>{enrollment.trainingClass.code}</code>{' '}
                        <span className="v2-cell-primary">{enrollment.trainingClass.name}</span>
                        <div className="v2-cell-muted">{enrollment.trainingClass.course.name}</div>
                      </td>
                      <td className="v2-cell-num v2-cell-muted">
                        {formatDate(enrollment.trainingClass.startDate)} – {formatDate(enrollment.trainingClass.endDate)}
                      </td>
                      <td>
                        <span className="status-badge">Chờ xác nhận</span>
                      </td>
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                          <button
                            className="v2-btn v2-btn-primary v2-btn-sm staff-confirm-button"
                            type="button"
                            disabled={actionId !== ''}
                            onClick={() => handleConfirm(enrollment.id)}
                          >
                            {actionId === enrollment.id ? 'Đang xác nhận…' : 'Xác nhận'}
                          </button>
                          <button
                            className="v2-btn v2-btn-secondary v2-btn-sm"
                            type="button"
                            onClick={() => setInspectedEnrollment(enrollment)}
                          >
                            Chi tiết
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : waitlisted.length === 0 ? (
        <p className="enrollments-message">Hiện không có học viên nào trong danh sách chờ.</p>
      ) : (
        <ul className="enrollment-list">
          {waitlistGroups.map((group) => {
            const first = group[0]
            return (
              <li className="enrollment-item" key={first.trainingClass.id}>
                <div className="enrollment-item-heading">
                  <div>
                    <p className="enrollment-course-code">
                      {first.trainingClass.course.code} · {first.trainingClass.code}
                    </p>
                    <h3>{first.trainingClass.course.name}</h3>
                  </div>
                  <span className="status-badge">{group.length} trong trang</span>
                </div>
                <p className="enrollment-class">Lớp {first.trainingClass.name}</p>
                <ol className="enrollment-list">
                  {group.map((enrollment) => (
                    <li className="enrollment-item" key={enrollment.id}>
                      <p className="enrollment-class">
                        {enrollment.student.fullName} · {enrollment.student.email}
                      </p>
                      <p className="enrollment-dates">Đăng ký: {formatDate(enrollment.enrolledAt)}</p>
                    </li>
                  ))}
                </ol>
                <button
                  className="primary-button staff-confirm-button"
                  type="button"
                  disabled={actionId !== ''}
                  onClick={() => void handlePromoteNext(first.trainingClass.id)}
                >
                  {actionId === first.trainingClass.id
                    ? 'Đang mời…'
                    : 'Mời người đầu hàng chờ vào chờ xác nhận'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {!isLoading && totalPages > 1 && (
        <nav className="managed-class-pagination" aria-label="Phân trang danh sách ghi danh">
          <button className="secondary-button" type="button" disabled={page <= 1} onClick={() => { setIsLoading(true); setPage((current) => Math.max(1, current - 1)) }}>Trang trước</button>
          <span>Trang {page} / {totalPages}</span>
          <button className="secondary-button" type="button" disabled={page >= totalPages} onClick={() => { setIsLoading(true); setPage((current) => Math.min(totalPages, current + 1)) }}>Trang sau</button>
        </nav>
      )}
      <Drawer
        open={Boolean(inspectedEnrollment)}
        title={inspectedEnrollment ? inspectedEnrollment.student.fullName : ''}
        subtitle={inspectedEnrollment ? `${inspectedEnrollment.trainingClass.code} · ${inspectedEnrollment.trainingClass.name}` : undefined}
        onClose={() => setInspectedEnrollment(null)}
        footer={
          inspectedEnrollment && (
            <>
              <button
                type="button"
                className="v2-btn v2-btn-secondary"
                onClick={() => setInspectedEnrollment(null)}
              >
                Đóng
              </button>
              <button
                type="button"
                className="v2-btn v2-btn-primary"
                disabled={actionId !== ''}
                onClick={() => {
                  const targetId = inspectedEnrollment.id
                  setInspectedEnrollment(null)
                  void handleConfirm(targetId)
                }}
              >
                Xác nhận ghi danh
              </button>
            </>
          )
        }
      >
        {inspectedEnrollment && (
          <div className="v2-kv-grid">
            <div className="v2-kv-item">
              <span>Học viên</span>
              <strong>{inspectedEnrollment.student.fullName}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Email</span>
              <strong>{inspectedEnrollment.student.email}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Khóa học</span>
              <strong>{inspectedEnrollment.trainingClass.course.code} · {inspectedEnrollment.trainingClass.course.name}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Lớp học</span>
              <strong>{inspectedEnrollment.trainingClass.code} · {inspectedEnrollment.trainingClass.name}</strong>
            </div>
            <div className="v2-kv-item full">
              <span>Thời gian khóa học</span>
              <strong>{formatDate(inspectedEnrollment.trainingClass.startDate)} – {formatDate(inspectedEnrollment.trainingClass.endDate)}</strong>
            </div>
          </div>
        )}
      </Drawer>
    </section>
  )
}
