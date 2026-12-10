import { useEffect, useState } from 'react'
import {
  getPendingEnrollmentPage,
  type PendingEnrollment,
  type PendingEnrollmentPage,
} from './enrollments'
import {
  getPendingOfflinePaymentsPage,
  type PendingOfflinePayment,
  type PendingOfflinePaymentPage,
} from './payments'
import { getAssignedClassGrades, type TeacherClassGrades } from './grades'
import { getMissingAssessmentTasks, type MissingAssessmentTask } from './actionCenterUtils'
import { getPendingLeaveRequests, type LeaveRequestPage } from './leaveRequestsApi'
import { getAssignedMakeupRequests, getPendingMakeupRequests, type MakeupRequestItem, type MakeupRequestPage } from './makeupRequestsApi'
import type { PortalPage } from './portalFeatures'
import { getPendingClassTransfers, type ClassTransferPage } from './classTransfersApi'

type WorkRole = 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER'
type Props = {
  accessToken: string
  role: WorkRole
  onNavigate: (page: PortalPage) => void
}

type WorkData = {
  enrollments: PendingEnrollmentPage | null
  payments: PendingOfflinePaymentPage | null
  leaveRequests: LeaveRequestPage | null
  makeupRequests: MakeupRequestPage | null
  makeupAttendance: MakeupRequestItem[]
  classTransfers: ClassTransferPage | null
  gradeTasks: MissingAssessmentTask[]
  errors: string[]
}

const emptyData: WorkData = { enrollments: null, payments: null, leaveRequests: null, makeupRequests: null, classTransfers: null, makeupAttendance: [], gradeTasks: [], errors: [] }

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Ngày không hợp lệ'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

function formatAmount(amount: string, currency: string) {
  try {
    return `${new Intl.NumberFormat('vi-VN').format(BigInt(amount))} ${currency}`
  } catch {
    return `${amount} ${currency}`
  }
}

function errorText(value: unknown, fallback: string) {
  return value instanceof Error ? value.message : fallback
}

async function loadWork(accessToken: string, role: WorkRole): Promise<WorkData> {
  if (role === 'TEACHER') {
    const [gradesResult, makeupResult] = await Promise.allSettled([
      getAssignedClassGrades(accessToken),
      getAssignedMakeupRequests(accessToken),
    ])
    const errors: string[] = []
    if (gradesResult.status === 'rejected') errors.push(`Điểm số: ${errorText(gradesResult.reason, 'Không thể tải điểm đánh giá của lớp được phân công.')}`)
    if (makeupResult.status === 'rejected') errors.push(`Học bù: ${errorText(makeupResult.reason, 'Không thể tải lịch điểm danh học bù.')}`)
    return {
      ...emptyData,
      gradeTasks: gradesResult.status === 'fulfilled' ? getMissingAssessmentTasks(gradesResult.value as TeacherClassGrades[]) : [],
      makeupAttendance: makeupResult.status === 'fulfilled' ? makeupResult.value as MakeupRequestItem[] : [],
      errors,
    }
  }

  const [enrollmentResult, paymentResult, leaveResult, makeupResult, transfersResult] = await Promise.allSettled([
    getPendingEnrollmentPage(accessToken, { page: 1, pageSize: 5 }),
    getPendingOfflinePaymentsPage(accessToken, { page: 1, pageSize: 5 }),
    getPendingLeaveRequests(accessToken, 1, 5),
    getPendingMakeupRequests(accessToken, 1, 5),
    getPendingClassTransfers(accessToken, 1, 5),
  ])

  const errors: string[] = []
  if (enrollmentResult.status === 'rejected') {
    errors.push(`Ghi danh: ${errorText(enrollmentResult.reason, 'Không thể tải yêu cầu đang chờ.')}`)
  }
  if (paymentResult.status === 'rejected') {
    errors.push(`Học phí: ${errorText(paymentResult.reason, 'Không thể tải phiếu đang chờ.')}`)
  }
  if (leaveResult.status === 'rejected') {
    errors.push(`Đơn nghỉ: ${errorText(leaveResult.reason, 'Không thể tải đơn nghỉ đang chờ.')}`)
  }
  if (makeupResult.status === 'rejected') {
    errors.push(`Học bù: ${errorText(makeupResult.reason, 'Không thể tải yêu cầu đang chờ.')}`)
  }
  if (transfersResult.status === 'rejected') {
    errors.push(`Chuyển lớp: ${errorText(transfersResult.reason, 'Không thể tải yêu cầu đang chờ.')}`)
  }

  return {
    enrollments: enrollmentResult.status === 'fulfilled' ? enrollmentResult.value : null,
    payments: paymentResult.status === 'fulfilled' ? paymentResult.value : null,
    leaveRequests: leaveResult.status === 'fulfilled' ? leaveResult.value : null,
    makeupRequests: makeupResult.status === 'fulfilled' ? makeupResult.value as MakeupRequestPage : null,
    classTransfers: transfersResult.status === 'fulfilled' ? transfersResult.value : null,
    makeupAttendance: [],
    gradeTasks: [],
    errors,
  }
}

