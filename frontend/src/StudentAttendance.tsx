import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { DonutChart } from './components/ui/Charts'
import {
  getMyAttendance,
  studentCheckInAttendance,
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

  // QR / 6-digit Check-in state
  const [checkInMode, setCheckInMode] = useState<'code' | 'qr'>('code')
  const [codeInput, setCodeInput] = useState('')
  const [isCheckingIn, setIsCheckingIn] = useState(false)
  const [checkInNotice, setCheckInNotice] = useState('')
  const [checkInError, setCheckInError] = useState('')
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraHint, setCameraHint] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanTimerRef = useRef<number | null>(null)

  const loadAttendance = useCallback(async () => {
    const result = await getMyAttendance(accessToken)
    setRecords(result)
  }, [accessToken])

  useEffect(() => {
    let isActive = true
    loadAttendance()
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
    return () => { isActive = false }
  }, [loadAttendance])

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current)
      scanTimerRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => () => stopCamera(), [stopCamera])

  const submitCheckIn = useCallback(async (rawCode: string) => {
    const cleaned = rawCode.trim()
    if (!cleaned) return
    setIsCheckingIn(true)
    setCheckInError('')
    setCheckInNotice('')
    try {
      const res = await studentCheckInAttendance(accessToken, cleaned)
      setCheckInNotice(res.message)
      setCodeInput('')
      stopCamera()
      await loadAttendance()
    } catch (caught) {
      setCheckInError(
        caught instanceof Error ? caught.message : 'Mã điểm danh không hợp lệ hoặc đã hết hạn',
      )
    } finally {
      setIsCheckingIn(false)
    }
  }, [accessToken, loadAttendance, stopCamera])

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await submitCheckIn(codeInput)
  }

  async function startCameraScan() {
    setCheckInError('')
    setCheckInNotice('')
    setCameraHint('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraHint('Trình duyệt không hỗ trợ mở camera trực tiếp. Bạn hãy chuyển sang tab Nhập mã 6 số.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      setCameraActive(true)
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      }, 60)

      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>
        }
      }).BarcodeDetector

      if (!BarcodeDetectorCtor) {
        setCameraHint('Trình duyệt chưa hỗ trợ tự nhận diện mã QR trên video. Bạn hãy dùng tab Nhập mã 6 số bên cạnh.')
        return
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] })
      scanTimerRef.current = window.setInterval(() => {
        if (!videoRef.current || videoRef.current.readyState < 2) return
        void detector.detect(videoRef.current).then((codes) => {
          const hit = codes.find((c) => c.rawValue)?.rawValue
          if (hit) {
            stopCamera()
            void submitCheckIn(hit)
          }
        }).catch(() => {})
      }, 450)
    } catch {
      setCameraHint('Không thể truy cập camera thiết bị (hoặc chưa cấp quyền). Bạn có thể nhập trực tiếp mã 6 số từ giáo viên.')
    }
  }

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

      {/* Student QR / 6-digit Code Self Check-in Card */}
      <section className="att-student-checkin" aria-label="Tự điểm danh bằng mã hoặc QR">
        <div className="att-student-checkin-head">
          <div>
            <h3>Điểm danh buổi học đang diễn ra</h3>
            <p className="att-muted">Nhập mã 6 số hoặc quét mã QR do giáo viên hiển thị (mã tự đổi mỗi 60 giây).</p>
          </div>
          <div className="v2-sub-tabs">
            <button
              type="button"
              className={`v2-sub-tab${checkInMode === 'code' ? ' is-active' : ''}`}
              onClick={() => { stopCamera(); setCheckInMode('code') }}
            >
              Nhập mã 6 số
            </button>
            <button
              type="button"
              className={`v2-sub-tab${checkInMode === 'qr' ? ' is-active' : ''}`}
              onClick={() => setCheckInMode('qr')}
            >
              Quét mã QR
            </button>
          </div>
        </div>

        {checkInMode === 'code' ? (
          <form className="att-code-form" onSubmit={(e) => void handleCodeSubmit(e)}>
            <input
              type="text"
              inputMode="numeric"
              className="att-code-input"
              placeholder="Nhập mã 6 số (ví dụ: 482915)"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              maxLength={120}
              required
            />
            <button className="primary-button" type="submit" disabled={isCheckingIn || codeInput.trim().length < 6}>
              {isCheckingIn ? 'Đang xác nhận…' : 'Xác nhận điểm danh'}
            </button>
          </form>
        ) : (
          <div className="att-qr-scanner">
            {!cameraActive ? (
              <div className="att-qr-scanner-controls">
                <button className="primary-button" type="button" onClick={() => void startCameraScan()}>
                  Mở camera quét mã QR
                </button>
                {cameraHint && <p className="att-muted">{cameraHint}</p>}
              </div>
            ) : (
              <div className="att-qr-video-box">
                <video ref={videoRef} playsInline muted className="att-qr-video" />
                <button className="secondary-button" type="button" onClick={stopCamera}>
                  Tắt camera
                </button>
                {cameraHint && <p className="att-muted">{cameraHint}</p>}
              </div>
            )}
          </div>
        )}

        {checkInError && <p className="enrollments-error" role="alert" style={{ marginTop: 10 }}>{checkInError}</p>}
        {checkInNotice && <p className="success-message" role="status" style={{ marginTop: 10 }}>{checkInNotice}</p>}
      </section>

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
                    <span className={`attendance-badge ${getStatusClass(record.status)}`}>
                      {getStatusLabel(record.status)}
                    </span>
                  </div>
                  <p className="enrollment-class">{trainingClass.course.name}</p>
                  <p className="enrollment-dates">
                    Ngày buổi học: {formatDate(record.session.sessionDate)}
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
