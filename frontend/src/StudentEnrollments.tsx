import { useEffect, useState } from 'react'
import {
  cancelEnrollment,
  getMyEnrollments,
  type EnrollmentStatus,
  type MyEnrollment,
} from './enrollments'
import { formatClassSchedule } from './trainingClasses'

const statusLabels: Record<EnrollmentStatus, string> = {
  PENDING: 'Chờ xác nhận',
  WAITLISTED: 'Danh sách chờ',
  CONFIRMED: 'Đã xác nhận',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Đã hoàn thành',
  TRANSFERRED: 'Đã chuyển lớp',
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export default function StudentEnrollments({
  accessToken,
  refreshKey,
}: {
  accessToken: string
  refreshKey: number
}) {
  const [enrollments, setEnrollments] = useState<MyEnrollment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [actionId, setActionId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let isActive = true

    getMyEnrollments(accessToken)
      .then((result) => {
        if (isActive) setEnrollments(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải danh sách ghi danh',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken, refreshKey])

  async function handleCancel(enrollment: MyEnrollment) {
    const confirmed = window.confirm(
      `Hủy yêu cầu ghi danh lớp ${enrollment.trainingClass.code}? Lịch sử ghi danh vẫn được lưu.`,
    )
    if (!confirmed) return

    setActionId(enrollment.id)
    setError('')
    setNotice('')
    try {
      await cancelEnrollment(accessToken, enrollment.id)
      setEnrollments((current) => current.map((item) =>
        item.id === enrollment.id ? { ...item, status: 'CANCELLED' } : item,
      ))
      setNotice('Đã hủy yêu cầu ghi danh. Lịch sử vẫn được lưu.')
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể hủy yêu cầu ghi danh',
      )
    } finally {
      setActionId('')
    }
  }

  return (
    <section className="enrollments-panel" aria-labelledby="enrollments-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">HỌC TẬP</p>
          <h2 id="enrollments-title">Ghi danh của tôi</h2>
        </div>
        <span className="enrollment-count">{enrollments.length}</span>
      </div>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      {isLoading ? (
        <p className="enrollments-message">Đang tải danh sách ghi danh…</p>
      ) : enrollments.length === 0 ? (
        error ? null : (
          <p className="enrollments-message">
            Bạn chưa ghi danh vào lớp học nào.
          </p>
        )
      ) : (
        <ul className="enrollment-list">
          {enrollments.map((enrollment) => (
            <li className="enrollment-item" key={enrollment.id}>
              <div className="enrollment-item-heading">
                <div>
                  <p className="enrollment-course-code">
                    {enrollment.trainingClass.course.code}
                  </p>
                  <h3>{enrollment.trainingClass.course.name}</h3>
                </div>
                <span className={`status-badge status-${enrollment.status.toLowerCase()}`}>
                  {statusLabels[enrollment.status]}
                </span>
              </div>

              <p className="enrollment-class">
                Lớp {enrollment.trainingClass.code} · {enrollment.trainingClass.name}
              </p>
              <p className="enrollment-dates">
                {formatDate(enrollment.trainingClass.startDate)} –{' '}
                {formatDate(enrollment.trainingClass.endDate)}
              </p>
              {formatClassSchedule(enrollment.trainingClass) && (
                <p className="enrollment-class">
                  Lịch học: {formatClassSchedule(enrollment.trainingClass)}
                </p>
              )}
              {enrollment.status === 'WAITLISTED' && (
                <p className="enrollment-class">
                  Yêu cầu được xếp theo thời điểm đăng ký. Trung tâm sẽ mời bạn khi lớp có chỗ trống.
                </p>
              )}
              {(enrollment.status === 'PENDING' || enrollment.status === 'WAITLISTED') && (
                <button
                  className="text-button course-toggle"
                  type="button"
                  disabled={actionId !== ''}
                  onClick={() => void handleCancel(enrollment)}
                >
                  {actionId === enrollment.id ? 'Đang hủy…' : 'Hủy yêu cầu ghi danh'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
