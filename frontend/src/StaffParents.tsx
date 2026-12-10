import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { UserAvatar } from './components/ui/Charts'
import { CompactDataTable, RowActionMenu, type CompactColumn } from './components/ui/DataTable'
import { Drawer } from './components/ui/Drawer'
import {
  createParentAccount,
  getActiveParents,
  getActiveStudents,
  linkStudentsToParent,
  type ParentOption,
  type StudentOption,
} from './parents'

export default function StaffParents({
  accessToken,
}: {
  accessToken: string
}) {
  const [students, setStudents] = useState<StudentOption[]>([])
  const [parents, setParents] = useState<ParentOption[]>([])
  const [studentIds, setStudentIds] = useState<string[]>([])
  const [parentId, setParentId] = useState('')
  const [linkStudentIds, setLinkStudentIds] = useState<string[]>([])
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [isLinking, setIsLinking] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [parentSearch, setParentSearch] = useState('')
  const [parentPage, setParentPage] = useState(1)
  const [parentPageSize, setParentPageSize] = useState(10)
  const [inspectedParent, setInspectedParent] = useState<ParentOption | null>(null)

  const filteredParents = useMemo(() => {
    const q = parentSearch.trim().toLocaleLowerCase('vi-VN')
    if (!q) return parents
    return parents.filter((p) =>
      `${p.fullName} ${p.email}`.toLocaleLowerCase('vi-VN').includes(q),
    )
  }, [parentSearch, parents])

  const parentTotalPages = Math.max(1, Math.ceil(filteredParents.length / parentPageSize))
  const safeParentPage = Math.min(parentPage, parentTotalPages)
  const pagedParents = useMemo(
    () => filteredParents.slice((safeParentPage - 1) * parentPageSize, safeParentPage * parentPageSize),
    [filteredParents, safeParentPage, parentPageSize],
  )

  useEffect(() => {
    let isActive = true

    Promise.allSettled([getActiveStudents(accessToken), getActiveParents(accessToken)])
      .then(([studentResult, parentResult]) => {
        if (!isActive) return
        const loadErrors: string[] = []
        if (studentResult.status === 'fulfilled') {
          setStudents(studentResult.value)
          setStudentIds(studentResult.value[0] ? [studentResult.value[0].id] : [])
        } else {
          loadErrors.push(studentResult.reason instanceof Error
            ? studentResult.reason.message
            : 'Không thể tải danh sách học viên')
        }
        if (parentResult.status === 'fulfilled') {
          setParents(parentResult.value)
          setParentId(parentResult.value[0]?.id ?? '')
        } else {
          loadErrors.push(parentResult.reason instanceof Error
            ? parentResult.reason.message
            : 'Không thể tải danh sách phụ huynh')
        }
        if (loadErrors.length > 0) setError(loadErrors.join(' '))
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken])

  const selectedParent = parents.find((parent) => parent.id === parentId)
  const availableStudents = useMemo(() => {
    const linkedIds = new Set(selectedParent?.parentLinks.map(({ studentId }) => studentId) ?? [])
    return students.filter((student) => !linkedIds.has(student.id))
  }, [selectedParent, students])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsCreating(true)
    setError('')
    setNotice('')

    try {
      const parent = await createParentAccount(accessToken, {
        fullName,
        email,
        password,
        studentIds,
        ...(phone.trim() && { phone: phone.trim() }),
      })
      const createdParent: ParentOption = {
        ...parent,
        parentLinks: studentIds.map((studentId) => ({ studentId })),
      }
      setParents((current) => [...current, createdParent].sort((left, right) =>
        left.fullName.localeCompare(right.fullName, 'vi'),
      ))
      setParentId(parent.id)
      setLinkStudentIds([])
      setFullName('')
      setEmail('')
      setPhone('')
      setPassword('')
      setNotice(`Đã tạo tài khoản phụ huynh ${parent.fullName} và liên kết với ${studentIds.length} học viên.`)
      setStudentIds([])
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể tạo tài khoản phụ huynh',
      )
    } finally {
      setIsCreating(false)
    }
  }

  async function handleLinkStudents(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!parentId || linkStudentIds.length === 0) return
    setIsLinking(true)
    setError('')
    setNotice('')

    try {
      const linkedStudentIds = [...linkStudentIds]
      const linkedParentId = parentId
      const parentName = selectedParent?.fullName ?? 'phụ huynh'
      const result = await linkStudentsToParent(accessToken, linkedParentId, linkedStudentIds)
      setParents((current) => current.map((parent) => {
        if (parent.id !== linkedParentId) return parent
        const existingStudentIds = new Set(parent.parentLinks.map(({ studentId }) => studentId))
        const newLinks = linkedStudentIds
          .filter((studentId) => !existingStudentIds.has(studentId))
          .map((studentId) => ({ studentId }))
        return { ...parent, parentLinks: [...parent.parentLinks, ...newLinks] }
      }))
      setLinkStudentIds([])
      setNotice(`Đã liên kết ${result.linkedCount} học viên với ${parentName}.`)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể liên kết học viên với phụ huynh',
      )
    } finally {
      setIsLinking(false)
    }
  }

  return (
    <section className="enrollments-panel" aria-labelledby="staff-parents-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">QUẢN LÝ TÀI KHOẢN</p>
          <h2 id="staff-parents-title">Tài khoản phụ huynh</h2>
        </div>
        <span className="enrollment-count">{parents.length}</span>
      </div>

      <p className="enrollments-message">
        Nhân viên có thể tạo tài khoản phụ huynh hoặc liên kết thêm học viên vào tài khoản đang hoạt động.
      </p>

      {isLoading ? (
        <p className="enrollments-message">Đang tải danh sách học viên và phụ huynh…</p>
      ) : (
        <>
          <form className="class-form" onSubmit={handleCreate}>
            <h3>Tạo phụ huynh và liên kết học viên</h3>
            {students.length === 0 ? (
              <p className="enrollments-message">Chưa có học viên đang hoạt động để liên kết.</p>
            ) : (
              <>
                <fieldset className="parent-student-picker">
                  <legend>Học viên được liên kết (chọn tối đa 20)</legend>
                  {students.map((student) => (
                    <label className="parent-student-option" key={student.id}>
                      <input
                        type="checkbox"
                        checked={studentIds.includes(student.id)}
                        onChange={(event) => {
                          setStudentIds((current) => event.target.checked
                            ? current.length < 20 ? [...current, student.id] : current
                            : current.filter((id) => id !== student.id))
                        }}
                      />
                      <span>{student.fullName} · {student.email}</span>
                    </label>
                  ))}
                </fieldset>
                <p className="enrollments-message">Đã chọn {studentIds.length} học viên.</p>

                <div className="v2-form-grid-2">
                  <div className="v2-field-group">
                    <label htmlFor="parent-name">Họ tên phụ huynh</label>
                    <input
                      id="parent-name"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      minLength={2}
                      maxLength={100}
                      required
                    />
                  </div>
                  <div className="v2-field-group">
                    <label htmlFor="parent-email">Email đăng nhập</label>
                    <input
                      id="parent-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      maxLength={254}
                      required
                    />
                  </div>
                  <div className="v2-field-group">
                    <label htmlFor="parent-password">Mật khẩu ban đầu</label>
                    <input
                      id="parent-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      minLength={8}
                      maxLength={100}
                      required
                    />
                  </div>
                  <div className="v2-field-group">
                    <label htmlFor="parent-phone">Số điện thoại (không bắt buộc)</label>
                    <input
                      id="parent-phone"
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      maxLength={20}
                    />
                  </div>
                </div>

                <button className="primary-button" type="submit" disabled={isCreating || studentIds.length === 0 || studentIds.length > 20}>
                  {isCreating ? 'Đang tạo tài khoản…' : 'Tạo tài khoản phụ huynh'}
                </button>
              </>
            )}
          </form>

          <form className="class-form" onSubmit={handleLinkStudents}>
            <h3>Liên kết thêm học viên</h3>
            {parents.length === 0 ? (
              <p className="enrollments-message">Chưa có tài khoản phụ huynh đang hoạt động.</p>
            ) : (
              <>
                <label htmlFor="existing-parent">Tài khoản phụ huynh</label>
                <select
                  id="existing-parent"
                  value={parentId}
                  onChange={(event) => {
                    setParentId(event.target.value)
                    setLinkStudentIds([])
                  }}
                  required
                >
                  {parents.map((parent) => (
                    <option value={parent.id} key={parent.id}>
                      {parent.fullName} · {parent.email}
                    </option>
                  ))}
                </select>

                {availableStudents.length === 0 ? (
                  <p className="enrollments-message">
                    {students.length === 0
                      ? 'Chưa có học viên đang hoạt động.'
                      : 'Tài khoản phụ huynh này đã được liên kết với tất cả học viên đang hoạt động.'}
                  </p>
                ) : (
                  <>
                    <fieldset className="parent-student-picker">
                      <legend>Chọn học viên chưa liên kết (tối đa 20)</legend>
                      {availableStudents.map((student) => (
                        <label className="parent-student-option" key={student.id}>
                          <input
                            type="checkbox"
                            checked={linkStudentIds.includes(student.id)}
                            onChange={(event) => {
                              setLinkStudentIds((current) => event.target.checked
                                ? current.length < 20 ? [...current, student.id] : current
                                : current.filter((id) => id !== student.id))
                            }}
                          />
                          <span>{student.fullName} · {student.email}</span>
                        </label>
                      ))}
                    </fieldset>
                    <p className="enrollments-message">
                      Đã liên kết {selectedParent?.parentLinks.length ?? 0}; đã chọn thêm {linkStudentIds.length} học viên.
                    </p>
                    <button className="primary-button" type="submit" disabled={isLinking || linkStudentIds.length === 0}>
                      {isLinking ? 'Đang liên kết…' : 'Liên kết học viên đã chọn'}
                    </button>
                  </>
                )}
              </>
            )}
          </form>
        </>
      )}

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      {!isLoading && (
        <>
          <h3 className="class-list-title">Danh sách tài khoản phụ huynh</h3>
          <div className="v2-table-toolbar">
            <div className="v2-table-search-wrap">
              <input
                type="search"
                value={parentSearch}
                onChange={(event) => {
                  setParentSearch(event.target.value)
                  setParentPage(1)
                }}
                placeholder="Tìm phụ huynh theo tên hoặc email…"
                aria-label="Tìm phụ huynh"
                maxLength={100}
              />
            </div>
            <span className="v2-cell-muted">{filteredParents.length} phụ huynh</span>
          </div>
          {(() => {
            const parentColumns: CompactColumn<ParentOption>[] = [
              {
                key: 'name',
                header: 'Họ tên phụ huynh',
                render: (parent) => (
                  <div className="v2-cell-media">
                    <UserAvatar name={parent.fullName} size="sm" />
                    <span className="v2-cell-primary">{parent.fullName}</span>
                  </div>
                ),
              },
              {
                key: 'linked',
                header: 'Học viên liên kết',
                align: 'right',
                width: '150px',
                render: (parent) => <span className="v2-cell-num">{parent.parentLinks.length} học viên</span>,
              },
              {
                key: 'contact',
                header: 'Liên hệ',
                render: (parent) => <span className="v2-cell-muted">{parent.email}</span>,
              },
              {
                key: 'status',
                header: 'Trạng thái',
                width: '140px',
                render: () => <span className="status-badge status-confirmed">Đang hoạt động</span>,
              },
              {
                key: 'actions',
                header: 'Thao tác',
                align: 'right',
                width: '88px',
                render: (parent) => (
                  <RowActionMenu
                    label={`Thao tác với ${parent.fullName}`}
                    actions={[
                      { label: 'Xem hồ sơ & liên kết', onClick: () => setInspectedParent(parent) },
                    ]}
                  />
                ),
              },
            ]
            return (
              <CompactDataTable
                columns={parentColumns}
                rows={pagedParents}
                rowKey={(parent) => parent.id}
                onRowClick={(parent) => setInspectedParent(parent)}
                emptyTitle="Chưa có tài khoản phụ huynh phù hợp"
                emptyDescription="Tạo tài khoản phụ huynh mới phía trên hoặc đổi từ khóa tìm kiếm."
                ariaLabel="Danh sách phụ huynh đang hoạt động"
                page={safeParentPage}
                totalPages={parentTotalPages}
                totalItems={filteredParents.length}
                pageSize={parentPageSize}
                onPageChange={setParentPage}
                onPageSizeChange={(size) => {
                  setParentPageSize(size)
                  setParentPage(1)
                }}
              />
            )
          })()}

          <Drawer
            open={Boolean(inspectedParent)}
            title={inspectedParent?.fullName ?? ''}
            subtitle={inspectedParent ? `Phụ huynh · ${inspectedParent.parentLinks.length} học viên liên kết` : undefined}
            onClose={() => setInspectedParent(null)}
            footer={
              <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setInspectedParent(null)}>
                Đóng
              </button>
            }
          >
            {inspectedParent && (
              <>
                <div className="v2-kv-grid">
                  <div className="v2-kv-item full">
                    <span>Email đăng nhập</span>
                    <strong>{inspectedParent.email}</strong>
                  </div>
                  <div className="v2-kv-item">
                    <span>Trạng thái</span>
                    <strong>Đang hoạt động</strong>
                  </div>
                  <div className="v2-kv-item">
                    <span>Số học viên liên kết</span>
                    <strong>{inspectedParent.parentLinks.length}</strong>
                  </div>
                </div>
                <div className="v2-kv-item full">
                  <span>Danh sách học viên đã liên kết</span>
                  <strong>
                    {inspectedParent.parentLinks.length === 0
                      ? 'Chưa liên kết học viên'
                      : inspectedParent.parentLinks
                        .map(({ studentId }) => students.find((s) => s.id === studentId)?.fullName ?? studentId.slice(0, 8))
                        .join(', ')}
                  </strong>
                </div>
              </>
            )}
          </Drawer>
        </>
      )}
    </section>
  )
}
