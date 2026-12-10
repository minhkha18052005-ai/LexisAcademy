import { useEffect, useMemo, useState } from 'react'
import { getCourseVisual } from './components/ui/courseVisuals'
import { EmptyState } from './components/ui/EmptyState'
import {
  getMyEnrollments,
  type MyEnrollment,
} from './enrollments'
import {
  enrollInTrainingClass,
  filterTrainingClassCatalog,
  formatClassSchedule,
  getOpenTrainingClasses,
  type AvailableTrainingClass,
} from './trainingClasses'

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export default function AvailableClasses({
  accessToken,
  onEnrolled,
}: {
  accessToken: string
  onEnrolled: () => void
}) {
  const [classes, setClasses] = useState<AvailableTrainingClass[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingClassId, setPendingClassId] = useState('')
  const [query, setQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState('ALL')

  const filteredClasses = useMemo(
    () => filterTrainingClassCatalog(classes, { query, level: levelFilter }),
    [classes, query, levelFilter],
  )
  const courseLevels = useMemo(
    () => [...new Set(
      classes
        .map((trainingClass) => trainingClass.course.level)
        .filter((level): level is string => Boolean(level)),
    )].sort((a, b) => a.localeCompare(b, 'vi')),
    [classes],
  )

  useEffect(() => {
    let isActive = true

    Promise.all([
      getOpenTrainingClasses(),
      getMyEnrollments(accessToken),
    ])
      .then(([openClasses, enrollments]: [AvailableTrainingClass[], MyEnrollment[]]) => {
        if (!isActive) return

        const enrolledClassIds = new Set(
          enrollments.map((enrollment) => enrollment.trainingClass.id),
        )

        setClasses(
          openClasses.filter(
            (trainingClass) => !enrolledClassIds.has(trainingClass.id),
          ),
        )
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải danh sách lớp học',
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

  async function handleEnroll(trainingClass: AvailableTrainingClass) {
    setPendingClassId(trainingClass.id)
    setActionError('')
    setNotice('')

    try {
      const status = await enrollInTrainingClass(accessToken, trainingClass.id)
      setClasses((current) =>
        current.filter((item) => item.id !== trainingClass.id),
      )
      setNotice(
        status === 'WAITLISTED'
          ? 'Lớp đã đủ chỗ. Bạn đã được thêm vào danh sách chờ theo thứ tự đăng ký.'
          : 'Đã gửi yêu cầu ghi danh. Trạng thái hiện tại: Chờ xác nhận.',
      )
      onEnrolled()
    } catch (caughtError) {
      setActionError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể ghi danh vào lớp học',
      )
    } finally {
      setPendingClassId('')
    }
  }

  return (
    <section className="available-classes" aria-labelledby="classes-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">KHÓA HỌC</p>
          <h2 id="classes-title">Lớp đang mở</h2>
        </div>
        <span className="enrollment-count">{filteredClasses.length} / {classes.length}</span>
      </div>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {actionError && (
        <p className="enrollments-error" role="alert">{actionError}</p>
      )}

      {isLoading ? (
        <p className="enrollments-message">Đang tải danh sách lớp…</p>
      ) : error ? (
        <p className="enrollments-error" role="alert">{error}</p>
      ) : classes.length === 0 ? (
        <EmptyState
          kind="classes"
          title="Không còn lớp nào đang mở mà bạn chưa ghi danh."
          description="Các lớp mở mới sẽ xuất hiện tại đây ngay khi trung tâm công bố lịch học."
        />
      ) : (
        <>
          <div className="class-form class-catalog-filters" aria-label="Tìm lớp học">
            <div>
              <label htmlFor="class-catalog-query">Tìm khóa học hoặc lớp</label>
              <input
                id="class-catalog-query"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Mã, tên, cấp độ hoặc lịch học"
              />
            </div>
            <div>
              <label htmlFor="class-catalog-level">Cấp độ</label>
              <select
                id="class-catalog-level"
                value={levelFilter}
                onChange={(event) => setLevelFilter(event.target.value)}
              >
                <option value="ALL">Tất cả cấp độ</option>
                {courseLevels.map((level) => (
                  <option key={level} value={level}>{level}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredClasses.length === 0 ? (
            <EmptyState
              kind="search"
              title="Không tìm thấy lớp phù hợp. Hãy thử từ khóa hoặc cấp độ khác."
              compact
            />
          ) : (
        <ul className="enrollment-list v2-course-card-grid">
          {filteredClasses.map((trainingClass) => {
            const visual = getCourseVisual(trainingClass.course)
            return (
            <li className="enrollment-item v2-course-card v2-scroll-reveal" key={trainingClass.id}>
              <div className="v2-course-cover v2-image-mask-reveal">
                <img
                  src={visual.src}
                  alt={visual.alt}
                  width={visual.width}
                  height={visual.height}
                  loading="lazy"
                  decoding="async"
                  className="v2-course-cover-img v2-parallax-media"
                />
                {trainingClass.course.level && (
                  <span className="v2-course-level-pill">{trainingClass.course.level}</span>
                )}
              </div>
              <div className="v2-course-card-body">
              <p className="enrollment-course-code">
                {trainingClass.course.code}
                {trainingClass.course.level && ` · ${trainingClass.course.level}`}
                {` · Lớp ${trainingClass.code}`}
              </p>
              <h3>{trainingClass.course.name}</h3>
              <p className="enrollment-class">{trainingClass.name}</p>
              <p className="enrollment-dates">
                {formatDate(trainingClass.startDate)} –{' '}
                {formatDate(trainingClass.endDate)}
              </p>
              <p className="enrollment-dates">
                Sĩ số tối đa: {trainingClass.capacity}
              </p>
                {trainingClass.availableSeats !== undefined && (
                <p className="enrollment-dates">
                    {trainingClass.availableSeats > 0
                      ? `Còn ${trainingClass.availableSeats} chỗ`
                      : 'Đã đủ chỗ · có thể đăng ký vào danh sách chờ'}
                </p>
              )}
              {formatClassSchedule(trainingClass) && (
                <p className="enrollment-class">Lịch học: {formatClassSchedule(trainingClass)}</p>
              )}
              <button
                className="primary-button enroll-button"
                type="button"
                disabled={pendingClassId !== ''}
                onClick={() => handleEnroll(trainingClass)}
              >
                {pendingClassId === trainingClass.id
                  ? 'Đang ghi danh…'
                  : trainingClass.availableSeats === 0
                    ? 'Đăng ký danh sách chờ'
                    : 'Ghi danh lớp này'}
              </button>
              </div>
            </li>
            )
          })}
        </ul>
          )}
        </>
      )}
    </section>
  )
}
