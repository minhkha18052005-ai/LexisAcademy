import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CapacityBar } from './components/ui/Charts'
import { TableSkeleton } from './components/ui/DataTable'
import { effectiveClassCapacity, LEXIS_CENTER_CONFIG } from './centerConfig'
import { PlusIcon, TrashIcon } from './components/ui/Icons'
import {
  getActiveTeachers,
  createTrainingClass,
  getCourseOptions,
  getManagedTrainingClassPage,
  getManagedRooms,
  updateTrainingClass,
  updateTrainingClassStatus,
  formatClassSchedule,
  type CourseOption,
  type ManagedTrainingClass,
  type TeacherOption,
  type RoomOption,
} from './trainingClasses'

const statusLabels: Record<ManagedTrainingClass['status'], string> = {
  PLANNED: 'Đã lên kế hoạch',
  OPEN: 'Đang mở ghi danh',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

type ScheduleDraft = {
  weekday: string
  startTime: string
  endTime: string
  roomName: string
  roomId: string
}

function scheduleDraftFor(trainingClass: ManagedTrainingClass): ScheduleDraft {
  return {
    weekday: trainingClass.weekday?.toString() ?? '',
    startTime: trainingClass.startTime ?? '',
    endTime: trainingClass.endTime ?? '',
    roomName: trainingClass.roomName ?? '',
    roomId: trainingClass.roomId ?? '',
  }
}

export default function StaffTrainingClasses({
  accessToken,
  refreshKey,
}: {
  accessToken: string
  refreshKey: number
}) {
  const [classes, setClasses] = useState<ManagedTrainingClass[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [teachers, setTeachers] = useState<TeacherOption[]>([])
  const [rooms, setRooms] = useState<RoomOption[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [actionId, setActionId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [courseId, setCourseId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [capacity, setCapacity] = useState('20')
  const [teacherId, setTeacherId] = useState('')
  const [weekday, setWeekday] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [extraWeeklySlots, setExtraWeeklySlots] = useState<Array<{ weekday: string; startTime: string; endTime: string }>>([])
  const [roomId, setRoomId] = useState('')
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, ScheduleDraft>>({})
  const [classSearchInput, setClassSearchInput] = useState('')
  const [classSearch, setClassSearch] = useState('')
  const [classStatus, setClassStatus] = useState<'ALL' | ManagedTrainingClass['status']>('ALL')
  const [classStartFrom, setClassStartFrom] = useState('')
  const [classStartTo, setClassStartTo] = useState('')
  const [classSortBy, setClassSortBy] = useState<'startDate' | 'code' | 'name' | 'status'>('startDate')
  const [classSortOrder, setClassSortOrder] = useState<'asc' | 'desc'>('asc')
  const [classPage, setClassPage] = useState(1)
  const [classPageSize, setClassPageSize] = useState(10)
  const [classTotal, setClassTotal] = useState(0)
  const [classTotalPages, setClassTotalPages] = useState(0)
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('ALL')

  const courseGroups = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>()
    for (const cls of classes) {
      const existing = map.get(cls.course.id)
      if (existing) {
        existing.count += 1
      } else {
        map.set(cls.course.id, { code: cls.course.code, name: cls.course.name, count: 1 })
      }
    }
    return Array.from(map.entries()).map(([id, info]) => ({ id, ...info }))
  }, [classes])

  const visibleClasses = useMemo(
    () => selectedCourseFilter === 'ALL'
      ? classes
      : classes.filter((cls) => cls.course.id === selectedCourseFilter),
    [classes, selectedCourseFilter],
  )

  const fetchData = useCallback(() =>
    Promise.all([
      getManagedTrainingClassPage(accessToken, {
        q: classSearch || undefined,
        status: classStatus === 'ALL' ? undefined : classStatus,
        startFrom: classStartFrom || undefined,
        startTo: classStartTo || undefined,
        sortBy: classSortBy,
        sortOrder: classSortOrder,
        page: classPage,
        pageSize: classPageSize,
      }),
      getCourseOptions(accessToken),
      getActiveTeachers(accessToken),
      getManagedRooms(accessToken),
    ]), [accessToken, classPage, classPageSize, classSearch, classSortBy, classSortOrder, classStartFrom, classStartTo, classStatus])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const normalized = classSearchInput.trim()
      if (normalized !== classSearch) {
        setClassSearch(normalized)
        setClassPage(1)
      }
    }, 250)
    return () => window.clearTimeout(timer)
  }, [classSearchInput, classSearch])

  useEffect(() => {
    let isActive = true

    fetchData()
      .then(([classResult, activeCourses, activeTeachers, allRooms]) => {
        if (!isActive) return
        setClasses(classResult.items)
        setClassTotal(classResult.total)
        setClassPage(classResult.page)
        setClassTotalPages(classResult.totalPages)
        setScheduleDrafts(Object.fromEntries(
          classResult.items.map((trainingClass) => [trainingClass.id, scheduleDraftFor(trainingClass)]),
        ))
        setCourses(activeCourses)
        setTeachers(activeTeachers)
        setRooms(allRooms.filter((room) => room.isActive))
        setCourseId((current) => current || activeCourses[0]?.id || '')
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải dữ liệu quản lý lớp',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [fetchData, refreshKey])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const requestedCap = Number(capacity)
    if (!Number.isInteger(requestedCap) || requestedCap < 1 || requestedCap > LEXIS_CENTER_CONFIG.maxClassCapacity) {
      setError(`Sĩ số tối đa của lớp phải từ 1 đến ${LEXIS_CENTER_CONFIG.maxClassCapacity} học viên.`)
      return
    }
    const validExtraSlots = extraWeeklySlots
      .filter((slot) => slot.weekday && slot.startTime && slot.endTime)
      .map((slot) => ({
        weekday: Number(slot.weekday),
        startTime: slot.startTime,
        endTime: slot.endTime,
      }))
    const combinedSlots = weekday
      ? [{ weekday: Number(weekday), startTime, endTime }, ...validExtraSlots]
      : validExtraSlots

    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      const created = await createTrainingClass(accessToken, {
        code,
        name,
        courseId,
        startDate,
        endDate,
        capacity: requestedCap,
        teacherId: teacherId || null,
        ...(weekday && {
          weekday: Number(weekday),
          startTime,
          endTime,
          roomId,
        }),
        ...(combinedSlots.length > 1 && {
          weeklySlots: combinedSlots,
          roomId,
        }),
      })
      setClassPage(1)
      const matchesCurrentFilters =
        (classStatus === 'ALL' || created.status === classStatus) &&
        (!classSearch || [created.code, created.name, created.course.code, created.course.name, created.teacher?.fullName ?? '']
          .some((value) => value.toLocaleLowerCase('vi').includes(classSearch.toLocaleLowerCase('vi')))) &&
        (!classStartFrom || created.startDate.slice(0, 10) >= classStartFrom) &&
        (!classStartTo || created.startDate.slice(0, 10) <= classStartTo)
      if (matchesCurrentFilters) {
        setClasses((current) => [...current, created].slice(0, classPageSize))
        setScheduleDrafts((current) => ({ ...current, [created.id]: scheduleDraftFor(created) }))
        setClassTotal((current) => current + 1)
      }
      setCode('')
      setName('')
      setStartDate('')
      setEndDate('')
      setCapacity('20')
      setTeacherId('')
      setWeekday('')
      setStartTime('')
      setEndTime('')
      setExtraWeeklySlots([])
      setRoomId('')
      setNotice('Đã tạo lớp. Hãy chuyển trạng thái sang “Đang mở ghi danh” để học viên thấy lớp.')
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error ? caughtError.message : 'Không thể tạo lớp học',
      )
    } finally {
      setIsSaving(false)
    }
  }

  async function handleTeacherChange(
    trainingClass: ManagedTrainingClass,
    nextTeacherId: string,
  ) {
    setActionId(trainingClass.id)
    setError('')
    setNotice('')
    try {
      const updated = await updateTrainingClass(accessToken, trainingClass.id, {
        teacherId: nextTeacherId || null,
      })
      setClasses((current) => current.map((item) =>
        item.id === trainingClass.id ? updated : item,
      ))
      setNotice(updated.teacher
        ? `Đã phân công ${updated.teacher.fullName} phụ trách lớp ${trainingClass.code}.`
        : `Đã bỏ phân công giáo viên của lớp ${trainingClass.code}.`)
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể phân công giáo viên',
      )
    } finally {
      setActionId('')
    }
  }

  function updateScheduleDraft(
    trainingClass: ManagedTrainingClass,
    field: keyof ScheduleDraft,
    value: string,
  ) {
    setScheduleDrafts((current) => ({
      ...current,
      [trainingClass.id]: {
        ...(current[trainingClass.id] ?? scheduleDraftFor(trainingClass)),
        [field]: value,
      },
    }))
  }

  async function handleScheduleSave(trainingClass: ManagedTrainingClass) {
    const draft = scheduleDrafts[trainingClass.id] ?? scheduleDraftFor(trainingClass)
    const hasAnyScheduleValue = Boolean(
      draft.weekday || draft.startTime || draft.endTime || draft.roomId || draft.roomName.trim(),
    )

    if (hasAnyScheduleValue && (!draft.weekday || !draft.startTime || !draft.endTime || !draft.roomId)) {
      setError('Để đặt lịch, hãy điền đủ thứ, giờ bắt đầu, giờ kết thúc và phòng học.')
      setNotice('')
      return
    }

    setActionId(trainingClass.id)
    setError('')
    setNotice('')
    try {
      const updated = await updateTrainingClass(accessToken, trainingClass.id, hasAnyScheduleValue
        ? {
            weekday: Number(draft.weekday),
            startTime: draft.startTime,
            endTime: draft.endTime,
            roomId: draft.roomId,
          }
        : { weekday: null, startTime: null, endTime: null, roomName: null, roomId: null })
      setClasses((current) => current.map((item) => item.id === updated.id ? updated : item))
      setScheduleDrafts((current) => ({ ...current, [updated.id]: scheduleDraftFor(updated) }))
      setNotice(hasAnyScheduleValue
        ? `Đã lưu lịch học cho lớp ${trainingClass.code}.`
        : `Đã xóa lịch học của lớp ${trainingClass.code}.`)
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error ? caughtError.message : 'Không thể lưu lịch học',
      )
    } finally {
      setActionId('')
    }
  }

  async function handleStatusChange(
    trainingClass: ManagedTrainingClass,
    status: ManagedTrainingClass['status'],
  ) {
    setActionId(trainingClass.id)
    setError('')
    setNotice('')
    try {
      const updated = await updateTrainingClassStatus(accessToken, trainingClass.id, status)
      setClasses((current) =>
        current.map((item) =>
          item.id === trainingClass.id ? updated : item,
        ),
      )
      setNotice(`Đã cập nhật trạng thái lớp ${trainingClass.code}.`)
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể cập nhật trạng thái lớp',
      )
    } finally {
      setActionId('')
    }
  }

  return (
    <section className="enrollments-panel staff-classes" aria-labelledby="staff-classes-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">QUẢN LÝ ĐÀO TẠO</p>
          <h2 id="staff-classes-title">Lớp học</h2>
        </div>
        <span className="enrollment-count">{classTotal}</span>
      </div>

      <form className="class-form" onSubmit={handleCreate}>
        <h3>Tạo lớp mới</h3>
        {courses.length === 0 ? (
          <p className="enrollments-message">
            Chưa có khóa học đang hoạt động để tạo lớp.
          </p>
        ) : (
          <>
            {teachers.length === 0 && (
              <p className="enrollments-message">
                Chưa có tài khoản giáo viên đang hoạt động để phân công.
              </p>
            )}
            {rooms.length === 0 && (
              <p className="enrollments-message">
                Chưa có phòng đang hoạt động. Hãy tạo phòng ở chức năng “Phòng học” trước khi xếp lịch.
              </p>
            )}

            <div className="class-form-grid">
              <div>
                <label htmlFor="class-course">Khóa học</label>
                <select
                  id="class-course"
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                  required
                >
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.code} · {course.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="class-teacher">Giáo viên phụ trách (không bắt buộc)</label>
                <select
                  id="class-teacher"
                  value={teacherId}
                  onChange={(event) => setTeacherId(event.target.value)}
                >
                  <option value="">Chưa phân công</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.fullName} · {teacher.email}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="class-code">Mã lớp</label>
                <input id="class-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={30} required />
              </div>
              <div>
                <label htmlFor="class-name">Tên lớp</label>
                <input id="class-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={150} required />
              </div>
              <div>
                <label htmlFor="class-start">Ngày bắt đầu</label>
                <input id="class-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
              </div>
              <div>
                <label htmlFor="class-end">Ngày kết thúc</label>
                <input id="class-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} required />
              </div>
              <div>
                <label htmlFor="class-capacity">Sĩ số tối đa (tối đa {LEXIS_CENTER_CONFIG.maxClassCapacity} HV)</label>
                <input
                  id="class-capacity"
                  type="number"
                  min="1"
                  max={LEXIS_CENTER_CONFIG.maxClassCapacity}
                  value={capacity}
                  onChange={(event) => setCapacity(event.target.value)}
                  required
                />
                {roomId && (() => {
                  const selectedRoom = rooms.find((r) => r.id === roomId)
                  if (!selectedRoom) return null
                  const eff = effectiveClassCapacity(Number(capacity) || 20, selectedRoom.capacity)
                  return (
                    <small style={{ color: 'var(--text-muted)' }}>
                      Giới hạn thực tế: {eff} HV (min trung tâm {LEXIS_CENTER_CONFIG.maxClassCapacity}, phòng {selectedRoom.capacity})
                    </small>
                  )
                })()}
              </div>
              <div>
                <label htmlFor="class-weekday">Lịch học hằng tuần (không bắt buộc)</label>
                <select id="class-weekday" value={weekday} onChange={(event) => setWeekday(event.target.value)}>
                  <option value="">Chưa thiết lập lịch</option>
                  <option value="1">Thứ Hai</option>
                  <option value="2">Thứ Ba</option>
                  <option value="3">Thứ Tư</option>
                  <option value="4">Thứ Năm</option>
                  <option value="5">Thứ Sáu</option>
                  <option value="6">Thứ Bảy</option>
                  <option value="7">Chủ nhật</option>
                </select>
              </div>
              <div>
                <label htmlFor="class-start-time">Giờ bắt đầu</label>
                <input id="class-start-time" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} required={weekday !== ''} />
              </div>
              <div>
                <label htmlFor="class-end-time">Giờ kết thúc</label>
                <input id="class-end-time" type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} required={weekday !== ''} />
              </div>
              <div>
                <label htmlFor="class-room">Phòng học</label>
                <select id="class-room" value={roomId} onChange={(event) => setRoomId(event.target.value)} required={weekday !== ''} disabled={rooms.length === 0}>
                  <option value="">Chọn phòng học</option>
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.code} · {room.name} · tối đa {room.capacity} học viên
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {weekday && (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: extraWeeklySlots.length > 0 ? 10 : 0 }}>
                  <strong style={{ fontSize: 13 }}>Buổi học bổ sung trong tuần ({extraWeeklySlots.length})</strong>
                  <button
                    className="v2-btn v2-btn-secondary"
                    type="button"
                    onClick={() =>
                      setExtraWeeklySlots((prev) => [
                        ...prev,
                        { weekday: '3', startTime: startTime || '18:00', endTime: endTime || '19:30' },
                      ])
                    }
                  >
                    <PlusIcon />
                    <span>Thêm buổi trong tuần</span>
                  </button>
                </div>
                {extraWeeklySlots.map((slot, index) => (
                  <div key={index} style={{ display: 'grid', gridTemplateColumns: 'minmax(130px,1fr) minmax(110px,1fr) minmax(110px,1fr) auto', gap: 8, marginTop: 8, alignItems: 'end' }}>
                    <select
                      aria-label={`Thứ buổi bổ sung ${index + 1}`}
                      value={slot.weekday}
                      onChange={(event) =>
                        setExtraWeeklySlots((prev) =>
                          prev.map((item, idx) => (idx === index ? { ...item, weekday: event.target.value } : item)),
                        )
                      }
                    >
                      <option value="1">Thứ Hai</option>
                      <option value="2">Thứ Ba</option>
                      <option value="3">Thứ Tư</option>
                      <option value="4">Thứ Năm</option>
                      <option value="5">Thứ Sáu</option>
                      <option value="6">Thứ Bảy</option>
                      <option value="7">Chủ nhật</option>
                    </select>
                    <input
                      aria-label={`Giờ bắt đầu buổi bổ sung ${index + 1}`}
                      type="time"
                      value={slot.startTime}
                      onChange={(event) =>
                        setExtraWeeklySlots((prev) =>
                          prev.map((item, idx) => (idx === index ? { ...item, startTime: event.target.value } : item)),
                        )
                      }
                    />
                    <input
                      aria-label={`Giờ kết thúc buổi bổ sung ${index + 1}`}
                      type="time"
                      value={slot.endTime}
                      onChange={(event) =>
                        setExtraWeeklySlots((prev) =>
                          prev.map((item, idx) => (idx === index ? { ...item, endTime: event.target.value } : item)),
                        )
                      }
                    />
                    <button
                      className="v2-btn v2-btn-icon v2-btn-destructive"
                      type="button"
                      aria-label={`Xóa buổi bổ sung ${index + 1}`}
                      title="Xóa buổi"
                      onClick={() => setExtraWeeklySlots((prev) => prev.filter((_, idx) => idx !== index))}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="v2-form-actions">
              <button className="v2-btn v2-btn-primary" type="submit" disabled={isSaving || !courseId}>
                {isSaving ? 'Đang tạo lớp…' : 'Tạo lớp'}
              </button>
            </div>
          </>
        )}
      </form>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      <h3 className="class-list-title">Danh sách lớp</h3>
      <div className="managed-class-filters" aria-label="Bộ lọc danh sách lớp">
        <div className="v2-filter-field">
          <label htmlFor="managed-class-search">Tìm lớp</label>
          <input
            id="managed-class-search"
            type="search"
            value={classSearchInput}
            onChange={(event) => setClassSearchInput(event.target.value)}
            placeholder="Mã lớp, khóa học, giáo viên…"
            maxLength={100}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="managed-class-status">Trạng thái</label>
          <select
            id="managed-class-status"
            value={classStatus}
            onChange={(event) => {
              setClassStatus(event.target.value as typeof classStatus)
              setClassPage(1)
            }}
          >
            <option value="ALL">Tất cả trạng thái</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div className="v2-filter-field">
          <label htmlFor="managed-class-start-from">Bắt đầu từ ngày</label>
          <input
            id="managed-class-start-from"
            type="date"
            value={classStartFrom}
            onChange={(event) => {
              setClassStartFrom(event.target.value)
              setClassPage(1)
            }}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="managed-class-start-to">Bắt đầu đến ngày</label>
          <input
            id="managed-class-start-to"
            type="date"
            value={classStartTo}
            onChange={(event) => {
              setClassStartTo(event.target.value)
              setClassPage(1)
            }}
          />
        </div>
        <div className="v2-filter-field">
          <label htmlFor="managed-class-sort">Sắp xếp theo</label>
          <select
            id="managed-class-sort"
            value={classSortBy}
            onChange={(event) => {
              setClassSortBy(event.target.value as typeof classSortBy)
              setClassPage(1)
            }}
          >
            <option value="startDate">Ngày bắt đầu</option>
            <option value="code">Mã lớp</option>
            <option value="name">Tên lớp</option>
            <option value="status">Trạng thái</option>
          </select>
        </div>
        <div className="v2-filter-field">
          <label htmlFor="managed-class-sort-order">Thứ tự</label>
          <select
            id="managed-class-sort-order"
            value={classSortOrder}
            onChange={(event) => {
              setClassSortOrder(event.target.value as typeof classSortOrder)
              setClassPage(1)
            }}
          >
            <option value="asc">Tăng dần</option>
            <option value="desc">Giảm dần</option>
          </select>
        </div>
        <div className="v2-filter-field">
          <label htmlFor="managed-class-page-size">Số dòng</label>
          <select
            id="managed-class-page-size"
            value={classPageSize}
            onChange={(event) => {
              setClassPageSize(Number(event.target.value))
              setClassPage(1)
            }}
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
              setClassSearchInput('')
              setClassSearch('')
              setClassStatus('ALL')
              setClassStartFrom('')
              setClassStartTo('')
              setClassSortBy('startDate')
              setClassSortOrder('asc')
              setClassPageSize(10)
              setClassPage(1)
            }}
          >
            Xóa bộ lọc
          </button>
        </div>
      </div>
      {courseGroups.length > 1 && (
        <div className="v2-subtabs v2-subtabs-scroll" role="tablist" aria-label="Lọc lớp theo khóa học">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCourseFilter === 'ALL'}
            className={`v2-subtab${selectedCourseFilter === 'ALL' ? ' is-active' : ''}`}
            onClick={() => setSelectedCourseFilter('ALL')}
          >
            Tất cả khóa học <span className="v2-subtab-count">{classes.length}</span>
          </button>
          {courseGroups.map((group) => (
            <button
              key={group.id}
              type="button"
              role="tab"
              aria-selected={selectedCourseFilter === group.id}
              className={`v2-subtab${selectedCourseFilter === group.id ? ' is-active' : ''}`}
              onClick={() => setSelectedCourseFilter(group.id)}
            >
              {group.code} <span className="v2-subtab-count">{group.count}</span>
            </button>
          ))}
        </div>
      )}
      <p className="enrollments-message" aria-live="polite">
        {classTotal} lớp · Trang {classPage} / {Math.max(classTotalPages, 1)}
      </p>
      {isLoading ? (
        <TableSkeleton cols={5} rows={5} label="Đang tải danh sách lớp…" />
      ) : visibleClasses.length === 0 ? (
        <p className="enrollments-message">Chưa có lớp học nào.</p>
      ) : (
        <ul className="enrollment-list">
          {visibleClasses.map((trainingClass) => (
            <li className="enrollment-item" key={trainingClass.id}>
              <div className="enrollment-item-heading">
                <div>
                  <p className="enrollment-course-code">
                    {trainingClass.course.code} · {trainingClass.code}
                  </p>
                  <h3>{trainingClass.name}</h3>
                </div>
                <span className="status-badge">{statusLabels[trainingClass.status]}</span>
              </div>
              <p className="enrollment-class">{trainingClass.course.name}</p>
              <p className="enrollment-class">
                Giáo viên: {trainingClass.teacher?.fullName ?? 'Chưa phân công'}
              </p>
              <p className="enrollment-dates">
                {formatDate(trainingClass.startDate)} – {formatDate(trainingClass.endDate)}
                {' · '}Sĩ số tối đa: {trainingClass.capacity}
              </p>
              {typeof trainingClass.availableSeats === 'number' && (
                <div style={{ margin: '6px 0 10px' }}>
                  <CapacityBar
                    label="Tỷ lệ lấp đầy lớp"
                    current={Math.max(0, trainingClass.capacity - trainingClass.availableSeats)}
                    max={effectiveClassCapacity(trainingClass.capacity, trainingClass.room?.capacity ?? null)}
                    unit="HV"
                  />
                </div>
              )}
              {formatClassSchedule(trainingClass) && (
                <p className="enrollment-class">Lịch học: {formatClassSchedule(trainingClass)}</p>
              )}
              <label className="status-select-label" htmlFor={`status-${trainingClass.id}`}>
                Trạng thái lớp
              </label>
              <select
                id={`status-${trainingClass.id}`}
                value={trainingClass.status}
                disabled={actionId !== ''}
                onChange={(event) =>
                  void handleStatusChange(
                    trainingClass,
                    event.target.value as ManagedTrainingClass['status'],
                  )
                }
              >
                {Object.entries(statusLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <label className="status-select-label" htmlFor={`teacher-${trainingClass.id}`}>
                Giáo viên phụ trách
              </label>
              <select
                id={`teacher-${trainingClass.id}`}
                value={trainingClass.teacher?.id ?? ''}
                disabled={actionId !== '' || teachers.length === 0}
                onChange={(event) =>
                  void handleTeacherChange(trainingClass, event.target.value)
                }
              >
                <option value="">Chưa phân công</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.fullName} · {teacher.email}
                  </option>
                ))}
              </select>
              <div className="class-form-grid schedule-editor">
                <div>
                  <label htmlFor={`weekday-${trainingClass.id}`}>Thứ trong tuần</label>
                  <select
                    id={`weekday-${trainingClass.id}`}
                    value={(scheduleDrafts[trainingClass.id] ?? scheduleDraftFor(trainingClass)).weekday}
                    disabled={actionId !== ''}
                    onChange={(event) => updateScheduleDraft(trainingClass, 'weekday', event.target.value)}
                  >
                    <option value="">Chưa thiết lập lịch</option>
                    <option value="1">Thứ Hai</option>
                    <option value="2">Thứ Ba</option>
                    <option value="3">Thứ Tư</option>
                    <option value="4">Thứ Năm</option>
                    <option value="5">Thứ Sáu</option>
                    <option value="6">Thứ Bảy</option>
                    <option value="7">Chủ nhật</option>
                  </select>
                </div>
                <div>
                  <label htmlFor={`start-time-${trainingClass.id}`}>Giờ bắt đầu</label>
                  <input
                    id={`start-time-${trainingClass.id}`}
                    type="time"
                    value={(scheduleDrafts[trainingClass.id] ?? scheduleDraftFor(trainingClass)).startTime}
                    disabled={actionId !== ''}
                    onChange={(event) => updateScheduleDraft(trainingClass, 'startTime', event.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor={`end-time-${trainingClass.id}`}>Giờ kết thúc</label>
                  <input
                    id={`end-time-${trainingClass.id}`}
                    type="time"
                    value={(scheduleDrafts[trainingClass.id] ?? scheduleDraftFor(trainingClass)).endTime}
                    disabled={actionId !== ''}
                    onChange={(event) => updateScheduleDraft(trainingClass, 'endTime', event.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor={`room-${trainingClass.id}`}>Phòng học</label>
                  <select
                    id={`room-${trainingClass.id}`}
                    value={(scheduleDrafts[trainingClass.id] ?? scheduleDraftFor(trainingClass)).roomId}
                    disabled={actionId !== ''}
                    onChange={(event) => updateScheduleDraft(trainingClass, 'roomId', event.target.value)}
                  >
                    <option value="">Chọn phòng học</option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.code} · {room.name} · tối đa {room.capacity} học viên
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={actionId !== ''}
                  onClick={() => void handleScheduleSave(trainingClass)}
                >
                  {actionId === trainingClass.id ? 'Đang lưu…' : 'Lưu lịch học'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!isLoading && classTotalPages > 1 && (
        <nav className="managed-class-pagination" aria-label="Phân trang danh sách lớp">
          <button
            className="secondary-button"
            type="button"
            disabled={classPage <= 1}
            onClick={() => setClassPage((current) => Math.max(1, current - 1))}
          >
            Lớp trước
          </button>
          <span>Trang {classPage} / {classTotalPages}</span>
          <button
            className="secondary-button"
            type="button"
            disabled={classPage >= classTotalPages}
            onClick={() => setClassPage((current) => Math.min(classTotalPages, current + 1))}
          >
            Lớp sau
          </button>
        </nav>
      )}
    </section>
  )
}
