import { useEffect, useState } from 'react'
import { DonutChart } from './components/ui/Charts'
import {
  getMyAttendance,
  type AttendanceStatus,
  type MyAttendanceRecord,
} from './trainingClasses'
import { downloadCsv } from './csv'

const statusLabels: Record<AttendanceStatus, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng',
  LATE: 'Đi muộn',
  EXCUSED: 'Vắng có phép',
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value))
}

function getStatusLabel(status: AttendanceStatus | null) {
  return status ? statusLabels[status] : 'Chưa ghi nhận'
}

function getStatusClass(status: AttendanceStatus | null) {
  return status
    ? `attendance-status-${status.toLowerCase()}`
    : 'attendance-status-pending'
}

export default function StudentAttendance({
  accessToken,
}: {
  accessToken: string
}) {
  const [records, setRecords] = useState<MyAttendanceRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isActive = true

    getMyAttendance(accessToken)
      .then((result) => {
        if (isActive) setRecords(result)
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải lịch sử điểm danh',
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

  const markedCount = records.filter((record) => record.status !== null).length
  const presentCount = records.filter((record) => record.status === 'PRESENT').length
  const lateCount = records.filter((record) => record.status === 'LATE').length
  const absentCount = records.filter((record) => record.status === 'ABSENT').length
  const excusedCount = records.filter((record) => record.status === 'EXCUSED').length

  function exportAttendance() {
    downloadCsv(
      'lich-su-diem-danh.csv',
      ['Ngày buổi học', 'Mã khóa học', 'Khóa học', 'Mã lớp', 'Lớp', 'Nội dung buổi học', 'Trạng thái'],
      records.map((record) => [
        record.session.sessionDate.slice(0, 10),
        record.session.trainingClass.course.code,
        record.session.trainingClass.course.name,
        record.session.trainingClass.code,
        record.session.trainingClass.name,
        record.session.topic ?? '',
        getStatusLabel(record.status),
      ]),
    )
  }

  return (
    <section className="enrollments-panel" aria-labelledby="student-attendance-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">HỌC TẬP</p>
          <h2 id="student-attendance-title">Điểm danh của tôi</h2>
        </div>
        <div className="attendance-heading-actions">
          {records.length > 0 && (
            <button
              className="secondary-button attendance-export-button"
              type="button"
              onClick={exportAttendance}
            >
              Tải CSV
            </button>
          )}
          <span className="enrollment-count">{records.length}</span>
        </div>
      </div>

      <p className="enrollments-message">
        Xem kết quả điểm danh tại các buổi học thuộc lớp bạn đã ghi danh.
      </p>

      {!isLoading && records.length > 0 && (
        <section className="v2-chart-panel" style={{ marginBottom: 14 }} aria-label="Biểu đồ tỷ lệ chuyên cần">
          <div className="v2-chart-panel-head"><h3>Phân bố chuyên cần</h3></div>
          <DonutChart
            centerLabel="Buổi"
            slices={[
              { id: 'present', label: 'Có mặt', value: presentCount, tone: 'success' },
              { id: 'late', label: 'Đi muộn', value: lateCount, tone: 'warning' },
              { id: 'excused', label: 'Vắng có phép', value: excusedCount, tone: 'primary' },
              { id: 'absent', label: 'Vắng không phép', value: absentCount, tone: 'danger' },
              { id: 'unmarked', label: 'Chưa điểm danh', value: Math.max(0, records.length - markedCount), tone: 'neutral' },
            ]}
          />
        </section>
      )}

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="enrollments-message">Đang tải lịch sử điểm danh…</p>
      ) : records.length === 0 ? (
        <p className="enrollments-message">Chưa có buổi điểm danh nào được ghi nhận.</p>
      ) : (
        <>
          <div className="attendance-summary" aria-label="Tổng hợp điểm danh">
            <span>Có mặt: <strong>{presentCount}</strong></span>
            <span>Đi muộn: <strong>{lateCount}</strong></span>
            <span>Vắng: <strong>{absentCount}</strong></span>
            <span>Vắng có phép: <strong>{excusedCount}</strong></span>
            {records.length > markedCount && (
              <span>Chưa ghi nhận: <strong>{records.length - markedCount}</strong></span>
            )}
          </div>
          <ul className="student-attendance-list">
            {records.map((record) => {
              const trainingClass = record.session.trainingClass

              return (
                <li className="student-attendance-item" key={record.id}>
                  <div className="enrollment-item-heading">
                    <div>
                      <p className="enrollment-course-code">
                        {trainingClass.course.code} · {trainingClass.code}
                      </p>
                      <h3>{trainingClass.name}</h3>
                    </div>
                    <span className={`status-badge ${getStatusClass(record.status)}`}>
                      {getStatusLabel(record.status)}
                    </span>
                  </div>
                  <p className="enrollment-class">{trainingClass.course.name}</p>
                  <p className="enrollment-dates">
                    {formatDate(record.session.sessionDate)}
                    {record.session.topic ? ` · ${record.session.topic}` : ''}
                  </p>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
