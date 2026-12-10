import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { UserAvatar } from './components/ui/Charts'
import { CompactDataTable, RowActionMenu, type CompactColumn } from './components/ui/DataTable'
import { Drawer } from './components/ui/Drawer'
import { PlusIcon, RefreshIcon } from './components/ui/Icons'
import { Modal } from './components/ui/Modal'
import {
  createTeacherAccount,
  getActiveTeachers,
  type TeacherOption,
} from './trainingClasses'

function shortTeacherCode(id: string) {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '')
  return `GV-${clean.slice(-6).toUpperCase()}`
}

export default function StaffTeachers({
  accessToken,
}: {
  accessToken: string
}) {
  const [teachers, setTeachers] = useState<TeacherOption[]>([])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherOption | null>(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let isActive = true

    getActiveTeachers(accessToken)
      .then((result) => {
        if (isActive) setTeachers(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải danh sách giáo viên',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken, reloadKey])

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('vi-VN')
    if (!q) return teachers
    return teachers.filter((t) =>
      `${t.fullName} ${t.email} ${shortTeacherCode(t.id)}`.toLocaleLowerCase('vi-VN').includes(q),
    )
  }, [search, teachers])

  const totalPages = Math.max(1, Math.ceil(filteredTeachers.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedTeachers = useMemo(
    () => filteredTeachers.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredTeachers, safePage, pageSize],
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsCreating(true)
    setError('')
    setNotice('')

    try {
      const teacher = await createTeacherAccount(accessToken, {
        fullName,
        email,
        password,
        ...(phone.trim() && { phone: phone.trim() }),
      })
      setTeachers((current) =>
        [...current, teacher].sort((left, right) =>
          left.fullName.localeCompare(right.fullName, 'vi'),
        ),
      )
      setFullName('')
      setEmail('')
      setPhone('')
      setPassword('')
      setIsCreateOpen(false)
      setNotice(`Đã tạo tài khoản giáo viên ${teacher.fullName}.`)
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể tạo tài khoản giáo viên',
      )
    } finally {
      setIsCreating(false)
    }
  }

  const columns: CompactColumn<TeacherOption>[] = [
    {
      key: 'code',
      header: 'Mã giáo viên',
      width: '130px',
      render: (teacher) => <code>{shortTeacherCode(teacher.id)}</code>,
    },
    {
      key: 'name',
      header: 'Họ tên',
      render: (teacher) => (
        <div className="v2-cell-media">
          <UserAvatar name={teacher.fullName} size="sm" />
          <span className="v2-cell-primary">{teacher.fullName}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      width: '150px',
      render: () => <span className="status-badge status-confirmed">Đang hoạt động</span>,
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      width: '90px',
      render: (teacher) => (
        <RowActionMenu
          label={`Thao tác với ${teacher.fullName}`}
          actions={[
            { label: 'Xem hồ sơ chi tiết', onClick: () => setSelectedTeacher(teacher) },
          ]}
        />
      ),
    },
  ]

  return (
    <section className="enrollments-panel" aria-labelledby="staff-teachers-title">
      <div className="enrollments-heading">
        <div>
          <h2 id="staff-teachers-title">Tài khoản giáo viên</h2>
        </div>
        <div className="payment-action-row" style={{ marginTop: 0 }}>
          <button
            className="v2-btn v2-btn-secondary"
            type="button"
            disabled={isLoading}
            onClick={() => {
              setIsLoading(true)
              setReloadKey((k) => k + 1)
            }}
          >
            <RefreshIcon />
            <span>Làm mới</span>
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
            <span>Tạo giáo viên</span>
          </button>
        </div>
      </div>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      <div className="v2-table-toolbar">
        <div className="v2-table-search-wrap">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Tìm theo mã, tên hoặc email giáo viên…"
            aria-label="Tìm giáo viên"
            maxLength={100}
          />
        </div>
        <span className="v2-cell-muted">{filteredTeachers.length} giáo viên</span>
      </div>

      <CompactDataTable
        columns={columns}
        rows={pagedTeachers}
        rowKey={(teacher) => teacher.id}
        onRowClick={(teacher) => setSelectedTeacher(teacher)}
        isLoading={isLoading}
        emptyTitle="Chưa có tài khoản giáo viên phù hợp"
        emptyDescription="Bấm “Tạo giáo viên” để thêm mới hoặc điều chỉnh từ khóa tìm kiếm."
        ariaLabel="Danh sách giáo viên đang hoạt động"
        page={safePage}
        totalPages={totalPages}
        totalItems={filteredTeachers.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
      />

      <Modal
        open={isCreateOpen}
        title="Tạo tài khoản giáo viên"
        subtitle="Sau khi tạo, giáo viên có thể được phân công trong mục Lớp học & phân công."
        onClose={() => setIsCreateOpen(false)}
        footer={
          <>
            <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setIsCreateOpen(false)}>
              Hủy
            </button>
            <button
              className="v2-btn v2-btn-primary"
              type="submit"
              form="create-teacher-form"
              disabled={isCreating}
            >
              {isCreating ? 'Đang tạo…' : 'Tạo tài khoản giáo viên'}
            </button>
          </>
        }
      >
        <form id="create-teacher-form" className="v2-modal-form" onSubmit={handleSubmit}>
          <div className="v2-filter-field">
            <label htmlFor="teacher-name">Họ và tên *</label>
            <input
              id="teacher-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              minLength={2}
              maxLength={100}
              required
            />
          </div>
          <div className="v2-filter-field">
            <label htmlFor="teacher-email">Email đăng nhập *</label>
            <input
              id="teacher-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={254}
              required
            />
          </div>
          <div className="v2-filter-field">
            <label htmlFor="teacher-password">Mật khẩu ban đầu *</label>
            <input
              id="teacher-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={100}
              required
            />
          </div>
          <div className="v2-filter-field">
            <label htmlFor="teacher-phone">Số điện thoại (không bắt buộc)</label>
            <input
              id="teacher-phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              maxLength={20}
            />
          </div>
        </form>
      </Modal>

      <Drawer
        open={Boolean(selectedTeacher)}
        title={selectedTeacher?.fullName ?? ''}
        subtitle={selectedTeacher ? `${shortTeacherCode(selectedTeacher.id)} · Giáo viên` : undefined}
        onClose={() => setSelectedTeacher(null)}
        footer={
          <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setSelectedTeacher(null)}>
            Đóng
          </button>
        }
      >
        {selectedTeacher && (
          <div className="v2-kv-grid">
            <div className="v2-kv-item">
              <span>Mã giáo viên</span>
              <strong>{shortTeacherCode(selectedTeacher.id)}</strong>
            </div>
            <div className="v2-kv-item">
              <span>Trạng thái</span>
              <strong>Đang hoạt động</strong>
            </div>
            <div className="v2-kv-item full">
              <span>Họ và tên</span>
              <strong>{selectedTeacher.fullName}</strong>
            </div>
            <div className="v2-kv-item full">
              <span>Email đăng nhập</span>
              <strong>{selectedTeacher.email}</strong>
            </div>
          </div>
        )}
      </Drawer>
    </section>
  )
}
