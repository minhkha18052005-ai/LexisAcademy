import { useEffect, useState } from 'react'
import {
  getAssignedTeachingClasses,
  formatClassSchedule,
  type TeachingClass,
} from './trainingClasses'

const statusLabels: Record<TeachingClass['status'], string> = {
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

export default function TeacherClasses({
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
              : 'Không thể tải các lớp được phân công',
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
    <section className="enrollments-panel" aria-labelledby="teacher-classes-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">GIẢNG DẠY</p>
          <h2 id="teacher-classes-title">Lớp được phân công</h2>
        </div>
        <span className="enrollment-count">{classes.length}</span>
      </div>

      {isLoading ? (
        <p className="enrollments-message">Đang tải danh sách lớp…</p>
      ) : error ? (
        <p className="enrollments-error" role="alert">{error}</p>
      ) : classes.length === 0 ? (
        <p className="enrollments-message">
          Hiện chưa có lớp nào được phân công cho tài khoản này.
        </p>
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
                <span className="status-badge">
                  {statusLabels[trainingClass.status]}
                </span>
              </div>
              <p className="enrollment-class">{trainingClass.course.name}</p>
              <p className="enrollment-dates">
                {formatDate(trainingClass.startDate)} – {formatDate(trainingClass.endDate)}
                {' · '}Sĩ số tối đa: {trainingClass.capacity}
              </p>
              {formatClassSchedule(trainingClass) && (
                <p className="enrollment-class">Lịch học: {formatClassSchedule(trainingClass)}</p>
              )}

              <div className="teacher-roster-heading">
                <h4>Học viên đã xác nhận</h4>
                <span className="enrollment-count">
                  {trainingClass.enrollments.length}
                </span>
              </div>
              {trainingClass.enrollments.length === 0 ? (
                <p className="enrollments-message">
                  Chưa có học viên nào được xác nhận vào lớp.
                </p>
              ) : (
                <ul className="teacher-roster">
                  {trainingClass.enrollments.map((enrollment) => (
                    <li key={enrollment.id}>
                      <span>{enrollment.student.fullName}</span>
                      <span>{enrollment.student.email}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
