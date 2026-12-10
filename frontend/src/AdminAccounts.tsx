import { useEffect, useState, type FormEvent } from 'react'
import {
  createAdminAccount,
  getAdminAccountsPage,
  setAdminAccountActive,
  type AdminAccount,
  type AdminAccountsPage,
  type AdminAccountRole,
} from './admin'
import { getActiveStudents, type StudentOption } from './parents'
import { UserAvatar } from './components/ui/Charts'
import { RowActionMenu, TableSkeleton } from './components/ui/DataTable'
import { Drawer } from './components/ui/Drawer'
import { Modal } from './components/ui/Modal'
import { PlusIcon, RefreshIcon } from './components/ui/Icons'

const roleLabels: Record<AdminAccountRole, string> = {
  ADMIN: 'Quản trị viên',
  TRAINING_STAFF: 'Nhân viên đào tạo',
  TEACHER: 'Giáo viên',
  PARENT: 'Phụ huynh',
  STUDENT: 'Học viên',
}

const roleTabs: Array<{ value: 'all' | AdminAccountRole; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'ADMIN', label: 'Quản trị viên' },
  { value: 'TRAINING_STAFF', label: 'Nhân viên đào tạo' },
  { value: 'TEACHER', label: 'Giáo viên' },
  { value: 'STUDENT', label: 'Học viên' },
  { value: 'PARENT', label: 'Phụ huynh' },
]

const emptyDraft = () => ({
  fullName: '',
  email: '',
  password: '',
  phone: '',
  role: 'STUDENT' as AdminAccountRole,
})

type StatusFilter = 'all' | 'active' | 'inactive'

const emptyPage: AdminAccountsPage = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 20,
  totalPages: 0,
}

function formatShortCode(id: string) {
  return id.slice(-8).toUpperCase()
}

