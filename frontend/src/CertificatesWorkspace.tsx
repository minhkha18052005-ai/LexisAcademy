import { useEffect, useMemo, useState } from 'react'
import {
  getEligibleCertificates,
  getParentCertificates,
  getStudentCertificates,
  issueLearningCertificate,
  type EligibleCertificateEnrollment,
  type LearningCertificate,
} from './learning'

type CertificateRole = 'ADMIN' | 'TRAINING_STAFF' | 'STUDENT' | 'PARENT'

type VerifiedCertificatePayload = {
  valid: boolean
  certificate?: {
    verificationCode: string
    issuedAt: string
    enrollment?: {
      student?: { fullName: string }
      trainingClass?: {
        code: string
        name: string
        course?: { code: string; name: string }
      }
    }
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value))
}

function certificateVerificationUrl(code: string) {
  return `/api/certificates/verify/${encodeURIComponent(code)}`
}

function CertificateDetails({
  certificate,
  onVerify,
}: {
  certificate: LearningCertificate
  onVerify: (code: string) => void
}) {
  return (
    <div className="certificate-details">
      <p><span>Mã xác minh</span><code>{certificate.verificationCode}</code></p>
      <p><span>Ngày cấp</span><strong>{formatDate(certificate.issuedAt)}</strong></p>
      <a
        className="secondary-button"
        href={certificateVerificationUrl(certificate.verificationCode)}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => {
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
            event.preventDefault()
            onVerify(certificate.verificationCode)
          }
        }}
      >
        Xác minh chứng nhận
      </a>
    </div>
  )
}

