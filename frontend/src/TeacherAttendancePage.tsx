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

  return (
    <section className="enrollments-panel" aria-labelledby="teacher-attendance-page-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">GIẢNG DẠY</p>
          <h2 id="teacher-attendance-page-title">Điểm danh theo lớp</h2>
        </div>
        <span className="enrollment-count">{classes.length}</span>
      </div>

      {isLoading ? (
        <p className="enrollments-message">Đang tải các lớp được phân công…</p>
      ) : error ? (
        <p className="enrollments-error" role="alert">{error}</p>
      ) : classes.length === 0 ? (
        <p className="enrollments-message">Chưa có lớp được phân công để điểm danh.</p>
      ) : (
        <ul className="enrollment-list">
          {classes.map((trainingClass) => (
            <li className="enrollment-item" key={trainingClass.id}>
              <div className="enrollment-item-heading">
                <div>
                  <p className="enrollment-course-code">
                    {trainingClass.course.code} · {trainingClass.code}
                  </p>
                  <h3>{trainingClass.name}</h3>
                </div>
                <span className="enrollment-count">
                  {trainingClass.enrollments.length}
                </span>
              </div>
              <p className="enrollment-class">{trainingClass.course.name}</p>
              <p className="enrollment-dates">
                {formatDate(trainingClass.startDate)} – {formatDate(trainingClass.endDate)}
              </p>
              {formatClassSchedule(trainingClass) && (
                <p className="enrollment-class">
                  Lịch học: {formatClassSchedule(trainingClass)}
                </p>
              )}
              <TeacherAttendance
                accessToken={accessToken}
                classId={trainingClass.id}
                classCode={trainingClass.code}
                startDate={trainingClass.startDate}
                endDate={trainingClass.endDate}
                confirmedStudentCount={trainingClass.enrollments.length}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
