import { useEffect, useRef, useState } from 'react'
import { getMyEnrollments, type MyEnrollment } from './enrollments'
import {
  buildVietqrImageUrl,
  buildVietqrTransferInfo,
  computeTuitionBreakdown,
  createPayment,
  createVnpayPayment,
  getMyPayments,
  getVietqrConfig,
  getVnpayAvailability,
  reconcileVnpayPayment,
  type StudentPayment,
  type TuitionBreakdown,
  type VietqrConfig,
  type VnpayBankCode,
} from './payments'

const paymentStatusLabels = {
  PENDING: 'Chờ thanh toán',
  SUCCESS: 'Đã thanh toán',
  FAILED: 'Thanh toán thất bại',
  CANCELLED: 'Đã hủy',
  REFUNDED: 'Đã hoàn tiền',
} as const

const VNPAY_UNAVAILABLE_TOOLTIP =
  'Cổng VNPAY Sandbox chưa được cấu hình biến môi trường trên máy chủ.'

function formatVnd(amount: number) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))} VND`
}

function TuitionBalanceStrip({ breakdown }: { breakdown: TuitionBreakdown }) {
  return (
    <dl className="payment-balance-strip" aria-label="Chi tiết công nợ học phí">
      <div className="payment-balance-item">
        <dt>Học phí gốc</dt>
        <dd>{formatVnd(breakdown.baseTuition)}</dd>
      </div>
      <div className="payment-balance-item">
        <dt>Ưu đãi / Điều chỉnh</dt>
        <dd>
          {breakdown.adjustmentTotal === 0
            ? '0 VND'
            : `${breakdown.adjustmentTotal > 0 ? '+' : ''}${formatVnd(breakdown.adjustmentTotal)}`}
        </dd>
      </div>
      <div className="payment-balance-item">
        <dt>Đã thanh toán</dt>
        <dd>{formatVnd(breakdown.paidAmount)}</dd>
      </div>
      <div className="payment-balance-item payment-balance-remaining">
        <dt>Còn phải đóng</dt>
        <dd>{formatVnd(breakdown.remainingAmount)}</dd>
      </div>
    </dl>
  )
}

function formatAmount(amount: string, currency: string) {
  const value = Number(amount)

  if (!Number.isFinite(value)) return `${amount} ${currency}`

  return `${new Intl.NumberFormat('vi-VN').format(value)} ${currency}`
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export default function StudentPayments({
  accessToken,
}: {
  accessToken: string
}) {
  const [enrollments, setEnrollments] = useState<MyEnrollment[]>([])
  const [payments, setPayments] = useState<StudentPayment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [busyEnrollmentId, setBusyEnrollmentId] = useState('')
  const [busyPaymentId, setBusyPaymentId] = useState('')
  const [vnpayAvailable, setVnpayAvailable] = useState(false)
  const [vietqrConfig, setVietqrConfig] = useState<VietqrConfig>({ enabled: false })
  const [activeVietqrPayment, setActiveVietqrPayment] = useState<StudentPayment | null>(null)
  const [copiedField, setCopiedField] = useState('')
  const returnPaymentId = useRef(
    new URLSearchParams(window.location.search).get('vnpayPaymentId') ?? '',
  )
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!activeVietqrPayment) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setActiveVietqrPayment(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeVietqrPayment])

  useEffect(() => {
    let isActive = true

    Promise.all([
      getMyEnrollments(accessToken),
      getMyPayments(accessToken),
      getVnpayAvailability(accessToken).catch(() => false),
      getVietqrConfig(accessToken).catch(() => ({ enabled: false }) as VietqrConfig),
    ])
      .then(([myEnrollments, myPayments, isVnpayAvailable, qrConfig]) => {
        if (!isActive) return
        setEnrollments(myEnrollments)
        setPayments(myPayments)
        setVnpayAvailable(isVnpayAvailable)
        setVietqrConfig(qrConfig)
        if (returnPaymentId.current) {
          const returnedPayment = myPayments.find(
            ({ id, provider }) => id === returnPaymentId.current && provider === 'VNPAY',
          )
          if (!returnedPayment) {
            setNotice('Không tìm thấy giao dịch VNPAY trong tài khoản này.')
          } else if (returnedPayment.status === 'SUCCESS') {
            setNotice('VNPAY đã xác nhận thanh toán học phí.')
          } else if (returnedPayment.status === 'FAILED') {
            setNotice('VNPAY xác nhận giao dịch không thành công. Bạn có thể thử lại.')
          } else {
            setNotice('Đã quay lại từ VNPAY. Trạng thái chỉ được xác nhận sau khi máy chủ nhận IPN hoặc đối soát.')
          }
          returnPaymentId.current = ''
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
              : 'Không thể tải thông tin thanh toán',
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

  async function handleOfflinePayment(
    enrollment: MyEnrollment,
    openVietqr = false,
  ) {
    setBusyEnrollmentId(enrollment.id)
    setError('')
    setNotice('')

    try {
      const payment = await createPayment(accessToken, enrollment.id)
      setPayments((current) => [payment, ...current])
      if (openVietqr && vietqrConfig.enabled) {
        setActiveVietqrPayment(payment)
        setNotice(
          `Đã tạo phiếu học phí và mở mã VietQR (${vietqrConfig.bankName}). Sau khi chuyển khoản, nhân viên trung tâm sẽ đối soát và xác nhận.`,
        )
      } else {
        setNotice('Đã tạo phiếu thanh toán. Vui lòng thanh toán tại trung tâm.')
      }
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể tạo phiếu thanh toán',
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

  async function handleVnpayPayment(enrollmentId: string, bankCode?: VnpayBankCode) {
    setBusyEnrollmentId(enrollmentId)
    setError('')
    setNotice('')
    try {
      const result = await createVnpayPayment(accessToken, enrollmentId, bankCode)
      window.location.assign(result.paymentUrl)
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể khởi tạo thanh toán VNPAY Sandbox',
      )
      setBusyEnrollmentId('')
    }
  }

  async function handleReconcile(paymentId: string) {
    setBusyPaymentId(paymentId)
    setError('')
    setNotice('')
    try {
      await reconcileVnpayPayment(accessToken, paymentId)
      const refreshedPayments = await getMyPayments(accessToken)
      setPayments(refreshedPayments)
      const payment = refreshedPayments.find(({ id }) => id === paymentId)
      setNotice(
        payment?.status === 'SUCCESS'
          ? 'VNPAY đã xác nhận thanh toán học phí.'
          : payment?.status === 'FAILED'
            ? 'VNPAY xác nhận giao dịch không thành công. Bạn có thể thử lại.'
            : 'VNPAY chưa xác nhận trạng thái cuối. Giao dịch vẫn được giữ để tránh thu trùng.',
      )
    } catch (caughtError: unknown) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể đối soát giao dịch VNPAY',
      )
    } finally {
      setBusyPaymentId('')
    }
  }

  const enrollmentById = new Map(
    enrollments.map((enrollment) => [enrollment.id, enrollment]),
  )

  const payableEnrollments = enrollments.filter((enrollment) => {
    const enrollmentPayments = payments.filter(
      (payment) => payment.enrollment.id === enrollment.id,
    )
    const hasOpenOrSuccessfulPayment = enrollmentPayments.some(
      (payment) => payment.status === 'PENDING' || payment.status === 'SUCCESS',
    )
    const breakdown = computeTuitionBreakdown(enrollment, enrollmentPayments)
    if (breakdown && breakdown.remainingAmount <= 0) return false

    return enrollment.status === 'CONFIRMED' && !hasOpenOrSuccessfulPayment
  })

  return (
    <section className="enrollments-panel" aria-labelledby="payments-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">HỌC PHÍ</p>
          <h2 id="payments-title">Thanh toán của tôi</h2>
        </div>
        <span className="enrollment-count">{payments.length}</span>
      </div>

      <p className="enrollments-message">
        {vnpayAvailable && vietqrConfig.enabled
          ? `Có thể thanh toán tại trung tâm, chuyển khoản trực tiếp bằng mã VietQR (${vietqrConfig.bankName}) hoặc mở cổng VNPAY Sandbox. Phiếu chuyển khoản sẽ được nhân viên đối soát xác nhận sau khi tiền về tài khoản.`
          : vnpayAvailable
            ? 'Có thể thanh toán tại trung tâm hoặc mở cổng VNPAY Sandbox (chọn VNPAY-QR hoặc thẻ nội địa NCB ngay trên cổng VNPAY). Chỉ IPN/đối soát từ máy chủ mới xác nhận thanh toán.'
            : vietqrConfig.enabled
              ? `Có thể thanh toán tại trung tâm hoặc chuyển khoản trực tiếp bằng mã VietQR (${vietqrConfig.bankName}). Sau khi chuyển tiền, nhân viên trung tâm sẽ đối soát và xác nhận phiếu.`
              : 'Tạm thời thanh toán tại trung tâm. Sau khi trung tâm nhận tiền, nhân viên sẽ ghi nhận phiếu trên hệ thống.'}
      </p>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      {isLoading ? (
        <p className="enrollments-message">Đang tải thông tin thanh toán…</p>
      ) : (
        <>
          {payableEnrollments.length > 0 && (
            <ul className="enrollment-list">
              {payableEnrollments.map((enrollment) => {
                const breakdown = computeTuitionBreakdown(
                  enrollment,
                  payments.filter((payment) => payment.enrollment.id === enrollment.id),
                )
                return (
                <li className="enrollment-item" key={enrollment.id}>
                  <p className="enrollment-course-code">
                    {enrollment.trainingClass.course.code} ·{' '}
                    {enrollment.trainingClass.code}
                  </p>
                  <h3>{enrollment.trainingClass.course.name}</h3>
                  <p className="enrollment-class">
                    Lớp {enrollment.trainingClass.name}
                  </p>
                  {breakdown && <TuitionBalanceStrip breakdown={breakdown} />}
                  <div className="payment-action-row">
                    <button
                      className="primary-button enroll-button"
                      type="button"
                      disabled={busyEnrollmentId !== '' || busyPaymentId !== ''}
                      onClick={() => handleOfflinePayment(enrollment, false)}
                    >
                      {busyEnrollmentId === enrollment.id
                        ? 'Đang tạo phiếu…'
                        : 'Tạo phiếu thanh toán tại trung tâm'}
                    </button>
                    {vietqrConfig.enabled && (
                      <button
                        className="secondary-button enroll-button"
                        type="button"
                        disabled={busyEnrollmentId !== '' || busyPaymentId !== ''}
                        onClick={() => handleOfflinePayment(enrollment, true)}
                      >
                        {busyEnrollmentId === enrollment.id
                          ? 'Đang tạo mã QR…'
                          : 'Chuyển khoản VietQR'}
                      </button>
                    )}
                    <button
                      className="secondary-button enroll-button"
                      type="button"
                      disabled={!vnpayAvailable || busyEnrollmentId !== '' || busyPaymentId !== ''}
                      title={!vnpayAvailable ? VNPAY_UNAVAILABLE_TOOLTIP : undefined}
                      onClick={() => handleVnpayPayment(enrollment.id)}
                    >
                      {busyEnrollmentId === enrollment.id
                        ? 'Đang kết nối VNPAY…'
                        : 'Thanh toán qua VNPAY Sandbox'}
                    </button>
                  </div>
                </li>
                )
              })}
            </ul>
          )}

          {payments.length > 0 ? (
            <ul className="enrollment-list">
              {payments.map((payment) => {
                const matchedEnrollment = enrollmentById.get(payment.enrollment.id)
                const enrollmentPayments = payments.filter(
                  (item) => item.enrollment.id === payment.enrollment.id,
                )
                const breakdown = computeTuitionBreakdown(
                  matchedEnrollment,
                  enrollmentPayments,
                )
                const canStillPay =
                  breakdown === null || breakdown.remainingAmount > 0
                return (
                <li className="enrollment-item" key={payment.id}>
                  <div className="enrollment-item-heading">
                    <div>
                      <p className="enrollment-course-code">
                        {payment.enrollment.trainingClass.course.code} ·{' '}
                        {payment.enrollment.trainingClass.code}
                      </p>
                      <h3>{payment.enrollment.trainingClass.course.name}</h3>
                    </div>
                    <span
                      className={`status-badge status-${payment.status.toLowerCase()}`}
                    >
                      {payment.status === 'PENDING' && payment.provider === 'VNPAY'
                        ? 'Chờ VNPAY xác nhận'
                        : paymentStatusLabels[payment.status]}
                    </span>
                  </div>
                  <p className="enrollment-class">
                    Lớp {payment.enrollment.trainingClass.name}
                  </p>
                  {breakdown && <TuitionBalanceStrip breakdown={breakdown} />}
                  <p className="enrollment-dates">
                    Số tiền phiếu: {formatAmount(payment.amount, payment.currency)}
                  </p>
                  <p className="enrollment-dates">
                    Tạo ngày: {formatDate(payment.createdAt)}
                  </p>
                  <div className="payment-action-row">
                    {vietqrConfig.enabled &&
                      payment.provider !== 'VNPAY' &&
                      payment.status === 'PENDING' &&
                      canStillPay && (
                        <button
                          className="primary-button enroll-button"
                          type="button"
                          disabled={busyEnrollmentId !== '' || busyPaymentId !== ''}
                          onClick={() => setActiveVietqrPayment(payment)}
                        >
                          Hiện mã VietQR
                        </button>
                      )}
                    {payment.provider !== 'VNPAY' &&
                      payment.status === 'PENDING' &&
                      canStillPay && (
                        <button
                          className="secondary-button enroll-button"
                          type="button"
                          disabled={!vnpayAvailable || busyEnrollmentId !== '' || busyPaymentId !== ''}
                          title={!vnpayAvailable ? VNPAY_UNAVAILABLE_TOOLTIP : undefined}
                          onClick={() => handleVnpayPayment(payment.enrollment.id)}
                        >
                          {busyEnrollmentId === payment.enrollment.id
                            ? 'Đang kết nối VNPAY…'
                            : 'Thanh toán qua VNPAY Sandbox'}
                        </button>
                      )}
                    {vnpayAvailable &&
                      payment.provider === 'VNPAY' &&
                      payment.status === 'PENDING' && (
                        <>
                          <button
                            className="secondary-button enroll-button"
                            type="button"
                            disabled={busyPaymentId !== '' || busyEnrollmentId !== ''}
                            onClick={() => handleReconcile(payment.id)}
                          >
                            {busyPaymentId === payment.id
                              ? 'Đang đối soát…'
                              : 'Kiểm tra trạng thái VNPAY'}
                          </button>
                          {canStillPay &&
                            Date.now() - new Date(payment.createdAt).getTime() >= 15 * 60_000 && (
                              <button
                                className="primary-button enroll-button"
                                type="button"
                                disabled={busyPaymentId !== '' || busyEnrollmentId !== ''}
                                onClick={() => handleVnpayPayment(payment.enrollment.id)}
                              >
                                {busyEnrollmentId === payment.enrollment.id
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
          ) : payableEnrollments.length === 0 ? (
            <p className="enrollments-message">
              Chưa có ghi danh đã xác nhận cần thanh toán.
            </p>
          ) : null}
        </>
      )}

      {vietqrConfig.enabled && activeVietqrPayment && (() => {
        const transferInfo = buildVietqrTransferInfo(activeVietqrPayment)
        const qrUrl = buildVietqrImageUrl(
          vietqrConfig,
          activeVietqrPayment.amount,
          transferInfo,
        )
        const rawAmount = String(Math.max(0, Math.round(Number(activeVietqrPayment.amount) || 0)))
        return (
          <div
            className="vietqr-modal-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setActiveVietqrPayment(null)
              }
            }}
          >
            <div
              className="vietqr-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="vietqr-modal-title"
            >
              <div className="vietqr-modal-header">
                <div>
                  <p className="eyebrow">CHUYỂN KHOẢN VIETQR · NAPAS 247</p>
                  <h3 id="vietqr-modal-title">
                    {activeVietqrPayment.enrollment.trainingClass.course.name}
                  </h3>
                  <p className="vietqr-modal-sub">
                    Lớp {activeVietqrPayment.enrollment.trainingClass.name} ({activeVietqrPayment.enrollment.trainingClass.code})
                  </p>
                </div>
                <button
                  className="secondary-button vietqr-close-button"
                  type="button"
                  onClick={() => setActiveVietqrPayment(null)}
                >
                  Đóng
                </button>
              </div>

              <div className="vietqr-modal-body">
                <div className="vietqr-image-frame">
                  <img
                    src={qrUrl}
                    alt={`Mã VietQR chuyển khoản ${formatAmount(activeVietqrPayment.amount, activeVietqrPayment.currency)} tới ${vietqrConfig.bankName} ${vietqrConfig.accountNumber}`}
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
                        onClick={() => handleCopy('account', vietqrConfig.accountNumber)}
                      >
                        {copiedField === 'account' ? 'Đã chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                  <div className="vietqr-row">
                    <span>Số tiền</span>
                    <div className="vietqr-row-copy">
                      <strong className="vietqr-amount">
                        {formatAmount(activeVietqrPayment.amount, activeVietqrPayment.currency)}
                      </strong>
                      <button
                        className="vietqr-copy-button"
                        type="button"
                        onClick={() => handleCopy('amount', rawAmount)}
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
                        onClick={() => handleCopy('info', transferInfo)}
                      >
                        {copiedField === 'info' ? 'Đã chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                  <p className="vietqr-note">
                    Mở ứng dụng ngân hàng bất kỳ và quét mã QR. Tiền sẽ chuyển trực tiếp qua NAPAS 247 vào tài khoản <strong>{vietqrConfig.bankName} — {vietqrConfig.accountName}</strong>. Sau khi chuyển xong, nhân viên trung tâm đối soát sao kê và xác nhận phiếu học phí.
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