export default function CertificatesWorkspace({
  accessToken,
  role,
}: {
  accessToken: string
  role: CertificateRole
}) {
  const [eligible, setEligible] = useState<EligibleCertificateEnrollment[]>([])
  const [certificates, setCertificates] = useState<LearningCertificate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyEnrollmentId, setBusyEnrollmentId] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [verifyingCode, setVerifyingCode] = useState('')
  const [verifyLoading, setVerifyLoading] = useState(false)
  const [verifyError, setVerifyError] = useState('')
  const [verifiedData, setVerifiedData] = useState<VerifiedCertificatePayload | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [selectedClassCode, setSelectedClassCode] = useState<string>('ALL')
  const [certStatusFilter, setCertStatusFilter] = useState<'ALL' | 'ELIGIBLE' | 'ISSUED'>('ALL')
  const isStaff = role === 'ADMIN' || role === 'TRAINING_STAFF'

  const staffClassGroups = useMemo(() => {
    const map = new Map<string, { code: string; name: string; total: number; issued: number }>()
    for (const item of eligible) {
      const code = item.trainingClass.code
      const existing = map.get(code)
      if (existing) {
        existing.total += 1
        if (item.certificate) existing.issued += 1
      } else {
        map.set(code, {
          code,
          name: item.trainingClass.name,
          total: 1,
          issued: item.certificate ? 1 : 0,
        })
      }
    }
    return [...map.values()]
  }, [eligible])

  const visibleEligible = useMemo(
    () =>
      eligible.filter((item) => {
        if (selectedClassCode !== 'ALL' && item.trainingClass.code !== selectedClassCode) return false
        if (certStatusFilter === 'ISSUED' && !item.certificate) return false
        if (certStatusFilter === 'ELIGIBLE' && item.certificate) return false
        return true
      }),
    [eligible, selectedClassCode, certStatusFilter],
  )

  useEffect(() => {
    if (!verifyingCode) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setVerifyingCode('')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [verifyingCode])

  useEffect(() => {
    let active = true
    const load = isStaff
      ? getEligibleCertificates(accessToken).then((items) => { if (active) setEligible(items) })
      : role === 'STUDENT'
        ? getStudentCertificates(accessToken).then((items) => { if (active) setCertificates(items) })
        : getParentCertificates(accessToken).then((items) => { if (active) setCertificates(items) })

    load
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải chứng nhận.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [accessToken, isStaff, reloadKey, role])

  async function issue(enrollmentId: string) {
    setBusyEnrollmentId(enrollmentId)
    setError('')
    setNotice('')
    setLoading(true)
    try {
      await issueLearningCertificate(accessToken, enrollmentId)
      setNotice('Đã cấp chứng nhận nội bộ và tạo mã xác minh duy nhất.')
      setReloadKey((value) => value + 1)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể cấp chứng nhận.')
    } finally {
      setBusyEnrollmentId('')
    }
  }

  async function openVerifyModal(code: string) {
    setVerifyingCode(code)
    setVerifyLoading(true)
    setVerifyError('')
    setVerifiedData(null)
    setCopiedCode(false)
    try {
      const response = await fetch(certificateVerificationUrl(code), {
        headers: { Accept: 'application/json' },
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null
        throw new Error(body?.message || 'Không tìm thấy chứng nhận hoặc mã xác minh không hợp lệ.')
      }
      const data = (await response.json()) as VerifiedCertificatePayload
      setVerifiedData(data)
    } catch (caught) {
      setVerifyError(caught instanceof Error ? caught.message : 'Không thể xác minh chứng nhận.')
    } finally {
      setVerifyLoading(false)
    }
  }

  async function copyVerificationCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      setCopiedCode(false)
    }
  }

  const count = isStaff ? eligible.length : certificates.length
  const title = isStaff ? 'Cấp chứng nhận hoàn thành' : role === 'PARENT' ? 'Chứng nhận của con' : 'Chứng nhận của tôi'

  return (
    <section className="enrollments-panel" aria-labelledby="certificates-title">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">HỌC TẬP</p>
          <h2 id="certificates-title">{title}</h2>
        </div>
        <span className="enrollment-count">{count}</span>
      </div>
      <p className="enrollments-message">
        {isStaff
          ? 'Chứng nhận chỉ được cấp cho ghi danh đã xác nhận thuộc lớp có trạng thái hoàn thành. Mỗi ghi danh chỉ có một mã xác minh.'
          : 'Chứng nhận được cấp nội bộ sau khi lớp hoàn thành. Mã có thể được dùng để xác minh thông tin chứng nhận.'}
      </p>
      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
      {loading ? <p className="enrollments-message">Đang tải chứng nhận…</p> : isStaff ? (
        eligible.length === 0 ? <p className="enrollments-message">Chưa có ghi danh đủ điều kiện cấp chứng nhận.</p> : (
          <>
            {staffClassGroups.length > 0 && (
              <div className="v2-subtabs" role="tablist" aria-label="Lọc chứng nhận theo lớp">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedClassCode === 'ALL'}
                  className={`v2-subtab${selectedClassCode === 'ALL' ? ' is-active' : ''}`}
                  onClick={() => setSelectedClassCode('ALL')}
                >
                  Tất cả lớp <span className="v2-subtab-count">{eligible.length}</span>
                </button>
                {staffClassGroups.map((group) => (
                  <button
                    key={group.code}
                    type="button"
                    role="tab"
                    aria-selected={selectedClassCode === group.code}
                    className={`v2-subtab${selectedClassCode === group.code ? ' is-active' : ''}`}
                    onClick={() => setSelectedClassCode(group.code)}
                  >
                    {group.code} <span className="v2-subtab-count">{group.issued}/{group.total}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="v2-subtabs" role="tablist" aria-label="Trạng thái cấp chứng nhận">
              {([
                ['ALL', 'Tất cả'],
                ['ELIGIBLE', 'Chưa cấp'],
                ['ISSUED', 'Đã cấp'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={certStatusFilter === key}
                  className={`v2-subtab${certStatusFilter === key ? ' is-active' : ''}`}
                  onClick={() => setCertStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <ul className="enrollment-list">
              {visibleEligible.map((item) => (
              <li className="enrollment-item" key={item.id}>
                <div className="enrollment-item-heading">
                  <div>
                    <p className="enrollment-course-code">{item.trainingClass.course.code} · {item.trainingClass.code}</p>
                    <h3>{item.trainingClass.name}</h3>
                  </div>
                  <span className="status-badge">{item.certificate ? 'Đã cấp' : 'Đủ điều kiện'}</span>
                </div>
                <p className="enrollment-class">Học viên: {item.student.fullName} · {item.trainingClass.course.name}</p>
                <p className="grade-assessment-meta">Lớp hoàn thành: {formatDate(item.trainingClass.endDate)}</p>
                {item.certificate ? (
                  <CertificateDetails
                    certificate={{
                      id: item.id,
                      verificationCode: item.certificate.verificationCode,
                      issuedAt: item.certificate.issuedAt,
                      enrollment: { trainingClass: item.trainingClass },
                    }}
                    onVerify={(code) => void openVerifyModal(code)}
                  />
                ) : (
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => void issue(item.id)}
                    disabled={busyEnrollmentId === item.id}
                  >
                    {busyEnrollmentId === item.id ? 'Đang cấp…' : 'Cấp chứng nhận'}
                  </button>
                )}
              </li>
            ))}
          </ul>
          </>
        )
      ) : certificates.length === 0 ? (
        <p className="enrollments-message">Chưa có chứng nhận hoàn thành được cấp.</p>
      ) : (
        <ul className="enrollment-list">
          {certificates.map((certificate) => (
            <li className="enrollment-item" key={certificate.id}>
              <div className="enrollment-item-heading">
                <div>
                  <p className="enrollment-course-code">{certificate.enrollment.trainingClass.course.code} · {certificate.enrollment.trainingClass.code}</p>
                  <h3>{certificate.enrollment.trainingClass.name}</h3>
                </div>
                <span className="status-badge">Đã cấp</span>
              </div>
              <p className="enrollment-class">
                {role === 'PARENT' && certificate.enrollment.student ? `Học viên: ${certificate.enrollment.student.fullName} · ` : ''}
                {certificate.enrollment.trainingClass.course.name}
              </p>
              <CertificateDetails
                certificate={certificate}
                onVerify={(code) => void openVerifyModal(code)}
              />
            </li>
          ))}
        </ul>
      )}

      {verifyingCode && (
        <div
          className="vietqr-modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setVerifyingCode('')
          }}
        >
          <div
            className="vietqr-modal certificate-verify-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="certificate-verify-title"
          >
            <div className="vietqr-modal-header">
              <div>
                <p className="eyebrow">XÁC MINH CHỨNG NHẬN · LEXIS ACADEMY</p>
                <h3 id="certificate-verify-title">Kết quả xác thực chứng nhận nội bộ</h3>
              </div>
              <button
                className="secondary-button vietqr-close-button"
                type="button"
                onClick={() => setVerifyingCode('')}
              >
                Đóng
              </button>
            </div>

            {verifyLoading ? (
              <p className="enrollments-message">Đang xác thực mã chứng nhận…</p>
            ) : verifyError ? (
              <p className="enrollments-error" role="alert">{verifyError}</p>
            ) : verifiedData?.valid && verifiedData.certificate ? (
              <div className="certificate-verify-body">
                <div className="certificate-verify-status">
                  <span className="status-badge status-confirmed">✓ Chứng nhận hợp lệ</span>
                  <span className="vietqr-modal-sub">
                    Ngày cấp: {formatDate(verifiedData.certificate.issuedAt)}
                  </span>
                </div>

                <div className="vietqr-details">
                  <div className="vietqr-row">
                    <span>Học viên được cấp</span>
                    <strong>{verifiedData.certificate.enrollment?.student?.fullName ?? '—'}</strong>
                  </div>
                  <div className="vietqr-row">
                    <span>Khóa học</span>
                    <strong>
                      {verifiedData.certificate.enrollment?.trainingClass?.course?.name ?? '—'}
                      {verifiedData.certificate.enrollment?.trainingClass?.course?.code
                        ? ` (${verifiedData.certificate.enrollment.trainingClass.course.code})`
                        : ''}
                    </strong>
                  </div>
                  <div className="vietqr-row">
                    <span>Lớp học</span>
                    <strong>
                      {verifiedData.certificate.enrollment?.trainingClass?.name ?? '—'}
                      {verifiedData.certificate.enrollment?.trainingClass?.code
                        ? ` (${verifiedData.certificate.enrollment.trainingClass.code})`
                        : ''}
                    </strong>
                  </div>
                  <div className="vietqr-row">
                    <span>Mã xác minh</span>
                    <div className="vietqr-row-copy">
                      <strong className="vietqr-mono">{verifiedData.certificate.verificationCode}</strong>
                      <button
                        className="vietqr-copy-button"
                        type="button"
                        onClick={() => void copyVerificationCode(verifiedData.certificate!.verificationCode)}
                      >
                        {copiedCode ? 'Đã chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="payment-action-row">
                  <a
                    className="primary-button"
                    href={certificateVerificationUrl(verifiedData.certificate.verificationCode)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Mở trang chứng nhận để in
                  </a>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  )
}