export default function ActionCenter({ accessToken, role, onNavigate }: Props) {
  const [data, setData] = useState<WorkData>(emptyData)
  const [isLoading, setIsLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    void loadWork(accessToken, role).then((result) => {
      if (active) setData(result)
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => { active = false }
  }, [accessToken, role, refreshKey])

  const total = role === 'TEACHER'
    ? data.gradeTasks.reduce((sum, task) => sum + task.missingCount, 0) + data.makeupAttendance.length
    : (data.enrollments?.total ?? 0) + (data.payments?.total ?? 0) + (data.leaveRequests?.total ?? 0) + (data.makeupRequests?.total ?? 0) + (data.classTransfers?.total ?? 0)

  return (
    <section className="enrollments-panel action-center" aria-labelledby="action-center-heading">
      <div className="enrollments-heading">
        <div>
          <p className="eyebrow">VIỆC CẦN XỬ LÝ</p>
          <h2 id="action-center-heading">Trung tâm công việc</h2>
        </div>
        <div className="action-center-heading-actions">
          <span className="enrollment-count" aria-label={`${total} mục cần xử lý`}>{isLoading ? '…' : total}</span>
          <button
            className="secondary-button attendance-export-button"
            type="button"
            onClick={() => setRefreshKey((current) => current + 1)}
            disabled={isLoading}
          >
            {isLoading ? 'Đang tải…' : 'Làm mới'}
          </button>
        </div>
      </div>

      {role === 'TEACHER' && (
        <p className="action-center-note">
          Trung tâm công việc tổng hợp điểm đánh giá còn thiếu và các buổi học bù đã duyệt được phân công. Hệ thống chưa lưu hạn chấm điểm.
        </p>
      )}

      {data.errors.map((error) => <p className="enrollments-error" role="alert" key={error}>{error}</p>)}
      {isLoading && <p className="enrollments-message" role="status">Đang tải công việc…</p>}

      {!isLoading && role !== 'TEACHER' && (
        <div className="action-center-grid">
          <section className="action-center-card" aria-labelledby="pending-enrollment-heading">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">ĐÀO TẠO</p>
                <h3 id="pending-enrollment-heading">Ghi danh chờ xác nhận</h3>
              </div>
              <span className="enrollment-count">{data.enrollments?.total ?? '—'}</span>
            </div>
            {data.enrollments?.items.length ? (
              <ul className="enrollment-list">
                {data.enrollments.items.map((item: PendingEnrollment) => (
                  <li className="enrollment-item" key={item.id}>
                    <p className="enrollment-course-code">{item.trainingClass.code} · {formatDate(item.enrolledAt)}</p>
                    <h4>{item.student.fullName}</h4>
                    <p>{item.trainingClass.course.name} — {item.trainingClass.name}</p>
                  </li>
                ))}
              </ul>
            ) : data.enrollments ? (
              <p className="enrollments-message">Không có yêu cầu ghi danh nào đang chờ.</p>
            ) : (
              <p className="enrollments-message">Không tải được hàng đợi ghi danh.</p>
            )}
            <button className="secondary-button action-center-link" type="button" onClick={() => onNavigate('staff-enrollments')}>
              Mở hàng đợi ghi danh <span aria-hidden="true">→</span>
            </button>
          </section>

          <section className="action-center-card" aria-labelledby="pending-payment-heading">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">HỌC PHÍ</p>
                <h3 id="pending-payment-heading">Phiếu chờ ghi nhận</h3>
              </div>
              <span className="enrollment-count">{data.payments?.total ?? '—'}</span>
            </div>
            {data.payments?.items.length ? (
              <ul className="enrollment-list">
                {data.payments.items.map((item: PendingOfflinePayment) => (
                  <li className="enrollment-item" key={item.id}>
                    <p className="enrollment-course-code">{item.enrollment.trainingClass.code} · {formatDate(item.createdAt)}</p>
                    <h4>{item.enrollment.student.fullName}</h4>
                    <p>{item.enrollment.trainingClass.course.name} — {item.enrollment.trainingClass.name}</p>
                    <strong>{formatAmount(item.amount, item.currency)}</strong>
                  </li>
                ))}
              </ul>
            ) : data.payments ? (
              <p className="enrollments-message">Không có phiếu học phí nào đang chờ.</p>
            ) : (
              <p className="enrollments-message">Không tải được hàng đợi phiếu học phí.</p>
            )}
            <button className="secondary-button action-center-link" type="button" onClick={() => onNavigate('staff-payments')}>
              Mở hàng đợi học phí <span aria-hidden="true">→</span>
            </button>
          </section>

          <section className="action-center-card" aria-labelledby="pending-leave-heading">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">ĐÀO TẠO</p>
                <h3 id="pending-leave-heading">Đơn nghỉ học chờ duyệt</h3>
              </div>
              <span className="enrollment-count">{data.leaveRequests?.total ?? '—'}</span>
            </div>
            {data.leaveRequests?.items.length ? (
              <ul className="enrollment-list">
                {data.leaveRequests.items.map((item) => (
                  <li className="enrollment-item" key={item.id}>
                    <p className="enrollment-course-code">{item.session.trainingClass.code} · {formatDate(item.session.sessionDate)}</p>
                    <h4>{item.enrollment.student.fullName}</h4>
                    <p>{item.session.trainingClass.course.name} — {item.session.trainingClass.name}</p>
                    <p>{item.reason}</p>
                  </li>
                ))}
              </ul>
            ) : data.leaveRequests ? (
              <p className="enrollments-message">Không có đơn nghỉ học nào đang chờ.</p>
            ) : (
              <p className="enrollments-message">Không tải được hàng đợi đơn nghỉ học.</p>
            )}
            <button className="secondary-button action-center-link" type="button" onClick={() => onNavigate('staff-leave-requests')}>
              Mở hàng đợi đơn nghỉ <span aria-hidden="true">→</span>
            </button>
          </section>

          <section className="action-center-card" aria-labelledby="pending-makeup-heading">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">ĐÀO TẠO</p>
                <h3 id="pending-makeup-heading">Yêu cầu học bù chờ duyệt</h3>
              </div>
              <span className="enrollment-count">{data.makeupRequests?.total ?? '—'}</span>
            </div>
            {data.makeupRequests?.items.length ? (
              <ul className="enrollment-list">
                {data.makeupRequests.items.map((item) => (
                  <li className="enrollment-item" key={item.id}>
                    <p className="enrollment-course-code">{item.sourceSession.trainingClass.code} · {formatDate(item.createdAt)}</p>
                    <h4>{item.enrollment.student.fullName}</h4>
                    <p>{item.sourceSession.trainingClass.course.name} — {item.sourceSession.trainingClass.name}</p>
                    <p>Buổi học bù: {item.targetSession.trainingClass.code} · {formatDate(item.targetSession.sessionDate)}</p>
                  </li>
                ))}
              </ul>
            ) : data.makeupRequests ? (
              <p className="enrollments-message">Không có yêu cầu học bù nào đang chờ.</p>
            ) : (
              <p className="enrollments-message">Không tải được hàng đợi yêu cầu học bù.</p>
            )}
            <button className="secondary-button action-center-link" type="button" onClick={() => onNavigate('staff-makeup-requests')}>
              Mở hàng đợi học bù <span aria-hidden="true">→</span>
            </button>
          </section>

          <section className="action-center-card" aria-labelledby="pending-transfer-heading">
            <div className="enrollments-heading">
              <div>
                <p className="eyebrow">ĐÀO TẠO</p>
                <h3 id="pending-transfer-heading">Yêu cầu chuyển lớp</h3>
              </div>
              <span className="enrollment-count">{data.classTransfers?.total ?? '—'}</span>
            </div>
            {data.classTransfers?.items.length ? (
              <ul className="enrollment-list">
                {data.classTransfers.items.map((item) => (
                  <li className="enrollment-item" key={item.id}>
                    <p className="enrollment-course-code">{item.sourceEnrollment.trainingClass.code} → {item.targetClass.code}</p>
                    <h4>{item.sourceEnrollment.student.fullName}</h4>
                    <p>{item.sourceEnrollment.trainingClass.name} → {item.targetClass.name}</p>
                    <p>{item.reason}</p>
                  </li>
                ))}
              </ul>
            ) : data.classTransfers ? (
              <p className="enrollments-message">Không có yêu cầu chuyển lớp nào đang chờ.</p>
            ) : (
              <p className="enrollments-message">Không tải được yêu cầu chuyển lớp.</p>
            )}
            <button className="secondary-button action-center-link" type="button" onClick={() => onNavigate('staff-class-transfers')}>
              Mở hàng đợi chuyển lớp <span aria-hidden="true">→</span>
            </button>
          </section>
        </div>
      )}

      {!isLoading && role === 'TEACHER' && (
        data.gradeTasks.length || data.makeupAttendance.length ? (
          <div className="action-center-grid teacher-action-list">
            {data.makeupAttendance.length > 0 && (
              <article className="action-center-card">
                <div className="enrollments-heading">
                  <div><p className="eyebrow">ĐIỂM DANH</p><h3>Buổi học bù cần điểm danh</h3></div>
                  <span className="enrollment-count">{data.makeupAttendance.length}</span>
                </div>
                <ul className="enrollment-list">
                  {data.makeupAttendance.slice(0, 5).map((item) => (
                    <li className="enrollment-item" key={item.id}>
                      <p className="enrollment-course-code">{item.targetSession.trainingClass.code} · {formatDate(item.targetSession.sessionDate)}</p>
                      <h4>{item.enrollment.student.fullName}</h4>
                      <p>{item.targetSession.trainingClass.name} · {item.targetSession.topic || 'Chưa có nội dung'}</p>
                    </li>
                  ))}
                </ul>
                <button className="secondary-button action-center-link" type="button" onClick={() => onNavigate('teacher-makeup-attendance')}>
                  Mở điểm danh học bù <span aria-hidden="true">→</span>
                </button>
              </article>
            )}
            {data.gradeTasks.map((task) => (
              <article className="action-center-card" key={task.assessmentId}>
                <div className="enrollments-heading">
                  <div>
                    <p className="enrollment-course-code">{task.classCode} · {task.className}</p>
                    <h3>{task.assessmentTitle}</h3>
                  </div>
                  <span className="enrollment-count">{task.missingCount}</span>
                </div>
                <p>Chưa có điểm cho: {task.missingStudentNames.slice(0, 3).join(', ')}{task.missingStudentNames.length > 3 ? ` và ${task.missingStudentNames.length - 3} học viên khác` : ''}.</p>
                <button className="secondary-button action-center-link" type="button" onClick={() => onNavigate('teacher-grades')}>
                  Mở kết quả học tập <span aria-hidden="true">→</span>
                </button>
              </article>
            ))}
          </div>
        ) : data.errors.length === 0 ? (
          <p className="enrollments-message">Hiện không có điểm đánh giá còn thiếu hoặc buổi học bù cần điểm danh.</p>
        ) : null
      )}
    </section>
  )
}
