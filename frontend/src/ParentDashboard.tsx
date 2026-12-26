import { useEffect, useState } from 'react'
import { getMyChildren, type ParentChild } from './parents'
import {
  buildVietqrImageUrl,
  buildVietqrTransferInfo,
  computeTuitionBreakdown,
  createPayment,
  createVnpayPayment,
  getVietqrConfig,
  getVnpayAvailability,
  reconcileVnpayPayment,
  type TuitionBreakdown,
  type VietqrConfig,
  type VnpayBankCode,
} from './payments'
import { formatClassSchedule } from './trainingClasses'

type ActiveParentVietqr = {
  childName: string
  paymentId: string
  amount: string | number
  currency: string
  classCode: string
  className: string
  courseName: string
}

type ParentView = 'overview' | 'enrollments' | 'payments' | 'attendance'

const enrollmentLabels: Record<ParentChild['enrollments'][number]['status'], string> = {
  PENDING: 'Chờ xác nhận',
  WAITLISTED: 'Danh sách chờ',
  CONFIRMED: 'Đã xác nhận',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Đã hoàn thành',
  TRANSFERRED: 'Đã chuyển lớp',
}

const paymentLabels: Record<ParentChild['enrollments'][number]['payments'][number]['status'], string> = {
  PENDING: 'Chờ thanh toán',
  SUCCESS: 'Đã thanh toán',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy',
  REFUNDED: 'Đã hoàn tiền',
}

const VNPAY_UNAVAILABLE_TOOLTIP =
  'Cổng VNPAY Sandbox chưa được cấu hình biến môi trường trên máy chủ.'

const attendanceLabels: Record<NonNullable<ParentChild['enrollments'][number]['attendanceRecords'][number]['status']>, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng',
  LATE: 'Đi trễ',
  EXCUSED: 'Có phép',
}

const viewLabels: Record<ParentView, { title: string; description: string }> = {
  overview: {
    title: 'Tổng quan gia đình',
    description: 'Tình hình các lớp, chuyên cần và khoản học phí của những học viên được liên kết với tài khoản phụ huynh.',
  },
  enrollments: {
    title: 'Lộ trình học của con',
    description: 'Theo dõi trạng thái tiếp nhận và các lớp học của từng con.',
  },
  payments: {
    title: 'Học phí gia đình',
    description: 'Theo dõi phiếu thu và tình trạng học phí theo từng con.',
  },
  attendance: {
    title: 'Chuyên cần của con',
    description: 'Theo dõi các buổi học, tình trạng có mặt và nghỉ học của từng con.',
  },
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value))
}

function formatMoney(amount: string | number, currency: string) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount))
}

function ParentEnrollmentList({ child }: { child: ParentChild }) {
  if (child.enrollments.length === 0) {
    return <p className="enrollments-message">Học viên chưa có ghi danh nào.</p>
  }

  return (
    <ul className="enrollment-list parent-enrollment-list">
      {child.enrollments.map((enrollment) => (
        <li className="enrollment-item" key={enrollment.id}>
          <div className="enrollment-item-heading">
            <div>
              <p className="enrollment-course-code">
                {enrollment.trainingClass.course.code} · {enrollment.trainingClass.code}
              </p>
              <h4>{enrollment.trainingClass.name}</h4>
            </div>
            <span className={`status-badge status-${enrollment.status.toLowerCase()}`}>
              {enrollmentLabels[enrollment.status]}
            </span>
          </div>
          <p className="enrollment-class">{enrollment.trainingClass.course.name}</p>
          {formatClassSchedule(enrollment.trainingClass) && (
            <p className="enrollment-class">
              Lịch học: {formatClassSchedule(enrollment.trainingClass)}
            </p>
          )}
          <p className="enrollment-dates">
            {formatDate(enrollment.trainingClass.startDate)} – {formatDate(enrollment.trainingClass.endDate)}
          </p>
        </li>
      ))}
    </ul>
  )
}