export default function AdminAccounts({
  accessToken,
  currentUserId,
}: {
  accessToken: string
  currentUserId: string
}) {
  const [accountsPage, setAccountsPage] = useState<AdminAccountsPage>(emptyPage)
  const accounts = accountsPage.items
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | AdminAccountRole>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [createdFrom, setCreatedFrom] = useState('')
  const [createdTo, setCreatedTo] = useState('')
  const [sortBy, setSortBy] = useState<'fullName' | 'email' | 'role' | 'createdAt' | 'isActive'>('fullName')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [busyAccountId, setBusyAccountId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState<AdminAccount | null>(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [studentOptions, setStudentOptions] = useState<StudentOption[]>([])
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([])
  const [isLoadingStudents, setIsLoadingStudents] = useState(false)
  const [isCreating, setIsCreating] = useState(false)

  function refreshAccounts() {
    setRefreshVersion((current) => current + 1)
  }

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      setIsLoading(true)
      setError('')
      void getAdminAccountsPage(accessToken, {
        q: search.trim() || undefined,
        role: roleFilter === 'all' ? undefined : roleFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
        createdFrom: createdFrom || undefined,
        createdTo: createdTo || undefined,
        sortBy,
        sortOrder,
        page,
        pageSize,
      })
        .then((result) => {
          if (!active) return
          setAccountsPage(result)
          if (page > Math.max(1, result.totalPages)) setPage(Math.max(1, result.totalPages))
        })
        .catch((caughtError: unknown) => {
          if (active) {
            setAccountsPage(emptyPage)
            setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải danh sách tài khoản')
          }
        })
        .finally(() => { if (active) setIsLoading(false) })
    }, search ? 250 : 0)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [accessToken, createdFrom, createdTo, page, pageSize, refreshVersion, roleFilter, search, sortBy, sortOrder, statusFilter])

  useEffect(() => {
    if (!isCreateOpen || draft.role !== 'PARENT') return
    let active = true
    getActiveStudents(accessToken)
      .then((students) => { if (active) setStudentOptions(students) })
      .catch((caughtError: unknown) => {
        if (active) setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải danh sách học viên')
      })
      .finally(() => { if (active) setIsLoadingStudents(false) })
    return () => { active = false }
  }, [accessToken, draft.role, isCreateOpen])

  async function toggleStatus(account: AdminAccount) {
    const nextIsActive = !account.isActive
    const action = nextIsActive ? 'kích hoạt' : 'tạm khóa'
    if (!window.confirm(`Bạn có chắc muốn ${action} tài khoản ${account.fullName}?`)) return

    setBusyAccountId(account.id)
    setError('')
    setNotice('')
    try {
      const updated = await setAdminAccountActive(accessToken, account.id, nextIsActive)
      setAccountsPage((current) => ({
        ...current,
        items: current.items.map((item) => item.id === updated.id ? updated : item),
      }))
      setSelectedAccount((current) => (current?.id === updated.id ? updated : current))
      setNotice(`Đã ${action} tài khoản ${updated.fullName}.`)
      refreshAccounts()
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể cập nhật trạng thái tài khoản')
    } finally {
      setBusyAccountId('')
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.role === 'PARENT' && selectedStudentIds.length === 0) {
      setError('Chọn ít nhất một học viên để liên kết với tài khoản phụ huynh.')
      return
    }

    setIsCreating(true)
    setError('')
    setNotice('')
    try {
      const created = await createAdminAccount(accessToken, {
        fullName: draft.fullName,
        email: draft.email,
        password: draft.password,
        phone: draft.phone,
        role: draft.role,
        ...(draft.role === 'PARENT' ? { studentIds: selectedStudentIds } : {}),
      })
      setPage(1)
      refreshAccounts()
      setDraft(emptyDraft())
      setSelectedStudentIds([])
      setIsCreateOpen(false)
      setNotice(`Đã tạo tài khoản ${created.fullName} (${roleLabels[created.role as AdminAccountRole]}).`)
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể tạo tài khoản')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <section className="enrollments-panel" aria-labelledby="admin-accounts-title">
      <div className="enrollments-heading">
        <div>
          <h2 id="admin-accounts-title">Quản lý tài khoản</h2>
        </div>
        <div className="payment-action-row" style={{ marginTop: 0 }}>
          <button
            className="v2-btn v2-btn-secondary"
            type="button"
            onClick={refreshAccounts}
            disabled={isLoading}
          >
            <RefreshIcon />
            <span>{isLoading ? 'Đang tải…' : 'Làm mới'}</span>
          </button>
          <button
            className="v2-btn v2-btn-primary"
            type="button"
            onClick={() => {
              setError('')
              setIsCreateOpen(true)
            }}
          >
            <PlusIcon />
            <span>Tạo tài khoản</span>
          </button>
        </div>
      </div>

      <div className="v2-subtabs" role="tablist" aria-label="Phân loại tài khoản theo vai trò">
        {roleTabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={roleFilter === tab.value}
            className={`v2-subtab${roleFilter === tab.value ? ' is-active' : ''}`}
            onClick={() => {
              setRoleFilter(tab.value)
              setPage(1)
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="admin-account-filters">
        <label className="admin-account-search">
          <span>Tìm theo tên, email hoặc SĐT</span>
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} type="search" maxLength={100} placeholder="Nhập từ khóa…" />
        </label>
        <label>
          <span>Trạng thái</span>
          <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value as StatusFilter); setPage(1) }}>
            <option value="all">Tất cả</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Đã tạm khóa</option>
          </select>
        </label>
        <label>
          <span>Từ ngày</span>
          <input type="date" value={createdFrom} max={createdTo || undefined} onChange={(event) => { setCreatedFrom(event.target.value); setPage(1) }} />
        </label>
        <label>
          <span>Đến ngày</span>
          <input type="date" value={createdTo} min={createdFrom || undefined} onChange={(event) => { setCreatedTo(event.target.value); setPage(1) }} />
        </label>
        <label>
          <span>Sắp xếp</span>
          <select value={sortBy} onChange={(event) => { setSortBy(event.target.value as typeof sortBy); setPage(1) }}>
            <option value="fullName">Họ tên</option>
            <option value="email">Email</option>
            <option value="role">Vai trò</option>
            <option value="createdAt">Ngày tạo</option>
            <option value="isActive">Trạng thái</option>
          </select>
        </label>
        <label>
          <span>Thứ tự</span>
          <select value={sortOrder} onChange={(event) => { setSortOrder(event.target.value as 'asc' | 'desc'); setPage(1) }}>
            <option value="asc">Tăng dần</option>
            <option value="desc">Giảm dần</option>
          </select>
        </label>
        <label>
          <span>Hiển thị</span>
          <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}>
            {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size} dòng</option>)}
          </select>
        </label>
        <button
          className="v2-btn v2-btn-secondary admin-account-clear-filters"
          type="button"
          onClick={() => {
            setSearch('')
            setRoleFilter('all')
            setStatusFilter('all')
            setCreatedFrom('')
            setCreatedTo('')
            setSortBy('fullName')
            setSortOrder('asc')
            setPage(1)
          }}
        >
          Đặt lại
        </button>
      </div>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      {isLoading && accounts.length === 0 ? (
        <TableSkeleton cols={5} rows={6} label="Đang tải tài khoản…" />
      ) : accounts.length === 0 ? (
        <div className="v2-table-empty" role="status">
          <strong>Không tìm thấy tài khoản phù hợp</strong>
          <p>Thử thay đổi vai trò, trạng thái hoặc từ khóa tìm kiếm.</p>
        </div>
      ) : (
        <div className={`v2-table-shell${isLoading ? ' is-refreshing' : ''}`}>
          <div className="v2-table-wrap admin-table-wrap">
            <table className="v2-compact-table" aria-label="Danh sách tài khoản người dùng">
              <thead>
                <tr>
                  <th scope="col" style={{ width: 112 }}>Mã</th>
                  <th scope="col">Họ tên</th>
                  {roleFilter === 'PARENT' ? (
                    <th scope="col">Liên hệ</th>
                  ) : roleFilter === 'all' ? (
                    <th scope="col" style={{ width: 168 }}>Vai trò</th>
                  ) : null}
                  <th scope="col" style={{ width: 136 }}>Trạng thái</th>
                  <th scope="col" style={{ width: 88, textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => {
                  const isSelf = account.id === currentUserId
                  return (
                    <tr
                      key={account.id}
                      className="is-clickable"
                      onClick={() => setSelectedAccount(account)}
                    >
                      <td><code>{formatShortCode(account.id)}</code></td>
                      <td>
                        <div className="v2-cell-media">
                          <UserAvatar name={account.fullName} size="sm" />
                          <button
                            type="button"
                            className="v2-drill-crumb"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedAccount(account)
                            }}
                          >
                            {account.fullName}
                          </button>
                        </div>
                      </td>
                      {roleFilter === 'PARENT' ? (
                        <td><span className="v2-cell-muted">{account.phone || account.email}</span></td>
                      ) : roleFilter === 'all' ? (
                        <td>{roleLabels[account.role as AdminAccountRole] ?? account.role}</td>
                      ) : null}
                      <td>
                        <span className={`status-badge ${account.isActive ? 'status-confirmed' : 'status-cancelled'}`}>
                          {account.isActive ? 'Hoạt động' : 'Tạm khóa'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <RowActionMenu
                          label={`Thao tác với ${account.fullName}`}
                          actions={[
                            {
                              label: 'Xem hồ sơ chi tiết',
                              onClick: () => setSelectedAccount(account),
                            },
                            {
                              label: busyAccountId === account.id
                                ? 'Đang cập nhật…'
                                : account.isActive
                                  ? 'Tạm khóa tài khoản'
                                  : 'Kích hoạt tài khoản',
                              destructive: account.isActive,
                              disabled: isSelf || busyAccountId === account.id,
                              onClick: () => void toggleStatus(account),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <nav className="v2-table-pagination" aria-label="Phân trang tài khoản">
            <div className="v2-table-pagination-meta" aria-live="polite">
              <span>
                Hiển thị {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, accountsPage.total)} / {accountsPage.total.toLocaleString('vi-VN')} tài khoản
              </span>
            </div>
            <div className="v2-table-pagination-actions">
              <button className="v2-btn v2-btn-secondary v2-btn-sm" type="button" disabled={isLoading || page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                Trang trước
              </button>
              <span className="v2-table-page-indicator">{page} / {Math.max(accountsPage.totalPages, 1)}</span>
              <button className="v2-btn v2-btn-secondary v2-btn-sm" type="button" disabled={isLoading || page >= accountsPage.totalPages} onClick={() => setPage((current) => Math.min(accountsPage.totalPages, current + 1))}>
                Trang sau
              </button>
            </div>
          </nav>
        </div>
      )}

      <Modal
        open={isCreateOpen}
        title="Tạo tài khoản mới"
        subtitle="Chọn vai trò và đặt mật khẩu ban đầu. Tài khoản phụ huynh cần liên kết ít nhất một học viên."
        onClose={() => setIsCreateOpen(false)}
        size="lg"
      >
        <form className="admin-account-create" style={{ border: 0, padding: 0, boxShadow: 'none' }} onSubmit={(event) => void createAccount(event)}>
          <div className="admin-account-create-fields">
            <label>
              <span>Họ và tên</span>
              <input
                required
                minLength={2}
                maxLength={100}
                value={draft.fullName}
                onChange={(event) => setDraft((current) => ({ ...current, fullName: event.target.value }))}
                autoComplete="name"
              />
            </label>
            <label>
              <span>Email đăng nhập</span>
              <input
                required
                type="email"
                maxLength={254}
                value={draft.email}
                onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))}
                autoComplete="off"
              />
            </label>
            <label>
              <span>Mật khẩu ban đầu</span>
              <input
                required
                type="password"
                minLength={8}
                maxLength={100}
                value={draft.password}
                onChange={(event) => setDraft((current) => ({ ...current, password: event.target.value }))}
                autoComplete="new-password"
              />
            </label>
            <label>
              <span>Số điện thoại (không bắt buộc)</span>
              <input
                maxLength={20}
                value={draft.phone}
                onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))}
                autoComplete="tel"
              />
            </label>
            <label>
              <span>Vai trò</span>
              <select
                value={draft.role}
                onChange={(event) => {
                  const role = event.target.value as AdminAccountRole
                  setDraft((current) => ({ ...current, role }))
                  setSelectedStudentIds([])
                  setError('')
                  if (role === 'PARENT') setIsLoadingStudents(true)
                  else {
                    setIsLoadingStudents(false)
                    setStudentOptions([])
                  }
                }}
              >
                {Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
              </select>
            </label>
          </div>

          {draft.role === 'PARENT' && (
            <fieldset className="admin-account-student-picker">
              <legend>Học viên được liên kết</legend>
              {isLoadingStudents ? (
                <p className="enrollments-message">Đang tải học viên…</p>
              ) : studentOptions.length === 0 ? (
                <p className="enrollments-message">Chưa có học viên đang hoạt động để liên kết.</p>
              ) : (
                <div className="admin-account-student-options">
                  {studentOptions.map((student) => {
                    const checked = selectedStudentIds.includes(student.id)
                    return (
                      <label className="admin-account-student-option" key={student.id}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && selectedStudentIds.length >= 20}
                          onChange={(event) => setSelectedStudentIds((current) => event.target.checked
                            ? [...current, student.id]
                            : current.filter((id) => id !== student.id))}
                        />
                        <span>{student.fullName} <small>{student.email}</small></span>
                      </label>
                    )
                  })}
                </div>
              )}
              <p className="admin-account-help">Đã chọn {selectedStudentIds.length} / 20 học viên.</p>
            </fieldset>
          )}

          <div className="payment-action-row" style={{ justifyContent: 'flex-end' }}>
            <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setIsCreateOpen(false)}>
              Hủy
            </button>
            <button
              className="v2-btn v2-btn-primary"
              type="submit"
              disabled={isCreating || isLoadingStudents || (draft.role === 'PARENT' && studentOptions.length === 0)}
            >
              {isCreating ? 'Đang tạo…' : 'Xác nhận tạo tài khoản'}
            </button>
          </div>
        </form>
      </Modal>

      <Drawer
        open={selectedAccount !== null}
        title={selectedAccount?.fullName ?? 'Hồ sơ tài khoản'}
        subtitle={selectedAccount ? `${roleLabels[selectedAccount.role as AdminAccountRole] ?? selectedAccount.role} · Mã ${formatShortCode(selectedAccount.id)}` : undefined}
        onClose={() => setSelectedAccount(null)}
        footer={
          selectedAccount ? (
            <>
              <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setSelectedAccount(null)}>
                Đóng
              </button>
              <button
                className={selectedAccount.isActive ? 'v2-btn v2-btn-destructive' : 'v2-btn v2-btn-primary'}
                type="button"
                disabled={selectedAccount.id === currentUserId || busyAccountId === selectedAccount.id}
                onClick={() => void toggleStatus(selectedAccount)}
              >
                {selectedAccount.isActive ? 'Tạm khóa tài khoản' : 'Kích hoạt tài khoản'}
              </button>
            </>
          ) : null
        }
      >
        {selectedAccount && (
          <>
            <div className="v2-kv-grid">
              <div className="v2-kv-item">
                <span>Mã định danh</span>
                <code>{selectedAccount.id}</code>
              </div>
              <div className="v2-kv-item">
                <span>Trạng thái</span>
                <strong>{selectedAccount.isActive ? 'Đang hoạt động' : 'Đã tạm khóa'}</strong>
              </div>
              <div className="v2-kv-item full">
                <span>Email đăng nhập</span>
                <strong>{selectedAccount.email}</strong>
              </div>
              <div className="v2-kv-item">
                <span>Số điện thoại</span>
                <strong>{selectedAccount.phone || 'Chưa cập nhật'}</strong>
              </div>
              <div className="v2-kv-item">
                <span>Ngày tạo</span>
                <strong>{new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(selectedAccount.createdAt))}</strong>
              </div>
            </div>
            <p className="vietqr-note">
              Vì lý do bảo mật, hệ thống không hiển thị mật khẩu, chuỗi băm mật khẩu hay token phiên của người dùng. Tài khoản quản trị đang hoạt động cuối cùng được bảo vệ khỏi việc tạm khóa.
            </p>
          </>
        )}
      </Drawer>
    </section>
  )
}
