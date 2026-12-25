import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { DonutChart } from './components/ui/Charts'
import {
  getMyAttendance,
  studentCheckInAttendance,
  type AttendanceStatus,
  type MyAttendanceRecord,
  type StudentCheckInResult,
} from './trainingClasses'
import { downloadCsv } from './csv'

const statusLabels: Record<AttendanceStatus, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng',
  LATE: 'Đi muộn',
  EXCUSED: 'Vắng có phép',
}

const QR_PAYLOAD_RE = /^LEXIS-ATT:[A-Za-z0-9_-]+:[A-Z0-9]{6}$/

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value))
}

function formatCheckInTime(value?: string) {
  if (!value) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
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

/** Normalize manual or QR check-in input; returns null if format is invalid */
function normalizeCheckInPayload(raw: string): { normalized: string | null; error?: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { normalized: null, error: 'Vui lòng nhập mã điểm danh gồm 6 ký tự.' }
  }
  const upper = trimmed.toUpperCase()
  if (upper.startsWith('LEXIS-ATT:')) {
    const parts = trimmed.split(':').map((p) => p.trim())
    const rebuilt = `LEXIS-ATT:${parts[1] ?? ''}:${(parts[2] ?? '').toUpperCase()}`
    if (parts.length === 3 && QR_PAYLOAD_RE.test(rebuilt)) {
      return { normalized: rebuilt }
    }
    return { normalized: null, error: 'Mã QR không đúng định dạng điểm danh của Lexis Academy.' }
  }
  const code = upper.replace(/[\s-]+/g, '')
  if (/^[A-Z0-9]{6}$/.test(code)) {
    return { normalized: code }
  }
  return { normalized: null, error: 'Mã điểm danh phải gồm đúng 6 ký tự chữ hoa hoặc số (ví dụ: K7M4P9).' }
}

function mapCameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Bạn đã từ chối quyền truy cập camera. Hãy cấp quyền camera trong trình duyệt hoặc chuyển sang Nhập mã 6 số.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Không tìm thấy camera trên thiết bị này. Vui lòng chuyển sang tab Nhập mã 6 số.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera đang được sử dụng bởi ứng dụng khác. Hãy đóng ứng dụng kia hoặc chuyển sang Nhập mã 6 số.'
  }
  if (name === 'OverconstrainedError') {
    return 'Camera không hỗ trợ chế độ quét hiện tại. Vui lòng chuyển sang tab Nhập mã 6 số.'
  }
  return 'Không thể mở camera trên thiết bị này. Bạn có thể nhập trực tiếp mã 6 số từ giáo viên.'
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
  const [checkInResult, setCheckInResult] = useState<StudentCheckInResult | null>(null)
  const [checkInError, setCheckInError] = useState('')
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraHint, setCameraHint] = useState('')

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanTimerRef = useRef<number | null>(null)
  const scanInFlightRef = useRef(false)
  const submitLockRef = useRef(false)
  const lastRejectedQrRef = useRef<{ value: string; at: number }>({ value: '', at: 0 })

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
    scanInFlightRef.current = false
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  // Release camera on unmount, tab switch (visibilitychange), or pagehide
  useEffect(() => {
    function handleVisibility() {
      if (document.hidden) stopCamera()
    }
    function handlePageHide() {
      stopCamera()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', handlePageHide)
      stopCamera()
    }
  }, [stopCamera])

  const submitCheckIn = useCallback(async (rawCode: string) => {
    if (submitLockRef.current) return
    const { normalized, error: validationError } = normalizeCheckInPayload(rawCode)
    if (!normalized) {
      setCheckInError(validationError ?? 'Mã điểm danh không hợp lệ.')
      setCheckInResult(null)
      return
    }

    submitLockRef.current = true
    setIsCheckingIn(true)
    setCheckInError('')
    setCheckInResult(null)
    try {
      const res = await studentCheckInAttendance(accessToken, normalized)
      setCheckInResult(res)
      setCodeInput('')
      stopCamera()
      await loadAttendance()
    } catch (caught) {
      setCheckInError(
        caught instanceof Error ? caught.message : 'Mã điểm danh không hợp lệ hoặc đã hết hạn',
      )
    } finally {
      submitLockRef.current = false
      setIsCheckingIn(false)
    }
  }, [accessToken, loadAttendance, stopCamera])

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await submitCheckIn(codeInput)
  }

  async function startCameraScan() {
    setCheckInError('')
    setCheckInResult(null)
    setCameraHint('')

    if (!window.isSecureContext && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
      setCameraHint('Trình duyệt yêu cầu kết nối HTTPS để bật camera trên thiết bị di động. Hãy chuyển sang tab Nhập mã 6 số.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraHint('Trình duyệt hiện tại không hỗ trợ mở camera trực tiếp. Hãy chuyển sang tab Nhập mã 6 số.')
      return
    }

    stopCamera()
    try {
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
      } catch {
        // Fallback to any available webcam (e.g. desktop/laptop front camera)
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      }

      streamRef.current = stream
      setCameraActive(true)
      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current
          void videoRef.current.play().catch(() => {})
        }
      }, 60)

      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>
        }
      }).BarcodeDetector

      if (!BarcodeDetectorCtor) {
        setCameraHint('Trình duyệt chưa hỗ trợ tự giải mã QR trên luồng camera (hãy dùng Chrome/Edge/Cốc Cốc mới nhất hoặc chuyển sang Nhập mã 6 số).')
        return
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] })
      scanTimerRef.current = window.setInterval(() => {
        if (scanInFlightRef.current || submitLockRef.current) return
        const video = videoRef.current
        if (!video || video.readyState < 2) return

        scanInFlightRef.current = true
        void detector
          .detect(video)
          .then((codes) => {
            const raw = codes.find((c) => c.rawValue)?.rawValue?.trim()
            if (!raw) return
            const { normalized } = normalizeCheckInPayload(raw)
            if (!normalized) {
              const now = Date.now()
              if (lastRejectedQrRef.current.value !== raw || now - lastRejectedQrRef.current.at > 3000) {
                lastRejectedQrRef.current = { value: raw, at: now }
                setCameraHint('Mã QR vừa quét không thuộc hệ thống điểm danh Lexis Academy. Hãy hướng camera vào đúng mã QR của giáo viên.')
              }
              return
            }
            stopCamera()
            void submitCheckIn(normalized)
          })
          .catch(() => {})
          .finally(() => {
            scanInFlightRef.current = false
          })
      }, 450)
    } catch (caught) {
      stopCamera()
      setCameraHint(mapCameraError(caught))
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
            <p className="att-muted">Nhập mã 6 ký tự hoặc quét mã QR khi giáo viên mở phiên điểm danh.</p>
          </div>
          <div className="v2-sub-tabs">
            <button
              type="button"
              className={`v2-sub-tab${checkInMode === 'code' ? ' is-active' : ''}`}
              onClick={() => { stopCamera(); setCameraHint(''); setCheckInMode('code') }}
            >
              Nhập mã 6 ký tự
            </button>
            <button
              type="button"
              className={`v2-sub-tab${checkInMode === 'qr' ? ' is-active' : ''}`}
              onClick={() => { setCheckInError(''); setCheckInMode('qr') }}
            >
              Quét mã QR
            </button>
          </div>
        </div>

        {checkInMode === 'code' ? (
          <form className="att-code-form" onSubmit={(e) => void handleCodeSubmit(e)} noValidate>
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="one-time-code"
              className="att-code-input"
              placeholder="Nhập mã 6 ký tự (ví dụ: K7M4P9)"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value.toUpperCase())
                if (checkInError) setCheckInError('')
              }}
              disabled={isCheckingIn}
              maxLength={120}
              aria-label="Mã điểm danh 6 ký tự"
            />
            <button className="primary-button" type="submit" disabled={isCheckingIn || !codeInput.trim()}>
              {isCheckingIn ? 'Đang xác nhận…' : 'Xác nhận điểm danh'}
            </button>
          </form>
        ) : (
          <div className="att-qr-scanner">
            {!cameraActive ? (
              <div className="att-qr-scanner-controls">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <button
                    className="primary-button"
                    type="button"
                    disabled={isCheckingIn}
                    onClick={() => void startCameraScan()}
                  >
                    {isCheckingIn ? 'Đang xử lý…' : 'Mở camera quét mã QR'}
                  </button>
                  {cameraHint && (
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => { stopCamera(); setCameraHint(''); setCheckInMode('code') }}
                    >
                      Chuyển sang nhập mã 6 số
                    </button>
                  )}
                </div>
                {cameraHint && <p className="att-muted" role="status">{cameraHint}</p>}
              </div>
            ) : (
              <div className="att-qr-video-box">
                <video ref={videoRef} playsInline muted className="att-qr-video" />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <button className="secondary-button" type="button" onClick={stopCamera}>
                    Tắt camera
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => { stopCamera(); setCameraHint(''); setCheckInMode('code') }}
                  >
                    Nhập mã thủ công
                  </button>
                </div>
                {cameraHint && <p className="att-muted" role="status">{cameraHint}</p>}
              </div>
            )}
          </div>
        )}

        {checkInError && (
          <p className="enrollments-error" role="alert" style={{ marginTop: 10 }}>
            {checkInError}
          </p>
        )}
        {checkInResult && (
          <p className="success-message" role="status" style={{ marginTop: 10 }}>
            {checkInResult.message} · Trạng thái: <strong>{statusLabels[checkInResult.status]}</strong>
            {checkInResult.checkedInAt ? ` · Ghi nhận lúc ${formatCheckInTime(checkInResult.checkedInAt)}` : ''}
          </p>
        )}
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