function ParentBalanceStrip({ breakdown }: { breakdown: TuitionBreakdown }) {
  return (
    <dl className="payment-balance-strip" aria-label="Chi tiết công nợ học phí">
      <div className="payment-balance-item">
        <dt>Học phí gốc</dt>
        <dd>{formatMoney(breakdown.baseTuition, 'VND')}</dd>
      </div>
      <div className="payment-balance-item">
        <dt>Ưu đãi / Điều chỉnh</dt>
        <dd>
          {breakdown.adjustmentTotal === 0
            ? '0 ₫'
            : `${breakdown.adjustmentTotal > 0 ? '+' : ''}${formatMoney(breakdown.adjustmentTotal, 'VND')}`}
        </dd>
      </div>
      <div className="payment-balance-item">
        <dt>Đã thanh toán</dt>
        <dd>{formatMoney(breakdown.paidAmount, 'VND')}</dd>
      </div>
      <div className="payment-balance-item payment-balance-remaining">
        <dt>Còn phải đóng</dt>
        <dd>{formatMoney(breakdown.remainingAmount, 'VND')}</dd>
      </div>
    </dl>
  )
}

function ParentPaymentList({
  child,
  vnpayAvailable,
  vietqrEnabled,
  busyEnrollmentId,
  busyPaymentId,
  onPay,
  onCreateOffline,
  onCreateVietqr,
  onOpenVietqr,
  onReconcile,
}: {
  child: ParentChild
  vnpayAvailable: boolean
  vietqrEnabled: boolean
  busyEnrollmentId: string
  busyPaymentId: string
  onPay: (enrollmentId: string, bankCode?: VnpayBankCode) => void
  onCreateOffline: (child: ParentChild, enrollment: ParentChild['enrollments'][number]) => void
  onCreateVietqr: (child: ParentChild, enrollment: ParentChild['enrollments'][number]) => void
  onOpenVietqr: (target: ActiveParentVietqr) => void
  onReconcile: (paymentId: string) => void
}) {
  const rows = child.enrollments.flatMap((enrollment) => enrollment.payments.map((payment) => ({
    enrollment,
    payment,
  })))
  const payableEnrollments = child.enrollments.filter((enrollment) => {
    const breakdown = computeTuitionBreakdown(enrollment, enrollment.payments)
    if (breakdown && breakdown.remainingAmount <= 0) return false
    return (
      enrollment.status === 'CONFIRMED' &&
      !enrollment.payments.some(
        (payment) => payment.status === 'PENDING' || payment.status === 'SUCCESS',
      )
    )
  })

  if (rows.length === 0 && payableEnrollments.length === 0) {
    return <p className="enrollments-message">Chưa có phiếu học phí nào cho học viên này.</p>
  }

  return (
    <>
      {payableEnrollments.length > 0 && (
        <ul className="enrollment-list parent-enrollment-list">
          {payableEnrollments.map((enrollment) => {
            const breakdown = computeTuitionBreakdown(enrollment, enrollment.payments)
            return (
            <li className="enrollment-item" key={enrollment.id}>
              <p className="enrollment-course-code">{enrollment.trainingClass.course.code} · {enrollment.trainingClass.code}</p>
              <h4>{enrollment.trainingClass.name}</h4>
              <p className="enrollment-class">{enrollment.trainingClass.course.name}</p>
              {breakdown && <ParentBalanceStrip breakdown={breakdown} />}
              <div className="payment-action-row">
                <button
                  className="primary-button enroll-button"
                  type="button"
                  disabled={busyEnrollmentId !== '' || busyPaymentId !== ''}
                  onClick={() => onCreateOffline(child, enrollment)}
                >
                  {busyEnrollmentId === enrollment.id ? 'Đang tạo phiếu…' : 'Tạo phiếu thanh toán tại trung tâm'}
                </button>
                {vietqrEnabled && (
                  <button
                    className="secondary-button enroll-button"
                    type="button"
                    disabled={busyEnrollmentId !== '' || busyPaymentId !== ''}
                    onClick={() => onCreateVietqr(child, enrollment)}
                  >
                    {busyEnrollmentId === enrollment.id ? 'Đang tạo mã QR…' : 'Chuyển khoản VietQR'}
                  </button>
                )}
                <button
                  className="secondary-button enroll-button"
                  type="button"
                  disabled={!vnpayAvailable || busyEnrollmentId !== '' || busyPaymentId !== ''}
                  title={!vnpayAvailable ? VNPAY_UNAVAILABLE_TOOLTIP : undefined}
                  onClick={() => onPay(enrollment.id)}
                >
                  {busyEnrollmentId === enrollment.id ? 'Đang kết nối VNPAY…' : 'Thanh toán qua VNPAY Sandbox'}
                </button>
              </div>
            </li>
            )
          })}
        </ul>
      )}
      {rows.length > 0 && (
        <ul className="enrollment-list parent-enrollment-list">
          {rows.map(({ enrollment, payment }) => {
            const breakdown = computeTuitionBreakdown(enrollment, enrollment.payments)
            const canStillPay = breakdown === null || breakdown.remainingAmount > 0
            return (
            <li className="enrollment-item" key={payment.id}>
              <div className="enrollment-item-heading">
                <div>
                  <p className="enrollment-course-code">
                    {enrollment.trainingClass.course.code} · {enrollment.trainingClass.code}
                  </p>
                  <h4>{enrollment.trainingClass.name}</h4>
                </div>
                <span className={`status-badge status-${payment.status.toLowerCase()}`}>
                  {payment.status === 'PENDING' && payment.provider === 'VNPAY'
                    ? 'Chờ VNPAY xác nhận'
                    : paymentLabels[payment.status]}
                </span>
              </div>
              <p className="enrollment-class">{enrollment.trainingClass.course.name}</p>
              {breakdown && <ParentBalanceStrip breakdown={breakdown} />}
              <p className="enrollment-dates">Số tiền phiếu: {formatMoney(payment.amount, payment.currency)}</p>
              <p className="enrollment-dates">Tạo ngày: {formatDate(payment.createdAt)}</p>
              {payment.paidAt && (
                <p className="enrollment-dates">Đã thu ngày: {formatDate(payment.paidAt)}</p>
              )}
              <div className="payment-action-row">
                {vietqrEnabled && payment.provider !== 'VNPAY' && payment.status === 'PENDING' && canStillPay && (
                  <button
                    className="primary-button enroll-button"
                    type="button"
                    disabled={busyEnrollmentId !== '' || busyPaymentId !== ''}
                    onClick={() =>
                      onOpenVietqr({
                        childName: child.fullName,
                        paymentId: payment.id,
                        amount: payment.amount,
                        currency: payment.currency,
                        classCode: enrollment.trainingClass.code,
                        className: enrollment.trainingClass.name,
                        courseName: enrollment.trainingClass.course.name,
                      })
                    }
                  >
                    Hiện mã VietQR
                  </button>
                )}
                {payment.provider !== 'VNPAY' && payment.status === 'PENDING' && canStillPay && (
                  <button
                    className="secondary-button enroll-button"
                    type="button"
                    disabled={!vnpayAvailable || busyEnrollmentId !== '' || busyPaymentId !== ''}
                    title={!vnpayAvailable ? VNPAY_UNAVAILABLE_TOOLTIP : undefined}
                    onClick={() => onPay(enrollment.id)}
                  >
                    {busyEnrollmentId === enrollment.id ? 'Đang kết nối VNPAY…' : 'Thanh toán qua VNPAY Sandbox'}
                  </button>
                )}
                {vnpayAvailable && payment.provider === 'VNPAY' && payment.status === 'PENDING' && (
                  <>
                    <button
                      className="secondary-button enroll-button"
                      type="button"
                      disabled={busyPaymentId !== '' || busyEnrollmentId !== ''}
                      onClick={() => onReconcile(payment.id)}
                    >
                      {busyPaymentId === payment.id ? 'Đang đối soát…' : 'Kiểm tra trạng thái VNPAY'}
                    </button>
                    {canStillPay &&
                      Date.now() - new Date(payment.createdAt).getTime() >= 15 * 60_000 && (
                        <button
                          className="primary-button enroll-button"
                          type="button"
                          disabled={busyPaymentId !== '' || busyEnrollmentId !== ''}
                          onClick={() => onPay(enrollment.id)}
                        >
                          {busyEnrollmentId === enrollment.id
                            ? 'Đang kết nối VNPAY…'
                            : 'Thanh toán lại qua VNPAY Sandbox'}
                        </button>
                      )}
                  </>
                )}
              </div>
            </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function ParentAttendanceList({ child }: { child: ParentChild }) {
  const rows = child.enrollments.flatMap((enrollment) => enrollment.attendanceRecords.map((record) => ({
    enrollment,
    record,
  })))

  if (rows.length === 0) {
    return <p className="enrollments-message">Chưa có buổi điểm danh nào cho học viên này.</p>
  }

  return (
    <ul className="student-attendance-list">
      {rows.map(({ enrollment, record }) => (
        <li className="student-attendance-item" key={record.id}>
          <div className="enrollment-item-heading">
            <div>
              <p className="enrollment-course-code">
                {enrollment.trainingClass.course.code} · {enrollment.trainingClass.code}
              </p>
              <h4>{enrollment.trainingClass.name}</h4>
            </div>
            <span className={`status-badge attendance-status-${record.status?.toLowerCase() ?? 'pending'}`}>
              {record.status ? attendanceLabels[record.status] : 'Chưa điểm danh'}
            </span>
          </div>
          <p className="enrollment-dates">Ngày học: {formatDate(record.session.sessionDate)}</p>
          {record.session.topic && <p className="enrollment-class">{record.session.topic}</p>}
        </li>
      ))}
    </ul>
  )
}

function ParentFamilyOverview({ children }: { children: ParentChild[] }) {
  return (
    <ul className="parent-child-list">
      {children.map((child) => {
        const confirmedClasses = child.enrollments.filter(({ status }) => status === 'CONFIRMED').length
        const pendingEnrollments = child.enrollments.filter(({ status }) =>
          status === 'PENDING' || status === 'WAITLISTED',
        ).length
        const attendanceRows = child.enrollments.flatMap(({ attendanceRecords }) => attendanceRecords)
        const absences = attendanceRows.filter(({ status }) => status === 'ABSENT').length
        const pendingFees = child.enrollments
          .flatMap(({ payments }) => payments)
          .filter(({ status }) => status === 'PENDING')
          .reduce((total, payment) => total + Number(payment.amount), 0)

        return (
          <li className="parent-child-card" key={child.id}>
            <div className="enrollment-item-heading">
              <div>
                <p className="eyebrow">HỒ SƠ HỌC VIÊN ĐƯỢC LIÊN KẾT</p>
                <h3>{child.fullName}</h3>
              </div>
              <span className="enrollment-count">{child.enrollments.length} lớp</span>
            </div>
            <div className="parent-family-summary" aria-label={`Tổng quan của ${child.fullName}`}>
              <div><strong>{confirmedClasses}</strong><span>Lớp đã xác nhận</span></div>
              <div><strong>{pendingEnrollments}</strong><span>Yêu cầu đang chờ</span></div>
              <div><strong>{absences}</strong><span>Lượt vắng</span></div>
              <div><strong>{formatMoney(pendingFees, 'VND')}</strong><span>Học phí chờ thu</span></div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function ParentDashboard({
  accessToken,
  view,
}: {
  accessToken: string
  view: ParentView
}) {
  const [children, setChildren] = useState<ParentChild[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedChildId, setSelectedChildId] = useState('all')
  const [refreshKey, setRefreshKey] = useState(0)
  const [vnpayAvailable, setVnpayAvailable] = useState(false)
  const [vietqrConfig, setVietqrConfig] = useState<VietqrConfig>({ enabled: false })
  const [activeVietqr, setActiveVietqr] = useState<ActiveParentVietqr | null>(null)
  const [copiedField, setCopiedField] = useState('')
  const [busyEnrollmentId, setBusyEnrollmentId] = useState('')
  const [busyPaymentId, setBusyPaymentId] = useState('')
  const [paymentActionError, setPaymentActionError] = useState('')
  const [paymentActionNotice, setPaymentActionNotice] = useState('')
  const [returnPaymentId, setReturnPaymentId] = useState(
    () => new URLSearchParams(window.location.search).get('vnpayPaymentId') ?? '',
  )

  useEffect(() => {
    if (!activeVietqr) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setActiveVietqr(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeVietqr])

  useEffect(() => {
    let isActive = true
    Promise.all([
      getMyChildren(accessToken),
      getVnpayAvailability(accessToken).catch(() => false),
      getVietqrConfig(accessToken).catch(() => ({ enabled: false }) as VietqrConfig),
    ])
      .then(([result, isAvailable, qrConfig]) => {
        if (!isActive) return
        setChildren(result)
        setVnpayAvailable(isAvailable)
        setVietqrConfig(qrConfig)
        if (returnPaymentId) {
          const returnedPayment = result
            .flatMap((child) => child.enrollments)
            .flatMap((enrollment) => enrollment.payments)
            .find(({ id, provider }) => id === returnPaymentId && provider === 'VNPAY')
          setPaymentActionNotice(
            returnedPayment?.status === 'SUCCESS'
              ? 'VNPAY đã xác nhận thanh toán học phí.'
              : returnedPayment?.status === 'FAILED'
                ? 'VNPAY xác nhận giao dịch không thành công. Giao dịch có thể được thử lại.'
                : returnedPayment
                  ? 'Đã quay lại từ VNPAY. Trạng thái chỉ được xác nhận sau khi máy chủ nhận IPN hoặc đối soát.'
                  : 'Không tìm thấy giao dịch VNPAY trong các hồ sơ con được liên kết với tài khoản này.',
          )
          setReturnPaymentId('')
          const url = new URL(window.location.href)
          url.searchParams.delete('vnpayPaymentId')
          url.searchParams.delete('vnpayReturn')
          window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
        }
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể tải thông tin học viên',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken, refreshKey, returnPaymentId])

  async function handleVnpayPayment(enrollmentId: string, bankCode?: VnpayBankCode) {
    setBusyEnrollmentId(enrollmentId)
    setPaymentActionError('')
    setPaymentActionNotice('')
    try {
      const result = await createVnpayPayment(accessToken, enrollmentId, bankCode)
      window.location.assign(result.paymentUrl)
    } catch (caughtError: unknown) {
      setPaymentActionError(caughtError instanceof Error ? caughtError.message : 'Không thể khởi tạo VNPAY Sandbox')
      setBusyEnrollmentId('')
    }
  }

  async function handleCreateParentOffline(
    child: ParentChild,
    enrollment: ParentChild['enrollments'][number],
  ) {
    setBusyEnrollmentId(enrollment.id)
    setPaymentActionError('')
    setPaymentActionNotice('')
    try {
      await createPayment(accessToken, enrollment.id)
      const updatedChildren = await getMyChildren(accessToken)
      setChildren(updatedChildren)
      setPaymentActionNotice(
        `Đã tạo phiếu thanh toán tại trung tâm cho ${child.fullName}. Vui lòng thanh toán tại quầy hoặc chuyển khoản để nhân viên xác nhận.`,
      )
    } catch (caughtError: unknown) {
      setPaymentActionError(
        caughtError instanceof Error ? caughtError.message : 'Không thể tạo phiếu thanh toán',
      )
    } finally {
      setBusyEnrollmentId('')
    }
  }

  async function handleCreateParentVietqr(
    child: ParentChild,
    enrollment: ParentChild['enrollments'][number],
  ) {
    setBusyEnrollmentId(enrollment.id)
    setPaymentActionError('')
    setPaymentActionNotice('')
    try {
      const payment = await createPayment(accessToken, enrollment.id)
      const updatedChildren = await getMyChildren(accessToken)
      setChildren(updatedChildren)
      setActiveVietqr({
        childName: child.fullName,
        paymentId: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        classCode: enrollment.trainingClass.code,
        className: enrollment.trainingClass.name,
        courseName: enrollment.trainingClass.course.name,
      })
      setPaymentActionNotice(
        `Đã tạo phiếu học phí và mở mã VietQR cho ${child.fullName}. Sau khi chuyển khoản, nhân viên trung tâm sẽ đối soát và xác nhận.`,
      )
    } catch (caughtError: unknown) {
      setPaymentActionError(
        caughtError instanceof Error ? caughtError.message : 'Không thể tạo phiếu thanh toán VietQR',
      )
    } finally {
      setBusyEnrollmentId('')
    }
  }

  async function handleCopy(fieldKey: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(fieldKey)
      window.setTimeout(() => {
        setCopiedField((current) => (current === fieldKey ? '' : current))
      }, 2000)
    } catch {
      setCopiedField('')
    }
  }

  async function handleVnpayReconcile(paymentId: string) {
    setBusyPaymentId(paymentId)
    setPaymentActionError('')
    setPaymentActionNotice('')
    try {
      await reconcileVnpayPayment(accessToken, paymentId)
      const updatedChildren = await getMyChildren(accessToken)
      setChildren(updatedChildren)
      const payment = updatedChildren
        .flatMap((child) => child.enrollments)
        .flatMap((enrollment) => enrollment.payments)
        .find(({ id }) => id === paymentId)
      setPaymentActionNotice(
        payment?.status === 'SUCCESS'
          ? 'VNPAY đã xác nhận thanh toán học phí.'
          : payment?.status === 'FAILED'
            ? 'VNPAY xác nhận giao dịch không thành công. Giao dịch có thể được thử lại.'
            : 'VNPAY chưa xác nhận trạng thái cuối. Giao dịch vẫn được giữ để tránh thu trùng.',
      )
    } catch (caughtError: unknown) {
      setPaymentActionError(caughtError instanceof Error ? caughtError.message : 'Không thể đối soát giao dịch VNPAY')
    } finally {
      setBusyPaymentId('')
    }
  }

  const labels = viewLabels[view]
  const visibleChildren = selectedChildId === 'all'
    ? children
    : children.filter((child) => child.id === selectedChildId)

  return (
    <section className="enrollments-panel" aria-labelledby="parent-dashboard-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">THEO DÕI HỌC TẬP</p>
          <h2 id="parent-dashboard-title">{labels.title}</h2>
        </div>
        <span className="enrollment-count">{children.length}</span>
      </div>
      <p className="enrollments-message">{labels.description}</p>
      {view === 'payments' && paymentActionNotice && (
        <p className="success-message" role="status">{paymentActionNotice}</p>
      )}
      {view === 'payments' && paymentActionError && (
        <p className="enrollments-error" role="alert">{paymentActionError}</p>
      )}

      {isLoading ? (
        <p className="enrollments-message">Đang tải thông tin…</p>
      ) : error ? (
        <div className="parent-load-error">
          <p className="enrollments-error" role="alert">{error}</p>
          <button className="secondary-button" type="button" onClick={() => {
            setError('')
            setIsLoading(true)
            setRefreshKey((key) => key + 1)
          }}>
            Tải lại dữ liệu
          </button>
        </div>
      ) : children.length === 0 ? (
        <div className="parent-empty-state">
          <strong>Chưa có hồ sơ học viên được liên kết</strong>
          <p>Hãy liên hệ nhân viên đào tạo để liên kết tài khoản phụ huynh với hồ sơ của con. Vì lý do bảo mật, phụ huynh không thể tự tra cứu hoặc liên kết hồ sơ học viên.</p>
        </div>
      ) : (
        <>
          {view !== 'overview' && (
            <label className="parent-child-filter">
              <span>Hồ sơ con cần theo dõi</span>
              <select value={selectedChildId} onChange={(event) => setSelectedChildId(event.target.value)}>
                <option value="all">Tất cả học viên được liên kết</option>
                {children.map((child) => <option key={child.id} value={child.id}>{child.fullName}</option>)}
              </select>
            </label>
          )}
          {view === 'overview' ? (
            <ParentFamilyOverview children={children} />
          ) : (
            <ul className="parent-child-list">
              {visibleChildren.map((child) => (
                <li className="parent-child-card" key={child.id}>
                  <div className="enrollment-item-heading">
                    <div>
                      <p className="eyebrow">HỒ SƠ HỌC VIÊN ĐƯỢC LIÊN KẾT</p>
                      <h3>{child.fullName}</h3>
                    </div>
                    <span className="enrollment-count">{child.enrollments.length} lớp</span>
                  </div>
                  {view === 'enrollments' && <ParentEnrollmentList child={child} />}
                  {view === 'payments' && (
                    <ParentPaymentList
                      child={child}
                      vnpayAvailable={vnpayAvailable}
                      vietqrEnabled={vietqrConfig.enabled}
                      busyEnrollmentId={busyEnrollmentId}
                      busyPaymentId={busyPaymentId}
                      onPay={handleVnpayPayment}
                      onCreateOffline={(selectedChild, enrollment) =>
                        void handleCreateParentOffline(selectedChild, enrollment)
                      }
                      onCreateVietqr={(selectedChild, enrollment) =>
                        void handleCreateParentVietqr(selectedChild, enrollment)
                      }
                      onOpenVietqr={setActiveVietqr}
                      onReconcile={handleVnpayReconcile}
                    />
                  )}
                  {view === 'attendance' && <ParentAttendanceList child={child} />}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {vietqrConfig.enabled && activeVietqr && (() => {
        const transferInfo = buildVietqrTransferInfo({
          id: activeVietqr.paymentId,
          enrollment: { trainingClass: { code: activeVietqr.classCode } },
        })
        const qrUrl = buildVietqrImageUrl(
          vietqrConfig,
          activeVietqr.amount,
          transferInfo,
        )
        const rawAmount = String(Math.max(0, Math.round(Number(activeVietqr.amount) || 0)))
        return (
          <div
            className="vietqr-modal-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setActiveVietqr(null)
            }}
          >
            <div
              className="vietqr-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="parent-vietqr-modal-title"
            >
              <div className="vietqr-modal-header">
                <div>
                  <p className="eyebrow">CHUYỂN KHOẢN VIETQR · HỌC PHÍ GIA ĐÌNH</p>
                  <h3 id="parent-vietqr-modal-title">{activeVietqr.courseName}</h3>
                  <p className="vietqr-modal-sub">
                    Học viên: <strong>{activeVietqr.childName}</strong> · Lớp {activeVietqr.className} ({activeVietqr.classCode})
                  </p>
                </div>
                <button
                  className="secondary-button vietqr-close-button"
                  type="button"
                  onClick={() => setActiveVietqr(null)}
                >
                  Đóng
                </button>
              </div>

              <div className="vietqr-modal-body">
                <div className="vietqr-image-frame">
                  <img
                    src={qrUrl}
                    alt={`Mã VietQR học phí của ${activeVietqr.childName}`}
                    className="vietqr-image"
                  />
                  <a
                    className="vietqr-open-link"
                    href={qrUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Mở ảnh QR kích thước lớn
                  </a>
                </div>

                <div className="vietqr-details">
                  <div className="vietqr-row">
                    <span>Ngân hàng</span>
                    <strong>{vietqrConfig.bankName}</strong>
                  </div>
                  <div className="vietqr-row">
                    <span>Chủ tài khoản</span>
                    <strong>{vietqrConfig.accountName}</strong>
                  </div>
                  <div className="vietqr-row">
                    <span>Số tài khoản</span>
                    <div className="vietqr-row-copy">
                      <strong className="vietqr-mono">{vietqrConfig.accountNumber}</strong>
                      <button
                        className="vietqr-copy-button"
                        type="button"
                        onClick={() => void handleCopy('account', vietqrConfig.accountNumber)}
                      >
                        {copiedField === 'account' ? 'Đã chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                  <div className="vietqr-row">
                    <span>Số tiền</span>
                    <div className="vietqr-row-copy">
                      <strong className="vietqr-amount">
                        {formatMoney(activeVietqr.amount, activeVietqr.currency)}
                      </strong>
                      <button
                        className="vietqr-copy-button"
                        type="button"
                        onClick={() => void handleCopy('amount', rawAmount)}
                      >
                        {copiedField === 'amount' ? 'Đã chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                  <div className="vietqr-row">
                    <span>Nội dung chuyển khoản</span>
                    <div className="vietqr-row-copy">
                      <strong className="vietqr-mono">{transferInfo}</strong>
                      <button
                        className="vietqr-copy-button"
                        type="button"
                        onClick={() => void handleCopy('info', transferInfo)}
                      >
                        {copiedField === 'info' ? 'Đã chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                  <p className="vietqr-note">
                    Quét mã bằng ứng dụng ngân hàng bất kỳ để thanh toán học phí cho <strong>{activeVietqr.childName}</strong>. Tiền chuyển trực tiếp qua NAPAS 247 vào tài khoản <strong>{vietqrConfig.bankName} — {vietqrConfig.accountName}</strong>; sau đó nhân viên trung tâm đối soát và xác nhận phiếu thu.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
    </section>
  )
}
