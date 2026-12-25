import { useEffect, useState } from 'react'
import {
  formatClassSchedule,
  getAssignedTeachingClasses,
  type TeachingClass,
} from './trainingClasses'
import TeacherAttendance from './TeacherAttendance'

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export default function TeacherAttendancePage({
  accessToken,
}: {
  accessToken: string
}) {
  const [classes, setClasses] = useState<TeachingClass[]>([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isActive = true

    getAssignedTeachingClasses(accessToken)
      .then((result) => {
        if (isActive) setClasses(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải danh sách lớp được phân công',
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

  const sortedClasses = [...classes].sort(
    (a, b) => (b.enrollments.length - a.enrollments.length) || a.code.localeCompare(b.code),
  )
  const activeClass =
    sortedClasses.find((c) => c.id === selectedClassId) ?? sortedClasses[0] ?? null

  return (
    <section className="enrollments-panel" aria-labelledby="teacher-attendance-page-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">GIẢNG DẠY</p>
          <h2 id="teacher-attendance-page-title">Điểm danh theo lớp</h2>
        </div>
        <span className="enrollment-count">{classes.length} lớp</span>
      </div>

      {!isLoading && sortedClasses.length > 1 && (
        <div className="v2-sub-tabs" style={{ marginBottom: 16 }}>
          {sortedClasses.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`v2-sub-tab${item.id === activeClass?.id ? ' is-active' : ''}`}
              onClick={() => setSelectedClassId(item.id)}
            >
              {item.code} ({item.enrollments.length} HV)
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <p className="enrollments-message">Đang tải các lớp được phân công…</p>
      ) : error ? (
        <p className="enrollments-error" role="alert">{error}</p>
      ) : !activeClass ? (
        <p className="enrollments-message">Chưa có lớp được phân công để điểm danh.</p>
      ) : (
        <article className="att-class-shell" key={activeClass.id}>
          <header className="att-class-header">
            <div>
              <p className="enrollment-course-code">
                {activeClass.course.code} · {activeClass.code}
              </p>
              <h3>{activeClass.name}</h3>
              <p className="att-class-meta">
                {activeClass.course.name} · {formatDate(activeClass.startDate)} – {formatDate(activeClass.endDate)}
                {formatClassSchedule(activeClass) ? ` · ${formatClassSchedule(activeClass)}` : ''}
              </p>
            </div>
            <span className="att-student-pill">{activeClass.enrollments.length} học viên</span>
          </header>

          <TeacherAttendance
            accessToken={accessToken}
            classId={activeClass.id}
            classCode={activeClass.code}
            startDate={activeClass.startDate}
            endDate={activeClass.endDate}
            confirmedStudentCount={activeClass.enrollments.length}
          />
        </article>
      )}
    </section>
  )
}
