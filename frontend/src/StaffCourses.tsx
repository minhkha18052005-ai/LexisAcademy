import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { LEXIS_CENTER_CONFIG } from './centerConfig'
import { getCourseVisual } from './components/ui/courseVisuals'
import { EmptyState } from './components/ui/EmptyState'
import {
  createCourse,
  getCourses,
  setCourseActive,
  updateCourse,
  type Course,
  type CreateCourseInput,
} from './courses'
import { getPrograms, type TrainingProgram } from './programs'

type CourseEditValues = Omit<CreateCourseInput, 'tuitionFee' | 'durationWeeks' | 'description'> & {
  description: string
  tuitionFee: string
  durationWeeks: string
}

function formatAmount(value: string | number) {
  const amount = Number(value)
  return Number.isFinite(amount)
    ? `${new Intl.NumberFormat('vi-VN').format(amount)} ₫`
    : `${value} ₫`
}

export default function StaffCourses({
  accessToken,
  onCoursesChanged,
}: {
  accessToken: string
  onCoursesChanged: () => void
}) {
  const [courses, setCourses] = useState<Course[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [actionId, setActionId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [level, setLevel] = useState('')
  const [tuitionFee, setTuitionFee] = useState('')
  const [durationWeeks, setDurationWeeks] = useState('12')
  const [programs, setPrograms] = useState<TrainingProgram[]>([])
  const [isLoadingPrograms, setIsLoadingPrograms] = useState(true)
  const [programError, setProgramError] = useState('')
  const [programId, setProgramId] = useState('')
  const [selectedProgramFilter, setSelectedProgramFilter] = useState('ALL')
  const [editingCourseId, setEditingCourseId] = useState('')
  const [editValues, setEditValues] = useState<CourseEditValues | null>(null)

  const filteredCourses = useMemo(
    () =>
      selectedProgramFilter === 'ALL'
        ? courses
        : courses.filter((course) => (course.programId ?? '') === selectedProgramFilter),
    [courses, selectedProgramFilter],
  )

  function adjustFee(current: string, delta: number, setter: (next: string) => void) {
    const base = Number(current) || 0
    setter(String(Math.max(0, base + delta)))
  }

  useEffect(() => {
    let isActive = true

    getCourses(accessToken)
      .then((result) => {
        if (isActive) setCourses(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải danh sách khóa học',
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

  useEffect(() => {
    let isActive = true
    getPrograms(accessToken)
      .then((result) => { if (isActive) setPrograms(result) })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setProgramError(caughtError instanceof Error ? caughtError.message : 'Không thể tải chương trình đào tạo')
        }
      })
      .finally(() => { if (isActive) setIsLoadingPrograms(false) })
    return () => { isActive = false }
  }, [accessToken])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      const created = await createCourse(accessToken, {
        code,
        name,
        description: description.trim() || undefined,
        level,
        programId,
        tuitionFee: Number(tuitionFee),
        durationWeeks: Number(durationWeeks),
      })
      setCourses((current) => [created, ...current])
      setCode('')
      setName('')
      setDescription('')
      setLevel('')
      setTuitionFee('')
      setDurationWeeks('12')
      setProgramId('')
      setNotice(`Đã tạo khóa học ${created.code}. Bạn có thể chọn khóa học này khi tạo lớp.`)
      onCoursesChanged()
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể tạo khóa học',
      )
    } finally {
      setIsSaving(false)
    }
  }

  async function handleActiveChange(course: Course, isActive: boolean) {
    setActionId(course.id)
    setError('')
    setNotice('')
    try {
      await setCourseActive(accessToken, course.id, isActive)
      setCourses((current) =>
        current.map((item) =>
          item.id === course.id ? { ...item, isActive } : item,
        ),
      )
      setNotice(`Đã ${isActive ? 'mở lại' : 'tạm ngừng'} khóa học ${course.code}.`)
      onCoursesChanged()
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể cập nhật khóa học',
      )
    } finally {
      setActionId('')
    }
  }

  function beginEditing(course: Course) {
    setEditingCourseId(course.id)
    setEditValues({
      code: course.code,
      name: course.name,
      level: course.level,
      programId: course.programId ?? '',
      description: course.description ?? '',
      tuitionFee: course.tuitionFee,
      durationWeeks: String(course.durationWeeks),
    })
    setError('')
    setNotice('')
  }

  function cancelEditing() {
    setEditingCourseId('')
    setEditValues(null)
    setError('')
  }

  function updateEditField(field: keyof CourseEditValues, value: string) {
    setEditValues((current) => current ? { ...current, [field]: value } : current)
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>, courseId: string) {
    event.preventDefault()
    if (!editValues) return

    setActionId(courseId)
    setError('')
    setNotice('')
    try {
      const updated = await updateCourse(accessToken, courseId, {
        code: editValues.code,
        name: editValues.name,
        level: editValues.level,
        programId: editValues.programId || null,
        description: editValues.description.trim(),
        tuitionFee: Number(editValues.tuitionFee),
        durationWeeks: Number(editValues.durationWeeks),
      })
      setCourses((current) => current.map((course) =>
        course.id === updated.id ? updated : course,
      ))
      setEditingCourseId('')
      setEditValues(null)
      setNotice(`Đã cập nhật khóa học ${updated.code}.`)
      onCoursesChanged()
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể cập nhật khóa học',
      )
    } finally {
      setActionId('')
    }
  }

  return (
    <section className="enrollments-panel" aria-labelledby="staff-courses-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">CHƯƠNG TRÌNH ĐÀO TẠO</p>
          <h2 id="staff-courses-title">Khóa học</h2>
        </div>
        <span className="enrollment-count">{courses.length}</span>
      </div>

      <form className="class-form" onSubmit={handleCreate}>
        <h3>Tạo khóa học mới</h3>
        <div className="class-form-grid">
          <div>
            <label htmlFor="course-code">Mã khóa học</label>
            <input id="course-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={30} required />
          </div>
          <div>
            <label htmlFor="course-name">Tên khóa học</label>
            <input id="course-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={150} required />
          </div>
          <div>
            <label htmlFor="course-level">Trình độ</label>
            <input id="course-level" value={level} onChange={(event) => setLevel(event.target.value)} maxLength={50} placeholder="Ví dụ: Beginner, A1" required />
          </div>
          <div>
            <label htmlFor="course-program">Chương trình đào tạo</label>
            <select id="course-program" value={programId} onChange={(event) => setProgramId(event.target.value)} required>
              <option value="">Chọn chương trình</option>
              {programs.filter((program) => program.isActive).map((program) => (
                <option value={program.id} key={program.id}>{program.code} · {program.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="course-fee">Học phí (VND · bước {formatAmount(LEXIS_CENTER_CONFIG.tuitionStepVnd)})</label>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                className="v2-btn v2-btn-secondary"
                type="button"
                aria-label="Giảm 50.000 đồng"
                onClick={() => adjustFee(tuitionFee, -LEXIS_CENTER_CONFIG.tuitionStepVnd, setTuitionFee)}
              >
                -50k
              </button>
              <input
                id="course-fee"
                type="number"
                min="0"
                step={LEXIS_CENTER_CONFIG.tuitionStepVnd}
                value={tuitionFee}
                onChange={(event) => setTuitionFee(event.target.value)}
                placeholder="3500000"
                required
              />
              <button
                className="v2-btn v2-btn-secondary"
                type="button"
                aria-label="Tăng 50.000 đồng"
                onClick={() => adjustFee(tuitionFee, LEXIS_CENTER_CONFIG.tuitionStepVnd, setTuitionFee)}
              >
                +50k
              </button>
            </div>
            {tuitionFee !== '' && Number.isFinite(Number(tuitionFee)) && (
              <small style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
                Hiển thị: {formatAmount(tuitionFee)}
              </small>
            )}
          </div>
          <div>
            <label htmlFor="course-duration">Thời lượng (tuần)</label>
            <input id="course-duration" type="number" min="1" step="1" value={durationWeeks} onChange={(event) => setDurationWeeks(event.target.value)} required />
          </div>
          <div>
            <label htmlFor="course-description">Mô tả (không bắt buộc)</label>
            <input id="course-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} />
          </div>
        </div>
        {programError && <p className="enrollments-error" role="alert">{programError}</p>}
        {!isLoadingPrograms && !programError && programs.every((program) => !program.isActive) && (
          <p className="enrollments-message">Hãy tạo hoặc mở một chương trình trước khi thêm khóa học.</p>
        )}
        <div className="v2-form-actions">
          <button className="v2-btn v2-btn-primary" type="submit" disabled={isSaving || isLoadingPrograms || !programs.some((program) => program.isActive)}>
            {isSaving ? 'Đang tạo khóa học…' : 'Tạo khóa học'}
          </button>
        </div>
      </form>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      <div className="v2-subtabs v2-subtabs-scroll" role="tablist" aria-label="Lọc khóa học theo chương trình">
        <button
          type="button"
          role="tab"
          aria-selected={selectedProgramFilter === 'ALL'}
          className={`v2-subtab${selectedProgramFilter === 'ALL' ? ' is-active' : ''}`}
          onClick={() => setSelectedProgramFilter('ALL')}
        >
          Tất cả chương trình <span className="v2-subtab-count">{courses.length}</span>
        </button>
        {programs.map((program) => {
          const count = courses.filter((c) => c.programId === program.id).length
          return (
            <button
              key={program.id}
              type="button"
              role="tab"
              aria-selected={selectedProgramFilter === program.id}
              className={`v2-subtab${selectedProgramFilter === program.id ? ' is-active' : ''}`}
              onClick={() => setSelectedProgramFilter(program.id)}
            >
              {program.name} <span className="v2-subtab-count">{count}</span>
            </button>
          )
        })}
      </div>

      <h3 className="class-list-title">Danh sách khóa học ({filteredCourses.length})</h3>
      {isLoading ? (
        <p className="enrollments-message">Đang tải khóa học…</p>
      ) : filteredCourses.length === 0 ? (
        <EmptyState kind="classes" title="Chưa có khóa học nào trong nhóm này." compact />
      ) : (
        <ul className="enrollment-list">
          {filteredCourses.map((course) => {
            const visual = getCourseVisual(course)
            return (
            <li className="enrollment-item" key={course.id}>
              <div className="enrollment-item-heading">
                <div className="v2-course-list-lead">
                  <img
                    src={visual.src}
                    alt={visual.alt}
                    width={72}
                    height={45}
                    loading="lazy"
                    decoding="async"
                    className="v2-course-list-thumb"
                  />
                  <div>
                    <p className="enrollment-course-code">{course.code} · {course.level}</p>
                    <h3>{course.name}</h3>
                  </div>
                </div>
                <span className={`status-badge ${course.isActive ? 'status-confirmed' : 'status-cancelled'}`}>
                  {course.isActive ? 'Đang hoạt động' : 'Tạm ngừng'}
                </span>
              </div>
              {course.description && <p className="enrollment-class">{course.description}</p>}
              <p className="enrollment-class">
                Chương trình: {programs.find((program) => program.id === course.programId)?.name ?? 'Chưa phân chương trình'}
              </p>
              <p className="enrollment-dates">
                Học phí: {formatAmount(course.tuitionFee)} · {course.durationWeeks} tuần
              </p>
              {editingCourseId === course.id && editValues ? (
                <form
                  className="class-form course-edit-form"
                  aria-label={`Chỉnh sửa khóa học ${course.code}`}
                  onSubmit={(event) => void handleUpdate(event, course.id)}
                >
                  <h4>Chỉnh sửa thông tin khóa học</h4>
                  <div className="class-form-grid">
                    <div>
                      <label htmlFor={`course-edit-code-${course.id}`}>Mã khóa học</label>
                      <input
                        id={`course-edit-code-${course.id}`}
                        value={editValues.code}
                        onChange={(event) => updateEditField('code', event.target.value)}
                        maxLength={30}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`course-edit-name-${course.id}`}>Tên khóa học</label>
                      <input
                        id={`course-edit-name-${course.id}`}
                        value={editValues.name}
                        onChange={(event) => updateEditField('name', event.target.value)}
                        maxLength={150}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`course-edit-level-${course.id}`}>Trình độ</label>
                      <input
                        id={`course-edit-level-${course.id}`}
                        value={editValues.level}
                        onChange={(event) => updateEditField('level', event.target.value)}
                        maxLength={50}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`course-edit-program-${course.id}`}>Chương trình đào tạo</label>
                      <select
                        id={`course-edit-program-${course.id}`}
                        value={editValues.programId ?? ''}
                        onChange={(event) => updateEditField('programId', event.target.value)}
                      >
                        <option value="">Chưa phân chương trình</option>
                        {programs.map((program) => (
                          <option value={program.id} key={program.id}>
                            {program.code} · {program.name}{program.isActive ? '' : ' (Tạm ngừng)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`course-edit-fee-${course.id}`}>Học phí (VND · bước 50.000 ₫)</label>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <button
                          className="v2-btn v2-btn-secondary"
                          type="button"
                          onClick={() => adjustFee(editValues.tuitionFee, -LEXIS_CENTER_CONFIG.tuitionStepVnd, (v) => updateEditField('tuitionFee', v))}
                        >
                          -50k
                        </button>
                        <input
                          id={`course-edit-fee-${course.id}`}
                          type="number"
                          min="0"
                          step={LEXIS_CENTER_CONFIG.tuitionStepVnd}
                          value={editValues.tuitionFee}
                          onChange={(event) => updateEditField('tuitionFee', event.target.value)}
                          required
                        />
                        <button
                          className="v2-btn v2-btn-secondary"
                          type="button"
                          onClick={() => adjustFee(editValues.tuitionFee, LEXIS_CENTER_CONFIG.tuitionStepVnd, (v) => updateEditField('tuitionFee', v))}
                        >
                          +50k
                        </button>
                      </div>
                      <small style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
                        {formatAmount(editValues.tuitionFee)}
                      </small>
                    </div>
                    <div>
                      <label htmlFor={`course-edit-duration-${course.id}`}>Thời lượng (tuần)</label>
                      <input
                        id={`course-edit-duration-${course.id}`}
                        type="number"
                        min="1"
                        step="1"
                        value={editValues.durationWeeks}
                        onChange={(event) => updateEditField('durationWeeks', event.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`course-edit-description-${course.id}`}>Mô tả</label>
                      <input
                        id={`course-edit-description-${course.id}`}
                        value={editValues.description ?? ''}
                        onChange={(event) => updateEditField('description', event.target.value)}
                        maxLength={1000}
                      />
                    </div>
                  </div>
                  <div className="course-edit-actions">
                    <button className="primary-button" type="submit" disabled={actionId !== ''}>
                      {actionId === course.id ? 'Đang lưu…' : 'Lưu thay đổi'}
                    </button>
                    <button className="text-button" type="button" onClick={cancelEditing} disabled={actionId !== ''}>
                      Hủy
                    </button>
                  </div>
                </form>
              ) : null}
              <div className="v2-inline-actions">
                {editingCourseId !== course.id && (
                  <button
                    className="course-toggle v2-btn v2-btn-secondary v2-btn-sm"
                    type="button"
                    disabled={actionId !== '' || editingCourseId !== ''}
                    onClick={() => beginEditing(course)}
                  >
                    Sửa thông tin khóa học
                  </button>
                )}
                <button
                  className={course.isActive ? 'v2-btn v2-btn-destructive v2-btn-sm' : 'v2-btn v2-btn-secondary v2-btn-sm'}
                  type="button"
                  disabled={actionId !== '' || editingCourseId !== ''}
                  onClick={() => void handleActiveChange(course, !course.isActive)}
                >
                  {actionId === course.id
                    ? 'Đang cập nhật…'
                    : course.isActive
                      ? 'Tạm ngừng khóa học'
                      : 'Mở lại khóa học'}
                </button>
              </div>
            </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
