import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CompactDataTable, type CompactColumn } from './components/ui/DataTable'
import { getCourseVisual } from './components/ui/courseVisuals'
import { Drawer } from './components/ui/Drawer'
import { createProgram, getPrograms, updateProgram, type TrainingProgram } from './programs'

type ProgramForm = { code: string; name: string; description: string }

const emptyForm: ProgramForm = { code: '', name: '', description: '' }

export default function StaffPrograms({ accessToken }: { accessToken: string }) {
  const [programs, setPrograms] = useState<TrainingProgram[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [actionId, setActionId] = useState('')
  const [editingId, setEditingId] = useState('')
  const [editForm, setEditForm] = useState<ProgramForm | null>(null)
  const [form, setForm] = useState<ProgramForm>(emptyForm)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [selectedProgram, setSelectedProgram] = useState<TrainingProgram | null>(null)

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('vi-VN')
    if (!q) return programs
    return programs.filter((p) =>
      `${p.code} ${p.name} ${p.description ?? ''}`.toLocaleLowerCase('vi-VN').includes(q),
    )
  }, [programs, search])

  const totalPages = Math.max(1, Math.ceil(filteredPrograms.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedPrograms = useMemo(
    () => filteredPrograms.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredPrograms, safePage, pageSize],
  )

  useEffect(() => {
    let isCurrent = true
    getPrograms(accessToken)
      .then((result) => { if (isCurrent) setPrograms(result) })
      .catch((caughtError: unknown) => {
        if (isCurrent) setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải chương trình đào tạo')
      })
      .finally(() => { if (isCurrent) setIsLoading(false) })
    return () => { isCurrent = false }
  }, [accessToken])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      const program = await createProgram(accessToken, {
        code: form.code,
        name: form.name,
        description: form.description.trim() || undefined,
      })
      setPrograms((current) => [...current, program].sort((a, b) => a.name.localeCompare(b.name, 'vi')))
      setForm(emptyForm)
      setNotice(`Đã tạo chương trình ${program.name}. Bạn có thể gắn khóa học vào chương trình này.`)
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể tạo chương trình đào tạo')
    } finally {
      setIsSaving(false)
    }
  }

  function beginEditing(program: TrainingProgram) {
    setEditingId(program.id)
    setEditForm({ code: program.code, name: program.name, description: program.description ?? '' })
    setError('')
    setNotice('')
  }

  function cancelEditing() {
    setEditingId('')
    setEditForm(null)
    setError('')
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>, programId: string) {
    event.preventDefault()
    if (!editForm) return
    setActionId(programId)
    setError('')
    setNotice('')
    try {
      const updated = await updateProgram(accessToken, programId, {
        code: editForm.code,
        name: editForm.name,
        description: editForm.description.trim(),
      })
      setPrograms((current) => current.map((program) => program.id === updated.id ? updated : program))
      setEditingId('')
      setEditForm(null)
      setNotice(`Đã cập nhật chương trình ${updated.name}.`)
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể cập nhật chương trình')
    } finally {
      setActionId('')
    }
  }

  async function handleActiveChange(program: TrainingProgram) {
    setActionId(program.id)
    setError('')
    setNotice('')
    try {
      const updated = await updateProgram(accessToken, program.id, { isActive: !program.isActive })
      setPrograms((current) => current.map((item) => item.id === updated.id ? updated : item))
      setNotice(`Đã ${updated.isActive ? 'mở lại' : 'tạm ngừng'} chương trình ${updated.name}.`)
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể cập nhật chương trình')
    } finally {
      setActionId('')
    }
  }

  function updateCreateField(field: keyof ProgramForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function updateEditField(field: keyof ProgramForm, value: string) {
    setEditForm((current) => current ? { ...current, [field]: value } : current)
  }

  return (
    <section className="enrollments-panel" aria-labelledby="staff-programs-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">ĐÀO TẠO</p>
          <h2 id="staff-programs-title">Chương trình đào tạo</h2>
        </div>
        <span className="enrollment-count">{programs.length}</span>
      </div>

      <p className="description">Nhóm các khóa học theo lộ trình; khóa học và trình độ được quản lý riêng trong từng chương trình.</p>

      <form className="class-form" onSubmit={handleCreate}>
        <h3>Tạo chương trình mới</h3>
        <div className="class-form-grid">
          <div>
            <label htmlFor="program-code">Mã chương trình</label>
            <input id="program-code" value={form.code} onChange={(event) => updateCreateField('code', event.target.value)} maxLength={30} required />
          </div>
          <div>
            <label htmlFor="program-name">Tên chương trình</label>
            <input id="program-name" value={form.name} onChange={(event) => updateCreateField('name', event.target.value)} maxLength={150} required />
          </div>
          <div>
            <label htmlFor="program-description">Mô tả (không bắt buộc)</label>
            <input id="program-description" value={form.description} onChange={(event) => updateCreateField('description', event.target.value)} maxLength={1000} />
          </div>
        </div>
        <button className="primary-button" type="submit" disabled={isSaving}>
          {isSaving ? 'Đang tạo…' : 'Tạo chương trình'}
        </button>
      </form>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      <h3 className="class-list-title">Danh sách chương trình</h3>
      <div className="v2-table-toolbar">
        <div className="v2-table-search-wrap">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Tìm mã hoặc tên chương trình đào tạo…"
            aria-label="Tìm chương trình đào tạo"
            maxLength={100}
          />
        </div>
        <span className="v2-cell-muted">{filteredPrograms.length} chương trình</span>
      </div>

      {(() => {
        const columns: CompactColumn<TrainingProgram>[] = [
          {
            key: 'code',
            header: 'Mã chương trình',
            width: '140px',
            render: (program) => <code>{program.code}</code>,
          },
          {
            key: 'name',
            header: 'Tên chương trình',
            render: (program) => {
              const visual = getCourseVisual(program)
              return (
                <div className="v2-cell-media">
                  <img
                    src={visual.src}
                    alt={visual.alt}
                    width={48}
                    height={30}
                    loading="lazy"
                    decoding="async"
                    className="v2-row-thumb"
                  />
                  <span className="v2-cell-primary">{program.name}</span>
                </div>
              )
            },
          },
          {
            key: 'courses',
            header: 'Số khóa học',
            align: 'right',
            width: '120px',
            render: (program) => <span className="v2-cell-num">{program._count.courses}</span>,
          },
          {
            key: 'status',
            header: 'Trạng thái',
            width: '140px',
            render: (program) => (
              <span className={`status-badge ${program.isActive ? 'status-confirmed' : 'status-cancelled'}`}>
                {program.isActive ? 'Đang hoạt động' : 'Tạm ngừng'}
              </span>
            ),
          },
          {
            key: 'actions',
            header: 'Thao tác',
            align: 'right',
            width: '260px',
            render: (program) => (
              <div className="v2-inline-actions" style={{ justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="v2-btn v2-btn-secondary v2-btn-sm"
                  disabled={actionId !== ''}
                  onClick={() => {
                    setSelectedProgram(program)
                    beginEditing(program)
                  }}
                >
                  Sửa chương trình
                </button>
                <button
                  type="button"
                  className={`v2-btn v2-btn-sm ${program.isActive ? 'v2-btn-ghost' : 'v2-btn-secondary'}`}
                  disabled={actionId !== ''}
                  onClick={() => void handleActiveChange(program)}
                >
                  {actionId === program.id
                    ? 'Đang cập nhật…'
                    : program.isActive
                      ? 'Tạm ngừng chương trình'
                      : 'Mở lại chương trình'}
                </button>
              </div>
            ),
          },
        ]
        return (
          <CompactDataTable
            columns={columns}
            rows={pagedPrograms}
            rowKey={(program) => program.id}
            rowClassName="enrollment-item"
            onRowClick={(program) => {
              setSelectedProgram(program)
              beginEditing(program)
            }}
            isLoading={isLoading}
            emptyTitle="Chưa có chương trình đào tạo phù hợp"
            emptyDescription="Tạo chương trình mới phía trên hoặc đổi từ khóa tìm kiếm."
            ariaLabel="Danh sách chương trình đào tạo"
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredPrograms.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(1)
            }}
          />
        )
      })()}

      <Drawer
        open={Boolean(selectedProgram)}
        title={selectedProgram?.name ?? ''}
        subtitle={selectedProgram ? `${selectedProgram.code} · ${selectedProgram._count.courses} khóa học` : undefined}
        onClose={() => {
          setSelectedProgram(null)
          cancelEditing()
        }}
      >
        {selectedProgram && editingId === selectedProgram.id && editForm && (
          <form
            className="v2-modal-form"
            aria-label={`Chỉnh sửa chương trình ${selectedProgram.code}`}
            onSubmit={async (event) => {
              await handleUpdate(event, selectedProgram.id)
              setSelectedProgram(null)
            }}
          >
            {(() => {
              const visual = getCourseVisual(selectedProgram)
              return (
                <figure className="v2-drawer-cover">
                  <img
                    src={visual.src}
                    alt={visual.alt}
                    width={visual.width}
                    height={visual.height}
                    loading="lazy"
                    decoding="async"
                  />
                  <figcaption>Ảnh minh họa chương trình đào tạo</figcaption>
                </figure>
              )
            })()}
            <div className="v2-filter-field">
              <label htmlFor={`program-edit-code-${selectedProgram.id}`}>Mã chương trình</label>
              <input id={`program-edit-code-${selectedProgram.id}`} value={editForm.code} onChange={(event) => updateEditField('code', event.target.value)} maxLength={30} required />
            </div>
            <div className="v2-filter-field">
              <label htmlFor={`program-edit-name-${selectedProgram.id}`}>Tên chương trình</label>
              <input id={`program-edit-name-${selectedProgram.id}`} value={editForm.name} onChange={(event) => updateEditField('name', event.target.value)} maxLength={150} required />
            </div>
            <div className="v2-filter-field">
              <label htmlFor={`program-edit-description-${selectedProgram.id}`}>Mô tả</label>
              <input id={`program-edit-description-${selectedProgram.id}`} value={editForm.description} onChange={(event) => updateEditField('description', event.target.value)} maxLength={1000} />
            </div>
            <div className="v2-form-actions">
              <button className="v2-btn v2-btn-secondary" type="button" onClick={() => { setSelectedProgram(null); cancelEditing() }} disabled={actionId !== ''}>
                Đóng
              </button>
              <button className="v2-btn v2-btn-primary" type="submit" disabled={actionId !== ''}>
                {actionId === selectedProgram.id ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        )}
      </Drawer>
    </section>
  )
}
