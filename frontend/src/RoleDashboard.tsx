import { useEffect, useState } from 'react'
import { getAdminAuditLogs, getAdminOverview, type AdminAuditLog, type AdminOverview } from './admin'
import {
  ActivityTimeline,
  CapacityBar,
  DonutChart,
  FunnelChart,
  HorizontalBarChart,
  ProgressRing,
  StackedBarChart,
  UserAvatar,
} from './components/ui/Charts'
import { getMyEnrollments, getPendingEnrollmentPage, type MyEnrollment, type PendingEnrollment } from './enrollments'
import { getStudentLearning, getTeacherLearning, type LearnerClass, type TeacherLearningClass } from './learning'
import { getMyChildren, type ParentChild } from './parents'
import { getMyPayments, getPendingOfflinePaymentsPage, type StudentPayment } from './payments'
import { getAdmissionsReport, getTuitionBalancesReport, type AdmissionsReport, type TuitionBalanceItem } from './reports'
import { getAssignedTeachingClasses, getManagedTrainingClassPage, type ManagedTrainingClass, type TeachingClass } from './trainingClasses'
import type { PortalPage } from './portalFeatures'

const roleBreakdownLabels: Record<string, string> = {
  STUDENT: 'Học viên',
  TEACHER: 'Giáo viên',
  PARENT: 'Phụ huynh',
  TRAINING_STAFF: 'Nhân viên đào tạo',
  ADMIN: 'Quản trị viên',
}

const admissionStageLabels: Record<string, string> = {
  NEW: 'Mới tiếp nhận',
  CONTACTED: 'Đang tư vấn',
  TRIAL_SCHEDULED: 'Hẹn học thử',
  TRIAL_COMPLETED: 'Đã học thử',
  PLACEMENT_ASSESSED: 'Đánh giá đầu vào',
  ENROLLMENT_PENDING: 'Chờ ghi danh',
  ENROLLED: 'Đã ghi danh',
}

const classStatusLabels: Record<string, string> = {
  PLANNED: 'Dự kiến',
  OPEN: 'Đang mở đăng ký',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
}

type RoleDashboardProps = {
  accessToken: string
  role: string
  onNavigate: (page: PortalPage) => void
}

type KpiCard = {
  label: string
  value: string
  meta: string
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
  actionPage?: PortalPage
  actionLabel?: string
}

const weekdayLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

function formatVnd(amount: number) {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount)} ₫`
}

function formatShortTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatSchedule(weekday: number | null, startTime: string | null, endTime: string | null) {
  if (weekday === null || !startTime || !endTime) return 'Chưa xếp lịch'
  return `${weekdayLabels[weekday] ?? `Thứ ${weekday}`} · ${startTime}–${endTime}`
}

export default function RoleDashboard({ accessToken, role, onNavigate }: RoleDashboardProps) {
  const [loading, setLoading] = useState(true)
  const [kpis, setKpis] = useState<KpiCard[]>([])
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null)
  const [adminDueBalances, setAdminDueBalances] = useState<TuitionBalanceItem[]>([])
  const [tuitionTotals, setTuitionTotals] = useState({ paid: 0, pending: 0, outstanding: 0 })
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLog[]>([])
  const [staffPendingEnrollments, setStaffPendingEnrollments] = useState<PendingEnrollment[]>([])
  const [staffRecentClasses, setStaffRecentClasses] = useState<ManagedTrainingClass[]>([])
  const [staffAdmissions, setStaffAdmissions] = useState<AdmissionsReport | null>(null)
  const [teacherClasses, setTeacherClasses] = useState<TeachingClass[]>([])
  const [studentClasses, setStudentClasses] = useState<MyEnrollment[]>([])
  const [studentLearning, setStudentLearning] = useState<LearnerClass[]>([])
  const [parentChildren, setParentChildren] = useState<ParentChild[]>([])
  const [selectedParentChildId, setSelectedParentChildId] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      if (role === 'ADMIN') {
        const [overviewRes, balancesRes, logsRes] = await Promise.allSettled([
          getAdminOverview(accessToken),
          getTuitionBalancesReport(accessToken, { page: 1, pageSize: 100 }),
          getAdminAuditLogs(accessToken),
        ])
        if (!active) return
        const nextKpis: KpiCard[] = []
        if (overviewRes.status === 'fulfilled') {
          const ov = overviewRes.value
          setAdminOverview(ov)
          const students = ov.accounts.byRole.find((r) => r.role === 'STUDENT')?.total ?? 0
          const teachers = ov.accounts.byRole.find((r) => r.role === 'TEACHER')?.total ?? 0
          const pendingTotal = ov.operations.pendingEnrollments + ov.operations.pendingPayments
          nextKpis.push(
            {
              label: 'Tài khoản hoạt động',
              value: String(ov.accounts.active),
              meta: `${students} học viên · ${teachers} giáo viên`,
              tone: 'primary',
              actionPage: 'admin-accounts',
              actionLabel: 'Quản lý tài khoản',
            },
            {
              label: 'Lớp đang mở / diễn ra',
              value: String(ov.classes.open + ov.classes.inProgress),
              meta: `${ov.classes.total} tổng lớp · ${ov.activeCourses} khóa học`,
              actionPage: 'staff-classes',
              actionLabel: 'Xem lớp học',
            },
            {
              label: 'Việc chờ phê duyệt',
              value: String(pendingTotal),
              meta: `${ov.operations.pendingEnrollments} ghi danh · ${ov.operations.pendingPayments} phiếu thu`,
              tone: pendingTotal > 0 ? 'warning' : 'success',
              actionPage: 'action-center',
              actionLabel: 'Trung tâm việc',
            },
          )
        }
        if (balancesRes.status === 'fulfilled') {
          const items = balancesRes.value.items
          const dueItems = items.filter((item) => Number(item.outstandingAmount ?? 0) > 0)
          setAdminDueBalances(dueItems.slice(0, 5))
          const paid = items.reduce((sum, i) => sum + Number(i.paidAmount ?? 0), 0)
          const pending = items.reduce((sum, i) => sum + Number(i.pendingAmount ?? 0), 0)
          const outstanding = items.reduce((sum, i) => sum + Number(i.outstandingAmount ?? 0), 0)
          setTuitionTotals({ paid, pending, outstanding })
          nextKpis.push({
            label: 'Công nợ đang theo dõi',
            value: formatVnd(outstanding),
            meta: `${dueItems.length} ghi danh còn phải thu`,
            tone: dueItems.length > 0 ? 'danger' : 'success',
            actionPage: 'staff-tuition-balances',
            actionLabel: 'Đối chiếu công nợ',
          })
        }
        if (logsRes.status === 'fulfilled') {
          setAdminAuditLogs(logsRes.value.slice(0, 6))
        }
        setKpis(nextKpis)
        return
      }

      if (role === 'TRAINING_STAFF') {
        const todayIso = new Date().toISOString().slice(0, 10)
        const ninetyDaysAgoIso = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10)
        const [enrollRes, payRes, classRes, balancesRes, admRes] = await Promise.allSettled([
          getPendingEnrollmentPage(accessToken, { page: 1, pageSize: 5 }),
          getPendingOfflinePaymentsPage(accessToken, { page: 1, pageSize: 1 }),
          getManagedTrainingClassPage(accessToken, { page: 1, pageSize: 50 }),
          getTuitionBalancesReport(accessToken, { page: 1, pageSize: 50 }),
          getAdmissionsReport(accessToken, ninetyDaysAgoIso, todayIso),
        ])
        if (!active) return
        const nextKpis: KpiCard[] = []
        if (enrollRes.status === 'fulfilled') {
          const count = enrollRes.value.total
          setStaffPendingEnrollments(enrollRes.value.items.slice(0, 5))
          nextKpis.push({
            label: 'Ghi danh chờ duyệt',
            value: String(count),
            meta: count > 0 ? 'Cần xác nhận xếp lớp' : 'Không tồn đọng',
            tone: count > 0 ? 'warning' : 'success',
            actionPage: 'staff-enrollments',
            actionLabel: 'Duyệt ghi danh',
          })
        }
        if (payRes.status === 'fulfilled') {
          const count = payRes.value.total
          nextKpis.push({
            label: 'Phiếu thu chờ ghi nhận',
            value: String(count),
            meta: count > 0 ? 'Phiếu ngoại tuyến' : 'Đã ghi nhận đủ',
            tone: count > 0 ? 'warning' : 'success',
            actionPage: 'staff-payments',
            actionLabel: 'Thu học phí',
          })
        }
        if (classRes.status === 'fulfilled') {
          const allClasses = classRes.value.items
          const activeOrOpenCount = allClasses.filter(
            (c) => c.status === 'OPEN' || c.status === 'IN_PROGRESS',
          ).length
          const completedCount = Math.max(0, classRes.value.total - activeOrOpenCount)
          setStaffRecentClasses(allClasses.slice(0, 6))
          nextKpis.push({
            label: 'Lớp đang mở & đào tạo',
            value: String(activeOrOpenCount),
            meta: completedCount > 0
              ? `Tổng ${classRes.value.total} lớp (${completedCount} đã hoàn thành)`
              : 'Lịch học, phòng & phân công',
            tone: 'primary',
            actionPage: 'staff-classes',
            actionLabel: 'Điều phối lớp',
          })
        }
        if (balancesRes.status === 'fulfilled') {
          const items = balancesRes.value.items
          const paid = items.reduce((sum, i) => sum + Number(i.paidAmount ?? 0), 0)
          const pending = items.reduce((sum, i) => sum + Number(i.pendingAmount ?? 0), 0)
          const outstanding = items.reduce((sum, i) => sum + Number(i.outstandingAmount ?? 0), 0)
          setTuitionTotals({ paid, pending, outstanding })
          const dueCount = items.filter((i) => Number(i.outstandingAmount ?? 0) > 0).length
          nextKpis.push({
            label: 'Hồ sơ còn công nợ',
            value: String(dueCount),
            meta: `Trên ${balancesRes.value.total} ghi danh hiệu lực`,
            tone: dueCount > 0 ? 'danger' : 'success',
            actionPage: 'staff-tuition-balances',
            actionLabel: 'Xem công nợ',
          })
        }
        if (admRes.status === 'fulfilled') {
          setStaffAdmissions(admRes.value)
        }
        setKpis(nextKpis)
        return
      }

      if (role === 'TEACHER') {
        const [classesRes, learningRes] = await Promise.allSettled([
          getAssignedTeachingClasses(accessToken),
          getTeacherLearning(accessToken),
        ])
        if (!active) return
        const assigned: TeachingClass[] = classesRes.status === 'fulfilled' ? classesRes.value : []
        const lms: TeacherLearningClass[] = learningRes.status === 'fulfilled' ? learningRes.value : []
        setTeacherClasses(assigned.slice(0, 6))
        const totalStudents = assigned.reduce((sum, c) => sum + c.enrollments.length, 0)
        const activeCount = assigned.filter((c) => c.status === 'IN_PROGRESS' || c.status === 'OPEN').length
        const totalAssignments = lms.reduce((sum, c) => sum + (c.assignments?.length ?? 0), 0)
        const totalQuizzes = lms.reduce((sum, c) => sum + (c.quizzes?.length ?? 0), 0)
        const totalMaterials = lms.reduce((sum, c) => sum + (c.materials?.length ?? 0), 0)
        if (classesRes.status === 'fulfilled' || learningRes.status === 'fulfilled') {
          setKpis([
            {
              label: 'Lớp phụ trách',
              value: String(assigned.length),
              meta: `${activeCount} lớp đang mở / diễn ra`,
              tone: 'primary',
              actionPage: 'teacher-classes',
              actionLabel: 'Danh sách lớp',
            },
            {
              label: 'Tổng học viên',
              value: String(totalStudents),
              meta: 'Học viên đã xác nhận',
              actionPage: 'teacher-attendance',
              actionLabel: 'Điểm danh',
            },
            {
              label: 'Học liệu đã đăng',
              value: String(totalMaterials),
              meta: 'Tài liệu & giáo án',
              actionPage: 'teacher-learning',
              actionLabel: 'Mở LMS',
            },
            {
              label: 'Bài tập & Kiểm tra',
              value: String(totalAssignments + totalQuizzes),
              meta: `${totalAssignments} bài tập · ${totalQuizzes} trắc nghiệm`,
              tone: 'success',
              actionPage: 'teacher-grades',
              actionLabel: 'Chấm điểm',
            },
          ])
        }
        return
      }

      if (role === 'STUDENT') {
        const [enrollRes, learnRes, payRes] = await Promise.allSettled([
          getMyEnrollments(accessToken),
          getStudentLearning(accessToken),
          getMyPayments(accessToken),
        ])
        if (!active) return
        const myEnrollments: MyEnrollment[] = enrollRes.status === 'fulfilled' ? enrollRes.value : []
        const learningClasses: LearnerClass[] = learnRes.status === 'fulfilled' ? learnRes.value : []
        const myPayments: StudentPayment[] = payRes.status === 'fulfilled' ? payRes.value : []
        const activeEnrollments = myEnrollments.filter((e) => e.status === 'CONFIRMED' || e.status === 'COMPLETED')
        setStudentClasses(activeEnrollments.slice(0, 4))
        setStudentLearning(learningClasses)

        const marked = learningClasses.reduce((s, c) => s + c.progress.attendance.markedSessions, 0)
        const attended = learningClasses.reduce((s, c) => s + c.progress.attendance.attendedSessions, 0)
        const attendanceRate = marked > 0 ? `${Math.round((attended / marked) * 100)}%` : '—'
        const pubWork = learningClasses.reduce((s, c) => s + c.progress.assignments.publishedCount + c.progress.quizzes.publishedCount, 0)
        const subWork = learningClasses.reduce((s, c) => s + c.progress.assignments.submittedCount + c.progress.quizzes.submittedCount, 0)
        const unpaidConfirmed = myEnrollments.filter(
          (e) => e.status === 'CONFIRMED' && !myPayments.some((p) => p.enrollment.id === e.id && p.status === 'SUCCESS'),
        ).length

        if (enrollRes.status === 'fulfilled' || learnRes.status === 'fulfilled' || payRes.status === 'fulfilled') {
          setKpis([
            {
              label: 'Lớp của tôi',
              value: String(activeEnrollments.length),
              meta: `${myEnrollments.filter((e) => e.status === 'PENDING' || e.status === 'WAITLISTED').length} yêu cầu chờ`,
              tone: 'primary',
              actionPage: 'student-enrollments',
              actionLabel: 'Xem ghi danh',
            },
            {
              label: 'Chuyên cần',
              value: attendanceRate,
              meta: marked > 0 ? `${attended}/${marked} buổi điểm danh` : 'Chưa có dữ liệu',
              tone: marked > 0 && attended / marked < 0.8 ? 'warning' : 'success',
              actionPage: 'student-attendance',
              actionLabel: 'Chuyên cần',
            },
            {
              label: 'Bài tập & Kiểm tra',
              value: `${subWork}/${pubWork}`,
              meta: 'Đã nộp / đã công bố',
              actionPage: 'student-learning',
              actionLabel: 'Vào học',
            },
            {
              label: 'Học phí cần đóng',
              value: String(unpaidConfirmed),
              meta: unpaidConfirmed > 0 ? 'Chờ thanh toán' : 'Đã hoàn tất',
              tone: unpaidConfirmed > 0 ? 'warning' : 'success',
              actionPage: 'student-payments',
              actionLabel: 'Học phí',
            },
          ])
        }
        return
      }

      if (role === 'PARENT') {
        const childrenRes = await Promise.allSettled([getMyChildren(accessToken)])
        if (!active) return
        if (childrenRes[0].status === 'fulfilled') {
          const children = childrenRes[0].value
          setParentChildren(children)
          const allEnrollments = children.flatMap((c) => c.enrollments)
          const activeClasses = allEnrollments.filter((e) => e.status === 'CONFIRMED' || e.status === 'COMPLETED').length
          const absentCount = allEnrollments.reduce(
            (s, e) => s + e.attendanceRecords.filter((r) => r.status === 'ABSENT').length,
            0,
          )
          const pendingPay = allEnrollments.reduce(
            (s, e) => s + e.payments.filter((p) => p.status === 'PENDING').length,
            0,
          )
          setKpis([
            {
              label: 'Con được liên kết',
              value: String(children.length),
              meta: 'Hồ sơ gia đình',
              tone: 'primary',
              actionPage: 'parent-overview',
              actionLabel: 'Tổng quan',
            },
            {
              label: 'Lớp đang theo học',
              value: String(activeClasses),
              meta: 'Đã xác nhận & hoàn thành',
              actionPage: 'parent-enrollments',
              actionLabel: 'Lộ trình',
            },
            {
              label: 'Số buổi vắng',
              value: String(absentCount),
              meta: absentCount > 0 ? 'Cần xem lịch học bù' : 'Chuyên cần tốt',
              tone: absentCount > 0 ? 'warning' : 'success',
              actionPage: 'parent-attendance',
              actionLabel: 'Chuyên cần',
            },
            {
              label: 'Phiếu học phí chờ',
              value: String(pendingPay),
              meta: pendingPay > 0 ? 'Chờ xác nhận' : 'Không tồn đọng',
              tone: pendingPay > 0 ? 'warning' : 'success',
              actionPage: 'parent-payments',
              actionLabel: 'Học phí',
            },
          ])
        }
      }
    }

    load().finally(() => {
      if (active) setLoading(false)
    })

    return () => {
      active = false
    }
  }, [accessToken, role])

  if (!loading && kpis.length === 0 && teacherClasses.length === 0 && studentClasses.length === 0 && parentChildren.length === 0) {
    return null
  }

  return (
    <section className="role-dashboard-overview" aria-label="Tổng quan theo vai trò">
      {loading && kpis.length === 0 ? (
        <div className="kpi-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div className="kpi-card kpi-skeleton" key={idx}>
              <span className="skeleton-line short" />
              <span className="skeleton-line tall" />
              <span className="skeleton-line medium" />
            </div>
          ))}
        </div>
      ) : kpis.length > 0 ? (
        <div className="kpi-grid">
          {kpis.map((kpi) => (
            <article className={`kpi-card kpi-tone-${kpi.tone ?? 'default'}`} key={kpi.label}>
              <p className="kpi-label">{kpi.label}</p>
              <p className="kpi-value">{kpi.value}</p>
              <p className="kpi-meta">{kpi.meta}</p>
              {kpi.actionPage && kpi.actionLabel && (
                <a
                  className="kpi-action"
                  href={`#${kpi.actionPage}`}
                  onClick={(event) => {
                    event.preventDefault()
                    onNavigate(kpi.actionPage!)
                  }}
                >
                  {kpi.actionLabel} <span aria-hidden="true">→</span>
                </a>
              )}
            </article>
          ))}
        </div>
      ) : null}

      {/* ADMIN VISUAL ANALYTICS */}
      {role === 'ADMIN' && adminOverview && (
        <>
          <div className="v2-chart-panel-grid">
            <section className="v2-chart-panel" aria-label="Phân bố trạng thái lớp học">
              <div className="v2-chart-panel-head">
                <h3>Phân bố trạng thái lớp học</h3>
                <a className="text-link-action" href="#staff-classes" onClick={(e) => { e.preventDefault(); onNavigate('staff-classes') }}>
                  Chi tiết →
                </a>
              </div>
              <DonutChart
                centerLabel="Lớp"
                slices={[
                  { id: 'inProgress', label: 'Đang học', value: adminOverview.classes.inProgress, tone: 'primary', onClick: () => onNavigate('staff-classes') },
                  { id: 'open', label: 'Đang mở đăng ký', value: adminOverview.classes.open, tone: 'success', onClick: () => onNavigate('staff-classes') },
                  { id: 'planned', label: 'Dự kiến', value: adminOverview.classes.planned, tone: 'warning', onClick: () => onNavigate('staff-classes') },
                  { id: 'completed', label: 'Hoàn thành', value: adminOverview.classes.completed, tone: 'violet', onClick: () => onNavigate('staff-classes') },
                  { id: 'cancelled', label: 'Đã hủy', value: adminOverview.classes.cancelled, tone: 'neutral', onClick: () => onNavigate('staff-classes') },
                ]}
              />
            </section>

            <section className="v2-chart-panel" aria-label="Cơ cấu tài khoản theo vai trò">
              <div className="v2-chart-panel-head">
                <h3>Cơ cấu tài khoản theo vai trò</h3>
                <a className="text-link-action" href="#admin-accounts" onClick={(e) => { e.preventDefault(); onNavigate('admin-accounts') }}>
                  Quản lý →
                </a>
              </div>
              <HorizontalBarChart
                items={[...adminOverview.accounts.byRole]
                  .sort((a, b) => b.total - a.total)
                  .map((item) => ({
                    id: item.role,
                    label: roleBreakdownLabels[item.role] ?? item.role,
                    sublabel: `${item.active} hoạt động`,
                    value: item.total,
                    tone: item.role === 'STUDENT' ? 'primary' : item.role === 'TEACHER' ? 'success' : item.role === 'PARENT' ? 'violet' : 'warning',
                    onClick: () => onNavigate('admin-accounts'),
                  }))}
              />
            </section>
          </div>

          <div className="v2-chart-panel-grid">
            <section className="v2-chart-panel" aria-label="Tình hình học phí và công nợ">
              <div className="v2-chart-panel-head">
                <h3>Tình hình học phí</h3>
                <a className="text-link-action" href="#staff-tuition-balances" onClick={(e) => { e.preventDefault(); onNavigate('staff-tuition-balances') }}>
                  Đối chiếu →
                </a>
              </div>
              <StackedBarChart
                emptyText="Chưa có dữ liệu công nợ học phí."
                onSegmentClick={() => onNavigate('staff-tuition-balances')}
                segments={[
                  { id: 'paid', label: 'Đã thu', value: tuitionTotals.paid, displayValue: formatVnd(tuitionTotals.paid), tone: 'success' },
                  { id: 'pending', label: 'Phiếu chờ', value: tuitionTotals.pending, displayValue: formatVnd(tuitionTotals.pending), tone: 'warning' },
                  { id: 'outstanding', label: 'Còn phải thu', value: tuitionTotals.outstanding, displayValue: formatVnd(tuitionTotals.outstanding), tone: 'danger' },
                ]}
              />
              {adminDueBalances.length > 0 && (
                <div className="v2-ops-rows" style={{ marginTop: 14 }}>
                  {adminDueBalances.slice(0, 3).map((item) => (
                    <div className="v2-ops-row" key={item.enrollmentId}>
                      <div className="v2-cell-media">
                        <UserAvatar name={item.student.fullName} size="sm" />
                        <div className="v2-ops-row-main">
                          <strong>{item.student.fullName}</strong>
                          <span>{item.trainingClass.code}</span>
                        </div>
                      </div>
                      <span className="v2-ops-amount">{formatVnd(Number(item.outstandingAmount ?? 0))}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="v2-chart-panel" aria-label="Hoạt động hệ thống gần đây">
              <div className="v2-chart-panel-head">
                <h3>Hoạt động gần đây</h3>
                <a className="text-link-action" href="#admin-audit-logs" onClick={(e) => { e.preventDefault(); onNavigate('admin-audit-logs') }}>
                  Nhật ký →
                </a>
              </div>
              <ActivityTimeline
                items={adminAuditLogs.map((log) => ({
                  id: log.id,
                  title: `${log.httpMethod} ${log.route}`,
                  meta: log.actor?.fullName ?? 'Hệ thống',
                  time: formatShortTime(log.createdAt),
                  badge: `HTTP ${log.statusCode}`,
                  tone: log.statusCode >= 400 ? 'danger' : log.httpMethod === 'POST' ? 'success' : 'primary',
                  onClick: () => onNavigate('admin-audit-logs'),
                }))}
              />
            </section>
          </div>
        </>
      )}

      {/* TRAINING_STAFF VISUAL ANALYTICS */}
      {role === 'TRAINING_STAFF' && (
        <>
          <div className="v2-chart-panel-grid">
            <section className="v2-chart-panel" aria-label="Phễu tuyển sinh">
              <div className="v2-chart-panel-head">
                <h3>Phễu tuyển sinh</h3>
                <a className="text-link-action" href="#staff-admission-reports" onClick={(e) => { e.preventDefault(); onNavigate('staff-admission-reports') }}>
                  Báo cáo →
                </a>
              </div>
              <FunnelChart
                emptyText="Chưa có hồ sơ tuyển sinh trong kỳ."
                stages={(staffAdmissions?.statuses ?? [])
                  .filter((s) => s.status !== 'LOST')
                  .map((s) => ({
                    id: s.status,
                    label: admissionStageLabels[s.status] ?? s.status,
                    count: s.count,
                    tone: s.status === 'ENROLLED' ? 'success' : s.status === 'ENROLLMENT_PENDING' ? 'warning' : 'primary',
                    onClick: () => onNavigate('staff-admissions'),
                  }))}
              />
            </section>

            <section className="v2-chart-panel" aria-label="Tiến độ thu học phí">
              <div className="v2-chart-panel-head">
                <h3>Tiến độ thu học phí</h3>
                <a className="text-link-action" href="#staff-payments" onClick={(e) => { e.preventDefault(); onNavigate('staff-payments') }}>
                  Thu học phí →
                </a>
              </div>
              <StackedBarChart
                emptyText="Chưa có dữ liệu học phí."
                onSegmentClick={() => onNavigate('staff-tuition-balances')}
                segments={[
                  { id: 'paid', label: 'Đã thu', value: tuitionTotals.paid, displayValue: formatVnd(tuitionTotals.paid), tone: 'success' },
                  { id: 'pending', label: 'Phiếu chờ', value: tuitionTotals.pending, displayValue: formatVnd(tuitionTotals.pending), tone: 'warning' },
                  { id: 'outstanding', label: 'Còn phải thu', value: tuitionTotals.outstanding, displayValue: formatVnd(tuitionTotals.outstanding), tone: 'danger' },
                ]}
              />
              {staffPendingEnrollments.length > 0 && (
                <div className="v2-ops-rows" style={{ marginTop: 14 }}>
                  {staffPendingEnrollments.slice(0, 3).map((item) => (
                    <div className="v2-ops-row" key={item.id}>
                      <div className="v2-cell-media">
                        <UserAvatar name={item.student.fullName} size="sm" />
                        <div className="v2-ops-row-main">
                          <strong>{item.student.fullName}</strong>
                          <span>{item.trainingClass.code}</span>
                        </div>
                      </div>
                      <span className="status-badge">Chờ duyệt</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {staffRecentClasses.length > 0 && (
            <section className="v2-chart-panel" aria-label="Công suất lớp đào tạo">
              <div className="v2-chart-panel-head">
                <h3>Sĩ số các lớp đào tạo gần nhất</h3>
                <a className="text-link-action" href="#staff-classes" onClick={(e) => { e.preventDefault(); onNavigate('staff-classes') }}>
                  Điều phối lớp →
                </a>
              </div>
              <div className="v2-hbar-list">
                {staffRecentClasses.map((cls) => {
                  const enrolled = typeof cls.availableSeats === 'number'
                    ? Math.max(0, cls.capacity - cls.availableSeats)
                    : 0
                  return typeof cls.availableSeats === 'number' ? (
                    <CapacityBar
                      key={cls.id}
                      label={`${cls.code} · ${cls.name}`}
                      current={enrolled}
                      max={cls.capacity}
                      unit="HV"
                    />
                  ) : (
                    <div className="v2-ops-row" key={cls.id}>
                      <div className="v2-ops-row-main">
                        <strong>{cls.code} · {cls.name}</strong>
                        <span>{cls.course.name} · Sĩ số tối đa {cls.capacity} HV</span>
                      </div>
                      <span className="status-badge">{classStatusLabels[cls.status] ?? cls.status}</span>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* TEACHER TEACHING WORKSPACE */}
      {role === 'TEACHER' && teacherClasses.length > 0 && (
        <div className="dashboard-live-panel">
          <div className="dashboard-live-panel-header">
            <h3>Lớp giảng dạy của tôi</h3>
            <a className="text-link-action" href="#teacher-classes" onClick={(e) => { e.preventDefault(); onNavigate('teacher-classes') }}>
              Tất cả lớp →
            </a>
          </div>
          <div className="v2-ring-grid">
            {teacherClasses.map((cls) => {
              const fillPct = cls.capacity > 0 ? Math.round((cls.enrollments.length / cls.capacity) * 100) : null
              return (
                <div className="v2-chart-panel" key={cls.id}>
                  <ProgressRing
                    percent={fillPct}
                    label={cls.name}
                    sublabel={`${cls.code} · ${cls.enrollments.length}/${cls.capacity} HV · ${formatSchedule(cls.weekday, cls.startTime, cls.endTime)}`}
                    size={64}
                    tone={fillPct !== null && fillPct >= 90 ? 'warning' : 'primary'}
                  />
                  <div className="live-row-actions" style={{ marginTop: 10 }}>
                    <a className="mini-action-link" href="#teacher-attendance" onClick={(e) => { e.preventDefault(); onNavigate('teacher-attendance') }}>Điểm danh</a>
                    <a className="mini-action-link" href="#teacher-learning" onClick={(e) => { e.preventDefault(); onNavigate('teacher-learning') }}>Học liệu</a>
                    <a className="mini-action-link" href="#teacher-grades" onClick={(e) => { e.preventDefault(); onNavigate('teacher-grades') }}>Nhập điểm</a>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* STUDENT VISUAL LMS DASHBOARD */}
      {role === 'STUDENT' && (
        <>
          {(() => {
            const marked = studentLearning.reduce((s, c) => s + c.progress.attendance.markedSessions, 0)
            const attended = studentLearning.reduce((s, c) => s + c.progress.attendance.attendedSessions, 0)
            const pubWork = studentLearning.reduce((s, c) => s + c.progress.assignments.publishedCount + c.progress.quizzes.publishedCount, 0)
            const subWork = studentLearning.reduce((s, c) => s + c.progress.assignments.submittedCount + c.progress.quizzes.submittedCount, 0)
            const attPct = marked > 0 ? Math.round((attended / marked) * 100) : null
            const workPct = pubWork > 0 ? Math.round((subWork / pubWork) * 100) : null
            return (
              <div className="v2-ring-grid">
                <ProgressRing
                  percent={attPct}
                  label="Tỷ lệ chuyên cần"
                  sublabel={marked > 0 ? `${attended}/${marked} buổi đã điểm danh` : 'Chưa có dữ liệu điểm danh'}
                  tone={attPct !== null && attPct < 80 ? 'warning' : 'success'}
                  onClick={() => onNavigate('student-attendance')}
                />
                <ProgressRing
                  percent={workPct}
                  label="Hoàn thành bài tập & kiểm tra"
                  sublabel={pubWork > 0 ? `${subWork}/${pubWork} bài đã nộp` : 'Chưa có bài được giao'}
                  tone="primary"
                  onClick={() => onNavigate('student-learning')}
                />
              </div>
            )
          })()}

          {studentClasses.length > 0 && (
            <div className="dashboard-live-panel">
              <div className="dashboard-live-panel-header">
                <h3>Khóa học đang tham gia</h3>
                <a className="text-link-action" href="#student-learning" onClick={(e) => { e.preventDefault(); onNavigate('student-learning') }}>
                  Không gian LMS →
                </a>
              </div>
              <div className="v2-student-dash-grid">
                {studentClasses.map((enr) => {
                  const lmsMatch = studentLearning.find((l) => l.enrollmentId === enr.id)
                  const pub = lmsMatch ? lmsMatch.progress.assignments.publishedCount + lmsMatch.progress.quizzes.publishedCount : 0
                  const sub = lmsMatch ? lmsMatch.progress.assignments.submittedCount + lmsMatch.progress.quizzes.submittedCount : 0
                  return (
                    <article className="v2-student-dash-card" key={enr.id}>
                      <div className="v2-student-dash-body">
                        <span className="code-pill">{enr.trainingClass.code}</span>
                        <h4>{enr.trainingClass.course.name}</h4>
                        <span className="live-row-sub">{enr.trainingClass.name}</span>
                        {pub > 0 && <CapacityBar label="Bài tập" current={sub} max={pub} tone="success" />}
                        <div className="live-row-actions" style={{ marginTop: 'auto' }}>
                          <a className="mini-action-link" href="#schedule-calendar" onClick={(e) => { e.preventDefault(); onNavigate('schedule-calendar') }}>Lịch học</a>
                          <a className="mini-action-link" href="#student-learning" onClick={(e) => { e.preventDefault(); onNavigate('student-learning') }}>Vào học</a>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* PARENT CHILD-SCOPED VISUAL DASHBOARD */}
      {role === 'PARENT' && parentChildren.length > 0 && (() => {
        const activeChild = parentChildren.find((child) => child.id === selectedParentChildId) ?? parentChildren[0]
        const activeEnrollments = activeChild.enrollments.filter((e) => e.status === 'CONFIRMED' || e.status === 'COMPLETED')
        const allAttendance = activeChild.enrollments.flatMap((e) => e.attendanceRecords)
        const attendedCount = allAttendance.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length
        const attPct = allAttendance.length > 0 ? Math.round((attendedCount / allAttendance.length) * 100) : null
        const allPayments = activeChild.enrollments.flatMap((e) => e.payments)
        const paidTotal = allPayments.filter((p) => p.status === 'SUCCESS').reduce((s, p) => s + Number(p.amount ?? 0), 0)
        const pendingTotal = allPayments.filter((p) => p.status === 'PENDING').reduce((s, p) => s + Number(p.amount ?? 0), 0)
        const completedCount = activeEnrollments.filter((e) => e.status === 'COMPLETED').length
        const completionPct = activeEnrollments.length > 0 ? Math.round((completedCount / activeEnrollments.length) * 100) : null

        return (
          <div className="dashboard-live-panel">
            <div className="dashboard-live-panel-header">
              <h3>Học viên đang theo dõi</h3>
            </div>
            <div className="v2-child-pill-bar" role="tablist" aria-label="Chọn học viên">
              {parentChildren.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  role="tab"
                  aria-selected={child.id === activeChild.id}
                  className={`v2-child-pill${child.id === activeChild.id ? ' is-active' : ''}`}
                  onClick={() => setSelectedParentChildId(child.id)}
                >
                  <UserAvatar name={child.fullName} size="sm" />
                  <span>{child.fullName}</span>
                </button>
              ))}
            </div>

            <div className="v2-ring-grid">
              <ProgressRing
                percent={attPct}
                label="Tỷ lệ chuyên cần"
                sublabel={allAttendance.length > 0 ? `${attendedCount}/${allAttendance.length} buổi` : 'Chưa có điểm danh'}
                tone={attPct !== null && attPct < 80 ? 'warning' : 'success'}
                onClick={() => onNavigate('parent-attendance')}
              />
              <ProgressRing
                percent={completionPct}
                label="Hoàn thành khóa học"
                sublabel={`${completedCount}/${activeEnrollments.length} lớp`}
                tone="primary"
                onClick={() => onNavigate('parent-enrollments')}
              />
            </div>

            {(paidTotal > 0 || pendingTotal > 0) && (
              <div className="v2-chart-panel" style={{ marginBottom: 14 }}>
                <div className="v2-chart-panel-head">
                  <h3>Tình trạng học phí — {activeChild.fullName}</h3>
                  <a className="text-link-action" href="#parent-payments" onClick={(e) => { e.preventDefault(); onNavigate('parent-payments') }}>Chi tiết →</a>
                </div>
                <StackedBarChart
                  onSegmentClick={() => onNavigate('parent-payments')}
                  segments={[
                    { id: 'paid', label: 'Đã thanh toán', value: paidTotal, displayValue: formatVnd(paidTotal), tone: 'success' },
                    { id: 'pending', label: 'Chờ xác nhận', value: pendingTotal, displayValue: formatVnd(pendingTotal), tone: 'warning' },
                  ]}
                />
              </div>
            )}

            {activeEnrollments.length > 0 && (
              <div className="live-row-list">
                {activeEnrollments.map((enr) => (
                  <div className="live-row-item" key={enr.id}>
                    <div className="live-row-main">
                      <span className="code-pill">{enr.trainingClass.code}</span>
                      <strong>{enr.trainingClass.name}</strong>
                      <span className="live-row-sub">{enr.trainingClass.course.name}</span>
                    </div>
                    <div className="live-row-actions">
                      <a className="mini-action-link" href="#schedule-calendar" onClick={(e) => { e.preventDefault(); onNavigate('schedule-calendar') }}>Lịch học</a>
                      <a className="mini-action-link" href="#parent-learning" onClick={(e) => { e.preventDefault(); onNavigate('parent-learning') }}>Học liệu</a>
                      <a className="mini-action-link" href="#parent-grades" onClick={(e) => { e.preventDefault(); onNavigate('parent-grades') }}>Kết quả</a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })()}
    </section>
  )
}
