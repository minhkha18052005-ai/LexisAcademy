import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AUTH_SESSION_EXPIRED_EVENT } from './api.ts'
import { login, register, type AuthUser } from './auth'
import { BRAND_NAME, BRAND_SHORT_UPPER, BRAND_SUBTITLE, BRAND_TAGLINE } from './brand'
import {
  nextThemePreference,
  normalizeThemePreference,
  resolveTheme,
  themeLabel,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from './theme'
import './App.css'
import './saas-redesign.css'
import GlobalSearch from './GlobalSearch'
import NotificationBell from './NotificationBell'
import PublicSite, { type PublicRoute } from './PublicSite'
import { AUTH_HERO_VISUAL } from './components/ui/courseVisuals'
import { getFeatures, getRoleLabel, type PortalPage } from './portalFeatures'

const RoleDashboard = lazy(() => import('./RoleDashboard'))
const ClassHub = lazy(() => import('./ClassHub'))
const FloatingSupportWidget = lazy(() => import('./FloatingSupportWidget'))

const StudentEnrollments = lazy(() => import('./StudentEnrollments'))
const AvailableClasses = lazy(() => import('./AvailableClasses'))
const StaffEnrollments = lazy(() => import('./StaffEnrollments'))
const StudentPayments = lazy(() => import('./StudentPayments'))
const StaffPayments = lazy(() => import('./StaffPayments'))
const StaffTrainingClasses = lazy(() => import('./StaffTrainingClasses'))
const StaffCourses = lazy(() => import('./StaffCourses'))
const StaffPrograms = lazy(() => import('./StaffPrograms'))
const StaffTeachers = lazy(() => import('./StaffTeachers'))
const TeacherClasses = lazy(() => import('./TeacherClasses'))
const TeacherAttendancePage = lazy(() => import('./TeacherAttendancePage'))
const StudentAttendance = lazy(() => import('./StudentAttendance'))
const StaffParents = lazy(() => import('./StaffParents'))
const ParentDashboard = lazy(() => import('./ParentDashboard'))
const AccountSecurity = lazy(() => import('./AccountSecurity'))
const StudentGrades = lazy(() => import('./StudentGrades'))
const TeacherGrades = lazy(() => import('./TeacherGrades'))
const ParentGrades = lazy(() => import('./ParentGrades'))
const AdminOverview = lazy(() => import('./AdminOverview'))
const AdminAccounts = lazy(() => import('./AdminAccounts'))
const StaffPaymentReports = lazy(() => import('./StaffPaymentReports'))
const StaffAdmissionsReport = lazy(() => import('./StaffAdmissionsReport'))
const StaffAcademicReports = lazy(() => import('./StaffAcademicReports'))
const StaffRooms = lazy(() => import('./StaffRooms'))
const AdminAuditLogs = lazy(() => import('./AdminAuditLogs'))
const DataIntegrityReport = lazy(() => import('./DataIntegrityReport'))
const ScheduleCalendar = lazy(() => import('./ScheduleCalendar'))
const SessionOperations = lazy(() => import('./SessionOperations'))
const TeacherSessionRequests = lazy(() => import('./TeacherSessionRequests'))
const ActionCenter = lazy(() => import('./ActionCenter'))
const NotificationsInbox = lazy(() => import('./NotificationsInbox'))
const LeaveRequests = lazy(() => import('./LeaveRequests'))
const MakeupRequests = lazy(() => import('./MakeupRequests'))
const ClassTransfers = lazy(() => import('./ClassTransfers'))
const QuickHelp = lazy(() => import('./QuickHelp'))
const LearningWorkspace = lazy(() => import('./LearningWorkspace'))
const CertificatesWorkspace = lazy(() => import('./CertificatesWorkspace'))
const AdmissionsWorkspace = lazy(() => import('./AdmissionsWorkspace'))
const SupportCenter = lazy(() => import('./SupportCenter'))
const CourseReviewsWorkspace = lazy(() => import('./CourseReviewsWorkspace'))
const StaffTuitionBalances = lazy(() => import('./StaffTuitionBalances'))

const GROUP_LABELS: Record<string, string> = {
  'TỔNG QUAN': 'Tổng quan',
  'QUẢN LÝ TÀI KHOẢN': 'Quản lý tài khoản',
  'ĐÀO TẠO & VẬN HÀNH': 'Đào tạo & Vận hành',
  'BÁO CÁO & TÀI CHÍNH': 'Báo cáo & Tài chính',
  'GIÁM SÁT HỆ THỐNG': 'Giám sát hệ thống',
  'TUYỂN SINH': 'Tuyển sinh & Tư vấn',
  'ĐÀO TẠO': 'Đào tạo',
  'LỊCH & BUỔI HỌC': 'Lịch & Buổi học',
  'HỌC VỤ & PHÊ DUYỆT': 'Học vụ & Phê duyệt',
  'TÀI CHÍNH': 'Tài chính',
  'HỌC TẬP & BÁO CÁO': 'Học tập & Báo cáo',
  'LỚP & ĐIỂM DANH': 'Lớp & Điểm danh',
  'HỌC LIỆU & ĐIỂM': 'Học liệu & Điểm',
  'ĐỀ XUẤT LỊCH': 'Đề xuất lịch dạy',
  'LỚP & LMS': 'Lớp học & LMS',
  'ĐĂNG KÝ & GHI DANH': 'Đăng ký & Ghi danh',
  'CHUYÊN CẦN & ĐƠN TỪ': 'Chuyên cần & Đơn từ',
  'HỌC PHÍ': 'Học phí',
  'LỊCH HỌC & CHUYÊN CẦN': 'Lịch học & Chuyên cần',
  'KẾT QUẢ & LMS': 'Kết quả & LMS',
  'ĐƠN TỪ & CHUYỂN LỚP': 'Đơn từ & Chuyển lớp',
  'CHỨNG NHẬN & HỖ TRỢ': 'Chứng nhận & Hỗ trợ',
  'HỖ TRỢ & TÀI KHOẢN': 'Hỗ trợ & Tài khoản',
}

function formatGroupLabel(group: string) {
  return GROUP_LABELS[group] ?? group
}

const GROUP_DISPLAY_ORDER = [
  'TỔNG QUAN',
  'QUẢN LÝ TÀI KHOẢN',
  'TUYỂN SINH',
  'ĐÀO TẠO',
  'ĐÀO TẠO & VẬN HÀNH',
  'LỊCH & BUỔI HỌC',
  'HỌC VỤ & PHÊ DUYỆT',
  'LỚP & ĐIỂM DANH',
  'HỌC LIỆU & ĐIỂM',
  'ĐỀ XUẤT LỊCH',
  'LỚP & LMS',
  'ĐĂNG KÝ & GHI DANH',
  'CHUYÊN CẦN & ĐƠN TỪ',
  'LỊCH HỌC & CHUYÊN CẦN',
  'KẾT QUẢ & LMS',
  'ĐƠN TỪ & CHUYỂN LỚP',
  'TÀI CHÍNH',
  'HỌC PHÍ',
  'BÁO CÁO & TÀI CHÍNH',
  'HỌC TẬP & BÁO CÁO',
  'GIÁM SÁT HỆ THỐNG',
  'CHỨNG NHẬN & HỖ TRỢ',
  'HỖ TRỢ & TÀI KHOẢN',
]

class WorkspaceErrorBoundary extends Component<
  { children: ReactNode; onBack: () => void },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Đã xảy ra lỗi hiển thị chức năng này.',
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="enrollments-panel" role="alert">
          <h2>Không thể hiển thị trang này</h2>
          <p className="enrollments-error">{this.state.message}</p>
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' })
              this.props.onBack()
            }}
          >
            Quay lại Menu
          </button>
        </section>
      )
    }
    return this.props.children
  }
}

function BrandLogoMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path d="M9 7.5h4.4v12.8H23V24H9V7.5Z" fill="currentColor" />
        <circle cx="22.2" cy="10.2" r="2.6" fill="currentColor" opacity="0.65" />
      </svg>
    </span>
  )
}

function useThemePreference() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try {
      return normalizeThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY))
    } catch {
      return 'system'
    }
  })
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
  const resolvedTheme = resolveTheme(preference, systemPrefersDark)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const updateSystemTheme = () => setSystemPrefersDark(media.matches)
    media.addEventListener('change', updateSystemTheme)
    return () => media.removeEventListener('change', updateSystemTheme)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    document.documentElement.dataset.themeMode = preference
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content',
      resolvedTheme === 'dark' ? '#090d16' : '#f8fafc',
    )
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference)
    } catch {
      // The theme still works for this session when storage is unavailable.
    }
  }, [preference, resolvedTheme])

  return { preference, resolvedTheme, setPreference }
}

function ThemeToggle({
  preference,
  onChange,
}: {
  preference: ThemePreference
  onChange: (preference: ThemePreference) => void
}) {
  const nextPreference = nextThemePreference(preference)
  const accessibleLabel = `Giao diện ${themeLabel(preference)}. Chuyển sang ${themeLabel(nextPreference)}`

  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={() => onChange(nextPreference)}
      aria-label={accessibleLabel}
      title={accessibleLabel}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {preference === 'system' ? (
          <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4" /><path d="M8 10h8M8 13h5" /></>
        ) : preference === 'light' ? (
          <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" /></>
        ) : (
          <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" />
        )}
      </svg>
      <span>{themeLabel(preference)}</span>
    </button>
  )
}

function FeatureIcon({ page, className = '' }: { page: PortalPage; className?: string }) {
  let graphic
  if (page === 'action-center') {
    graphic = <><path d="M4 5h16v10l-3 4H7l-3-4V5Z" /><path d="M4 13h5l1.5 2h3l1.5-2h5" /></>
  } else if (page === 'notifications') {
    graphic = <><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></>
  } else if (page === 'quick-help') {
    graphic = <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.45-1.2 1-1.2 1.8v.5" /><path d="M12 17h.01" /></>
  } else if (page.includes('certificate')) {
    graphic = <><circle cx="12" cy="9" r="5" /><path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5" /></>
  } else if (page.includes('learning')) {
    graphic = <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" /><path d="M8 7h8M8 11h6" /></>
  } else if (page.includes('admission')) {
    graphic = <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2.2 5.2-5.2 2.2 2.2-5.2 5.2-2.2Z" /></>
  } else if (page.includes('transfer') || page.includes('makeup')) {
    graphic = <><path d="m17 3 4 4-4 4" /><path d="M3 7h18" /><path d="m7 21-4-4 4-4" /><path d="M21 17H3" /></>
  } else if (page.includes('session')) {
    graphic = <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>
  } else if (page.includes('tuition')) {
    graphic = <><path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3Z" /><path d="M9 8h6M9 12h6M9 16h4" /></>
  } else if (page.includes('payment')) {
    graphic = <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h3" /></>
  } else if (page.includes('leave')) {
    graphic = <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M9 15h6" /></>
  } else if (page.includes('attendance') || page.includes('schedule')) {
    graphic = <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18m-13 5 2 2 4-4" /></>
  } else if (page === 'role-dashboard') {
    graphic = <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>
  } else if (page.includes('review')) {
    graphic = <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z" />
  } else if (page.includes('grade') || page.includes('report') || page.includes('overview')) {
    graphic = <><path d="M4 19V5m0 14h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M16 6h4v4" /></>
  } else if (page.includes('audit')) {
    graphic = <><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12h6M9 16h4" /></>
  } else if (page.includes('security')) {
    graphic = <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>
  } else if (page.includes('integrity')) {
    graphic = <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>
  } else if (page.includes('support')) {
    graphic = <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-5.5A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></>
  } else if (page.includes('enrollment')) {
    graphic = <><path d="M8 4h10a2 2 0 0 1 2 2v14H6V6a2 2 0 0 1 2-2Z" /><path d="M9 4V2h6v2M9 10h6m-6 4h6m-6 4h4" /></>
  } else if (page.includes('program')) {
    graphic = <><path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" /><path d="m3 12 9 4.5 9-4.5" /><path d="m3 16.5 9 4.5 9-4.5" /></>
  } else if (page.includes('course')) {
    graphic = <><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2V5Z" /><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7V5Z" /></>
  } else if (page.includes('room')) {
    graphic = <><path d="M4 20V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v15" /><path d="M2 20h20M9 20v-5h6v5M9 7h.01M15 7h.01M9 11h.01M15 11h.01" /></>
  } else if (page.includes('class')) {
    graphic = <><path d="M3 8l9-4 9 4-9 4-9-4Z" /><path d="M6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5" /></>
  } else if (page.includes('account') || page.includes('teacher') || page.includes('parent')) {
    graphic = <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M17 8a3 3 0 0 1 0 6m1 2a5 5 0 0 1 3 4" /></>
  } else {
    graphic = <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>
  }

  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {graphic}
    </svg>
  )
}

function GroupIcon({ group, className = '' }: { group: string; className?: string }) {
  let graphic
  if (group === 'GIÁM SÁT HỆ THỐNG') {
    graphic = <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>
  } else if (group === 'LỊCH & BUỔI HỌC' || group === 'LỊCH HỌC & CHUYÊN CẦN' || group === 'ĐỀ XUẤT LỊCH') {
    graphic = <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18m-13 5 2 2 4-4" /></>
  } else if (group === 'HỌC VỤ & PHÊ DUYỆT' || group === 'ĐĂNG KÝ & GHI DANH' || group === 'CHUYÊN CẦN & ĐƠN TỪ' || group === 'ĐƠN TỪ & CHUYỂN LỚP') {
    graphic = <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 14l2 2 4-4" /></>
  } else if (group === 'ĐÀO TẠO' || group === 'ĐÀO TẠO & VẬN HÀNH' || group === 'LỚP & ĐIỂM DANH') {
    graphic = <><path d="M3 8l9-4 9 4-9 4-9-4Z" /><path d="M6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5" /></>
  } else if (group === 'LỚP & LMS' || group === 'HỌC LIỆU & ĐIỂM' || group === 'KẾT QUẢ & LMS') {
    graphic = <><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2V5Z" /><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7V5Z" /></>
  } else if (group === 'TÀI CHÍNH' || group === 'HỌC PHÍ' || group === 'BÁO CÁO & TÀI CHÍNH' || group === 'HỌC TẬP & BÁO CÁO') {
    graphic = <><path d="M4 19V5m0 14h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M16 6h4v4" /></>
  } else if (group === 'TUYỂN SINH') {
    graphic = <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2.2 5.2-5.2 2.2 2.2-5.2 5.2-2.2Z" /></>
  } else if (group === 'QUẢN LÝ TÀI KHOẢN') {
    graphic = <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M17 8a3 3 0 0 1 0 6m1 2a5 5 0 0 1 3 4" /></>
  } else if (group === 'CHỨNG NHẬN & HỖ TRỢ' || group === 'HỖ TRỢ & TÀI KHOẢN') {
    graphic = <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-5.5A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></>
  } else {
    graphic = <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>
  }
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {graphic}
    </svg>
  )
}

function parsePublicRoute(pathname: string): PublicRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/') return { view: 'home' }
  if (clean === '/gioi-thieu' || clean === '/about') return { view: 'about' }
  if (clean === '/khoa-hoc' || clean === '/courses') return { view: 'courses' }
  if (clean.startsWith('/khoa-hoc/')) {
    const courseId = decodeURIComponent(clean.slice('/khoa-hoc/'.length))
    if (courseId && !courseId.includes('/')) return { view: 'course-detail', courseId }
  }
  if (clean.startsWith('/courses/')) {
    const courseId = decodeURIComponent(clean.slice('/courses/'.length))
    if (courseId && !courseId.includes('/')) return { view: 'course-detail', courseId }
  }
  if (clean === '/lich-khai-giang' || clean === '/schedule') return { view: 'schedule' }
  if (clean === '/tra-cuu-chung-nhan' || clean === '/verify-certificate') return { view: 'verify-certificate' }
  if (clean === '/lien-he' || clean === '/contact') return { view: 'contact' }
  return { view: 'not-found', path: clean }
}

const AUTH_SESSION_STORAGE_KEY = 'kltn.auth-session'

function isJwtExpired(token: string): boolean {
  try {
    const [, payload] = token.split('.')
    if (!payload) return true
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number }
    return typeof decoded.exp === 'number' && decoded.exp * 1000 <= Date.now()
  } catch {
    return true
  }
}

function loadStoredSession(): { user: AuthUser; accessToken: string } | null {
  if (typeof window === 'undefined') return null
  try {
    window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY)
    const raw = window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { user?: AuthUser; accessToken?: string }
    if (!parsed?.accessToken || !parsed?.user?.id || !parsed?.user?.role || isJwtExpired(parsed.accessToken)) {
      window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY)
      return null
    }
    return { user: parsed.user, accessToken: parsed.accessToken }
  } catch {
    return null
  }
}

function App() {
  const { preference: themePreference, setPreference: setThemePreference } = useThemePreference()
  const [publicPath, setPublicPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/'
    return window.location.pathname || '/'
  })
  const [mode, setMode] = useState<'login' | 'register'>(() =>
    typeof window !== 'undefined' && window.location.pathname === '/register' ? 'register' : 'login',
  )
  const [accountSection, setAccountSection] = useState<'profile' | 'settings'>('profile')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [session, setSession] = useState<{
    user: AuthUser
    accessToken: string
  } | null>(() => loadStoredSession())

  useEffect(() => {
    try {
      if (session) {
        window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session))
      } else {
        window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY)
      }
    } catch {
      // Ignore storage errors when private mode blocks sessionStorage.
    }
  }, [session])
  const [currentPage, setCurrentPage] = useState<PortalPage>('role-dashboard')
  const [openTabs, setOpenTabs] = useState<Exclude<PortalPage, 'dashboard'>[]>([])
  const [helpContextPage, setHelpContextPage] = useState<PortalPage | null>(null)
  const [enrollmentRefreshKey, setEnrollmentRefreshKey] = useState(0)
  const [courseRefreshKey, setCourseRefreshKey] = useState(0)
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('kltn.sidebar-collapsed') === '1'
    } catch {
      return false
    }
  })
  const [selectedMenuGroup, setSelectedMenuGroup] = useState<string | null>(null)
  const pageTitleRef = useRef<HTMLHeadingElement>(null)
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)
  const mobileCloseButtonRef = useRef<HTMLButtonElement>(null)

  function toggleSidebarCollapse() {
    setIsSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('kltn.sidebar-collapsed', next ? '1' : '0')
      } catch {
        // Ignore storage errors when private mode blocks localStorage.
      }
      return next
    })
  }

  const role = session?.user.role
  const availableFeatures = useMemo(() => getFeatures(role ?? ''), [role])
  const orderedGroups = useMemo(() => {
    const present = Array.from(new Set(availableFeatures.map((feature) => feature.group)))
    return present.sort((left, right) => {
      const leftIdx = GROUP_DISPLAY_ORDER.indexOf(left)
      const rightIdx = GROUP_DISPLAY_ORDER.indexOf(right)
      if (leftIdx === -1 && rightIdx === -1) return left.localeCompare(right, 'vi')
      if (leftIdx === -1) return 1
      if (rightIdx === -1) return -1
      return leftIdx - rightIdx
    })
  }, [availableFeatures])

  const navigatePublic = useCallback((to: string) => {
    const normalized = to.startsWith('/') ? to : `/${to}`
    if (window.location.pathname !== normalized || window.location.hash) {
      window.history.pushState({ publicPath: normalized }, '', normalized)
    }
    setPublicPath(normalized)
    if (normalized === '/register') setMode('register')
    else if (normalized === '/login') setMode('login')
    setError('')
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  useEffect(() => {
    if (session) return
    const syncPublicPath = () => {
      const next = window.location.pathname || '/'
      setPublicPath(next)
      if (next === '/register') setMode('register')
      else if (next === '/login') setMode('login')
    }
    window.addEventListener('popstate', syncPublicPath)
    return () => window.removeEventListener('popstate', syncPublicPath)
  }, [session])

  useEffect(() => {
    if (!session) return

    const handleExpiredSession = () => {
      setSession(null)
      setPassword('')
      setMode('login')
      setPublicPath('/login')
      setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
      setNotice('')
      setCurrentPage('role-dashboard')
      setOpenTabs([])
      setIsMobileNavOpen(false)
      window.history.replaceState(null, '', '/login')
    }

    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, handleExpiredSession)
    return () => window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, handleExpiredSession)
  }, [session])

  useEffect(() => {
    if (!isMobileNavOpen) return
    mobileCloseButtonRef.current?.focus()
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileNavOpen(false)
        mobileMenuButtonRef.current?.focus()
        return
      }
      if (event.key === 'Tab') {
        const drawer = document.getElementById('primary-navigation')
        const focusable = drawer?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        if (!focusable?.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [isMobileNavOpen])

  const navigateTo = useCallback((page: PortalPage, replace = false) => {
    if (page === 'quick-help' && currentPage !== 'quick-help') setHelpContextPage(currentPage === 'dashboard' ? null : currentPage)
    setCurrentPage(page)
    if (page !== 'dashboard') {
      setOpenTabs((prev) => (prev.includes(page) ? prev : [...prev.slice(-7), page]))
    }
    const hashSlug = page === 'dashboard' ? 'menu' : page
    const nextUrl = `${window.location.pathname}${window.location.search}#${hashSlug}`
    if (replace) {
      window.history.replaceState({ page }, '', nextUrl)
    } else if (window.location.hash !== `#${hashSlug}`) {
      window.history.pushState({ page }, '', nextUrl)
    }
  }, [currentPage])

  function closeTab(tabPage: Exclude<PortalPage, 'dashboard'>) {
    setOpenTabs((prev) => {
      const idx = prev.indexOf(tabPage)
      const next = prev.filter((item) => item !== tabPage)
      if (currentPage === tabPage) {
        const fallback = next[Math.max(0, idx - 1)] ?? 'dashboard'
        navigateTo(fallback, true)
      }
      return next
    })
  }

  useEffect(() => {
    if (!session) return

    const syncPageFromLocation = () => {
      const rawHash = window.location.hash.slice(1)
      if (
        rawHash === 'student-payments' &&
        session.user.role === 'PARENT' &&
        new URLSearchParams(window.location.search).has('vnpayPaymentId')
      ) {
        navigateTo('parent-payments', true)
        return
      }
      const normalizedPage = (rawHash === '' ? 'role-dashboard' : rawHash === 'menu' ? 'dashboard' : rawHash) as PortalPage
      const isAllowed = normalizedPage === 'dashboard' || availableFeatures.some(
        (feature) => feature.page === normalizedPage,
      )
      if (isAllowed) {
        setCurrentPage(normalizedPage)
        if (normalizedPage !== 'dashboard') {
          setOpenTabs((prev) => (prev.includes(normalizedPage) ? prev : [...prev.slice(-7), normalizedPage]))
        }
      } else {
        navigateTo('role-dashboard', true)
      }
    }

    syncPageFromLocation()
    window.addEventListener('popstate', syncPageFromLocation)
    window.addEventListener('hashchange', syncPageFromLocation)
    return () => {
      window.removeEventListener('popstate', syncPageFromLocation)
      window.removeEventListener('hashchange', syncPageFromLocation)
    }
  }, [session, availableFeatures, navigateTo])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSubmitting(true)

    try {
      if (mode === 'register') {
        await register({
          fullName,
          email,
          password,
          ...(phone.trim() && { phone: phone.trim() }),
        })
        setMode('login')
        setPassword('')
        setNotice('Tạo tài khoản thành công. Hãy đăng nhập.')
        return
      }

      const result = await login(email, password)
      setSession({
        user: result.user,
        accessToken: result.access_token,
      })
      const returnedFromVnpay = new URLSearchParams(window.location.search).has('vnpayPaymentId')
      const returnPage: PortalPage = returnedFromVnpay && result.user.role === 'STUDENT'
        ? 'student-payments'
        : returnedFromVnpay && result.user.role === 'PARENT'
          ? 'parent-payments'
          : 'role-dashboard'
      window.history.replaceState({ page: returnPage }, '', `/${window.location.search}#${returnPage}`)
      setCurrentPage(returnPage)
      setOpenTabs([returnPage])
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Có lỗi xảy ra. Vui lòng thử lại.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function toggleMode() {
    setMode((current) => {
      const next = current === 'login' ? 'register' : 'login'
      const nextPath = next === 'register' ? '/register' : '/login'
      setPublicPath(nextPath)
      window.history.replaceState({ publicPath: nextPath }, '', `${nextPath}${window.location.search}`)
      return next
    })
    setError('')
    setNotice('')
  }

  function handleLogout() {
    setSession(null)
    setPassword('')
    setMode('login')
    setPublicPath('/login')
    setError('')
    setNotice('')
    setCurrentPage('role-dashboard')
    setOpenTabs([])
    setIsMobileNavOpen(false)
    window.history.replaceState({ publicPath: '/login' }, '', '/login')
  }

  function renderFeaturePage() {
    if (!session) return null
    const props = { accessToken: session.accessToken }

    switch (currentPage) {
      case 'action-center':
        return (
          <ActionCenter
            {...props}
            role={session.user.role as 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER'}
            onNavigate={navigateTo}
          />
        )
      case 'notifications':
        return (
          <NotificationsInbox
            {...props}
            allowedPages={availableFeatures.map((feature) => feature.page)}
            onNavigate={navigateTo}
          />
        )
      case 'student-leave-requests':
        return <LeaveRequests {...props} role="STUDENT" />
      case 'parent-leave-requests':
        return <LeaveRequests {...props} role="PARENT" />
      case 'staff-leave-requests':
        return <LeaveRequests {...props} role="TRAINING_STAFF" />
      case 'student-makeup-requests':
      case 'parent-makeup-requests':
      case 'staff-makeup-requests':
      case 'teacher-makeup-attendance':
        return <MakeupRequests {...props} role={session.user.role as 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'} />
      case 'student-class-transfers':
        return <ClassTransfers {...props} role="STUDENT" />
      case 'parent-class-transfers':
        return <ClassTransfers {...props} role="PARENT" />
      case 'staff-class-transfers':
        return <ClassTransfers {...props} role={session.user.role as 'ADMIN' | 'TRAINING_STAFF'} />
      case 'quick-help':
        return (
          <QuickHelp
            role={session.user.role}
            contextPage={helpContextPage}
            allowedPages={availableFeatures.map(({ page }) => page)}
            onNavigate={navigateTo}
          />
        )
      case 'support-center':
        return <Suspense fallback={<p className="enrollments-message">Đang tải trung tâm hỗ trợ…</p>}><SupportCenter accessToken={session.accessToken} role={session.user.role as 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'} /></Suspense>
      case 'staff-course-reviews':
        return <Suspense fallback={<p className="enrollments-message">Đang tải đánh giá khóa học…</p>}><CourseReviewsWorkspace {...props} role={session.user.role as 'ADMIN' | 'TRAINING_STAFF'} /></Suspense>
      case 'student-course-reviews':
        return <Suspense fallback={<p className="enrollments-message">Đang tải đánh giá khóa học…</p>}><CourseReviewsWorkspace {...props} role="STUDENT" /></Suspense>
      case 'staff-programs':
        return <StaffPrograms {...props} />
      case 'staff-admissions':
        return <Suspense fallback={<p className="enrollments-message">Đang tải hồ sơ tuyển sinh…</p>}><AdmissionsWorkspace {...props} /></Suspense>
      case 'student-classes':
        return (
          <AvailableClasses
            {...props}
            onEnrolled={() => setEnrollmentRefreshKey((current) => current + 1)}
          />
        )
      case 'student-enrollments':
        return <StudentEnrollments {...props} refreshKey={enrollmentRefreshKey} />
      case 'student-attendance':
        return <StudentAttendance {...props} />
      case 'student-payments':
        return <StudentPayments {...props} />
      case 'staff-courses':
        return (
          <StaffCourses
            {...props}
            onCoursesChanged={() => setCourseRefreshKey((current) => current + 1)}
          />
        )
      case 'staff-classes':
        return <StaffTrainingClasses {...props} refreshKey={courseRefreshKey} />
      case 'staff-rooms':
        return <StaffRooms {...props} />
      case 'staff-teachers':
        return <StaffTeachers {...props} />
      case 'staff-enrollments':
        return <StaffEnrollments {...props} />
      case 'staff-payments':
        return <StaffPayments {...props} />
      case 'staff-payment-reports':
        return <StaffPaymentReports {...props} />
      case 'staff-tuition-balances':
        return <Suspense fallback={<p className="enrollments-message">Đang tải báo cáo công nợ…</p>}><StaffTuitionBalances {...props} canAdjust={session.user.role === 'ADMIN'} /></Suspense>
      case 'staff-admission-reports':
        return <StaffAdmissionsReport {...props} />
      case 'staff-academic-reports':
        return <StaffAcademicReports {...props} />
      case 'staff-data-integrity':
        return <DataIntegrityReport {...props} onNavigate={navigateTo} />
      case 'staff-parents':
        return <StaffParents {...props} />
      case 'teacher-classes':
        return <TeacherClasses {...props} />
      case 'teacher-attendance':
        return <TeacherAttendancePage {...props} />
      case 'schedule-calendar':
        return (
          <ScheduleCalendar
            {...props}
            role={session.user.role as 'ADMIN' | 'TRAINING_STAFF' | 'STUDENT' | 'TEACHER' | 'PARENT'}
            onNavigate={navigateTo}
          />
        )
      case 'session-operations':
        return <SessionOperations {...props} role={session.user.role as 'ADMIN' | 'TRAINING_STAFF'} />
      case 'teacher-session-requests':
        return <TeacherSessionRequests {...props} />
      case 'parent-enrollments':
        return <ParentDashboard {...props} view="enrollments" />
      case 'parent-overview':
        return <ParentDashboard {...props} view="overview" />
      case 'parent-payments':
        return <ParentDashboard {...props} view="payments" />
      case 'parent-attendance':
        return <ParentDashboard {...props} view="attendance" />
      case 'account-security':
        return (
          <AccountSecurity
            {...props}
            user={session.user}
            themePreference={themePreference}
            onChangeTheme={setThemePreference}
            onLogout={handleLogout}
            section={accountSection}
            onSectionChange={setAccountSection}
            onProfileUpdated={(user) => {
              setSession((current) => current ? { ...current, user } : current)
            }}
          />
        )
      case 'class-hub':
        return (
          <ClassHub
            accessToken={session.accessToken}
            role={session.user.role as 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'}
            onNavigate={navigateTo}
          />
        )
      case 'student-grades':
        return <StudentGrades {...props} />
      case 'teacher-grades':
        return <TeacherGrades {...props} />
      case 'student-learning':
        return <Suspense fallback={<p className="enrollments-message">Đang tải không gian học tập…</p>}><LearningWorkspace {...props} role="STUDENT" /></Suspense>
      case 'teacher-learning':
        return <Suspense fallback={<p className="enrollments-message">Đang tải không gian học tập…</p>}><LearningWorkspace {...props} role="TEACHER" /></Suspense>
      case 'staff-learning':
        return <Suspense fallback={<p className="enrollments-message">Đang tải không gian học tập…</p>}><LearningWorkspace {...props} role={session.user.role as 'ADMIN' | 'TRAINING_STAFF'} /></Suspense>
      case 'parent-learning':
        return <Suspense fallback={<p className="enrollments-message">Đang tải không gian học tập…</p>}><LearningWorkspace {...props} role="PARENT" /></Suspense>
      case 'staff-certificates':
        return <Suspense fallback={<p className="enrollments-message">Đang tải chứng nhận…</p>}><CertificatesWorkspace {...props} role={session.user.role as 'ADMIN' | 'TRAINING_STAFF'} /></Suspense>
      case 'student-certificates':
        return <Suspense fallback={<p className="enrollments-message">Đang tải chứng nhận…</p>}><CertificatesWorkspace {...props} role="STUDENT" /></Suspense>
      case 'parent-certificates':
        return <Suspense fallback={<p className="enrollments-message">Đang tải chứng nhận…</p>}><CertificatesWorkspace {...props} role="PARENT" /></Suspense>
      case 'parent-grades':
        return <ParentGrades {...props} />
      case 'admin-overview':
        return <AdminOverview {...props} />
      case 'admin-accounts':
        return <AdminAccounts {...props} currentUserId={session.user.id} />
      case 'admin-audit-logs':
        return <AdminAuditLogs {...props} />
      case 'role-dashboard':
        return (
          <Suspense fallback={<p className="enrollments-message">Đang tải Dashboard…</p>}>
            <RoleDashboard
              key={`${session.user.id}:${session.user.role}`}
              accessToken={session.accessToken}
              role={session.user.role}
              onNavigate={navigateTo}
            />
          </Suspense>
        )
      case 'dashboard':
        return null
    }
  }

  const activeFeature = availableFeatures.find((feature) => feature.page === currentPage)

  useEffect(() => {
    const publicTitles: Record<string, string> = {
      '/': 'Trang chủ',
      '/gioi-thieu': 'Giới thiệu',
      '/about': 'Về chúng tôi',
      '/khoa-hoc': 'Khóa học',
      '/courses': 'Chương trình & Khóa học',
      '/lich-khai-giang': 'Lịch khai giảng',
      '/schedule': 'Lịch khai giảng',
      '/tra-cuu-chung-nhan': 'Tra cứu chứng nhận',
      '/verify-certificate': 'Tra cứu chứng nhận',
      '/lien-he': 'Liên hệ & Tư vấn',
      '/contact': 'Liên hệ & Tư vấn',
      '/login': 'Đăng nhập',
      '/register': 'Tạo tài khoản',
    }
    const pageTitle = session
      ? activeFeature?.title ?? 'Menu'
      : publicPath.startsWith('/khoa-hoc/') || publicPath.startsWith('/courses/')
        ? 'Chi tiết khóa học'
        : publicTitles[publicPath] ?? 'Không tìm thấy trang'

    document.title = `${pageTitle} | ${BRAND_NAME}`
    if (session) pageTitleRef.current?.focus({ preventScroll: true })
  }, [activeFeature, currentPage, mode, publicPath, session])

  const initials = session?.user.fullName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase('vi-VN')

  return session ? (
    <div className={`app-frame${isSidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      {isMobileNavOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Đóng menu điều hướng"
          onClick={() => {
            setIsMobileNavOpen(false)
            mobileMenuButtonRef.current?.focus()
          }}
        />
      )}
      <aside
        className={`app-sidebar${isMobileNavOpen ? ' is-open' : ''}${isSidebarCollapsed ? ' is-collapsed' : ''}`}
        id="primary-navigation"
        aria-label="Điều hướng chính"
      >
        <div className="sidebar-brand">
          <BrandLogoMark />
          <div className="brand-copy">
            <strong>{BRAND_SHORT_UPPER}</strong>
            <span>{BRAND_SUBTITLE}</span>
          </div>
          <button
            className="sidebar-collapse-button"
            type="button"
            aria-label={isSidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            title={isSidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            onClick={toggleSidebarCollapse}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              {isSidebarCollapsed ? <path d="m9 6 6 6-6 6" /> : <path d="m15 6-6 6 6 6" />}
            </svg>
          </button>
          <button
            className="sidebar-close"
            type="button"
            aria-label="Đóng menu điều hướng"
            ref={mobileCloseButtonRef}
            onClick={() => {
              setIsMobileNavOpen(false)
              mobileMenuButtonRef.current?.focus()
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Điều hướng trang">
          {availableFeatures.some((f) => f.page === 'role-dashboard') && (
            <a
              className={`sidebar-home${currentPage === 'role-dashboard' ? ' is-active' : ''}`}
              href="#role-dashboard"
              title="Tổng quan"
              data-tooltip="Tổng quan"
              aria-current={currentPage === 'role-dashboard' ? 'page' : undefined}
              onClick={(event) => {
                event.preventDefault()
                setSelectedMenuGroup(null)
                navigateTo('role-dashboard')
                setIsMobileNavOpen(false)
              }}
            >
              <FeatureIcon page="role-dashboard" />
              <span>Tổng quan</span>
            </a>
          )}
          <a
            className={`sidebar-link${currentPage === 'dashboard' && !selectedMenuGroup ? ' is-active' : ''}`}
            href="#menu"
            title="Menu"
            data-tooltip="Menu"
            aria-current={currentPage === 'dashboard' && !selectedMenuGroup ? 'page' : undefined}
            onClick={(event) => {
              event.preventDefault()
              setSelectedMenuGroup(null)
              navigateTo('dashboard')
              setIsMobileNavOpen(false)
            }}
          >
            <FeatureIcon page="dashboard" />
            <span>Menu</span>
          </a>
          <div className="sidebar-divider" aria-hidden="true" />
          {orderedGroups
            .filter((group) => group !== 'TỔNG QUAN')
            .map((group) => {
              const groupItems = availableFeatures.filter((feature) => feature.group === group)
              if (groupItems.length === 0) return null
              const label = formatGroupLabel(group)
              const isGroupActive =
                (currentPage === 'dashboard' && selectedMenuGroup === group) ||
                groupItems.some((feature) => feature.page === currentPage)
              return (
                <button
                  key={group}
                  type="button"
                  className={`sidebar-link sidebar-primary-group${isGroupActive ? ' is-active' : ''}`}
                  title={label}
                  data-tooltip={label}
                  aria-current={isGroupActive ? 'true' : undefined}
                  onClick={() => {
                    setSelectedMenuGroup(null)
                    navigateTo(groupItems[0].page)
                    setIsMobileNavOpen(false)
                  }}
                >
                  <GroupIcon group={group} />
                  <span>{label}</span>
                </button>
              )
            })}
        </nav>

        <div className="sidebar-footer">
          <button
            className={`sidebar-footer-button${currentPage === 'account-security' && accountSection === 'settings' ? ' is-active' : ''}`}
            type="button"
            title="Cài đặt giao diện, bảo mật và đăng xuất"
            data-tooltip="Cài đặt"
            onClick={() => {
              setSelectedMenuGroup(null)
              setAccountSection('settings')
              navigateTo('account-security')
              setIsMobileNavOpen(false)
            }}
          >
            <FeatureIcon page="account-security" />
            <span>Cài đặt</span>
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-header">
          <div className="header-start">
            <button
              className="mobile-menu-button"
              type="button"
              aria-label="Mở menu điều hướng"
              aria-expanded={isMobileNavOpen}
              aria-controls="primary-navigation"
              ref={mobileMenuButtonRef}
              onClick={() => setIsMobileNavOpen(true)}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="header-breadcrumb">
              <span className="breadcrumb-brand">{BRAND_NAME}</span>
              {activeFeature && (
                <>
                  <span className="breadcrumb-sep breadcrumb-group-sep" aria-hidden="true">/</span>
                  <span className="breadcrumb-group">{formatGroupLabel(activeFeature.group)}</span>
                </>
              )}
              <span className="breadcrumb-sep breadcrumb-current-sep" aria-hidden="true">/</span>
              <strong>{activeFeature?.title ?? 'Menu'}</strong>
            </div>
          </div>

          <div className="app-header-center">
            <GlobalSearch
              accessToken={session.accessToken}
              role={session.user.role as 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'}
              features={availableFeatures}
              onNavigate={(page) => {
                navigateTo(page)
                setIsMobileNavOpen(false)
              }}
            />
            <NotificationBell
              accessToken={session.accessToken}
              allowedPages={availableFeatures.map((feature) => feature.page)}
              onNavigate={(page) => {
                navigateTo(page)
                setIsMobileNavOpen(false)
              }}
            />
          </div>

          <div className="header-actions">
            <ThemeToggle preference={themePreference} onChange={setThemePreference} />
            <button
              className="header-user header-user-button"
              type="button"
              onClick={() => {
                setAccountSection('profile')
                navigateTo('account-security')
                setIsMobileNavOpen(false)
              }}
              title="Mở hồ sơ cá nhân"
            >
              <span className="user-avatar" aria-hidden="true">{initials}</span>
              <div className="header-user-copy">
                <strong>{session.user.fullName}</strong>
                <span>{getRoleLabel(session.user.role)}</span>
              </div>
            </button>
          </div>
        </header>

        {openTabs.length > 0 && (
          <div className="v2-tabs-bar" role="tablist" aria-label="Tab đang mở">
            <button
              className={`v2-tab-item${currentPage === 'dashboard' ? ' is-active' : ''}`}
              type="button"
              role="tab"
              aria-selected={currentPage === 'dashboard'}
              onClick={() => navigateTo('dashboard')}
            >
              <FeatureIcon page="dashboard" className="v2-tab-icon" />
              <span>Menu</span>
            </button>
            {openTabs.map((tabPage) => {
              const tabFeature = availableFeatures.find((item) => item.page === tabPage)
              if (!tabFeature) return null
              const isActive = currentPage === tabPage
              return (
                <div
                  key={tabPage}
                  className={`v2-tab-item${isActive ? ' is-active' : ''}`}
                >
                  <button
                    className="v2-tab-trigger"
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => navigateTo(tabPage)}
                  >
                    <FeatureIcon page={tabPage} className="v2-tab-icon" />
                    <span>{tabFeature.title}</span>
                  </button>
                  <button
                    className="v2-tab-close"
                    type="button"
                    aria-label={`Đóng tab ${tabFeature.title}`}
                    title={`Đóng ${tabFeature.title}`}
                    onClick={() => closeTab(tabPage)}
                  >
                    ×
                  </button>
                </div>
              )
            })}
          </div>
        )}

        <main className="app-content">
          {currentPage === 'dashboard' ? (
            <section className="v2-menu-page v2-stage" key={`menu-${selectedMenuGroup ?? 'all'}`} aria-labelledby="page-title">
              <div className="v2-menu-header">
                <div className="v2-menu-header-title">
                  <h1 id="page-title" ref={pageTitleRef} tabIndex={-1}>
                    {selectedMenuGroup ? formatGroupLabel(selectedMenuGroup) : 'Menu'}
                  </h1>
                  <span className="portal-role-pill">{getRoleLabel(session.user.role)}</span>
                </div>
                {orderedGroups.length > 2 && (
                  <div className="v2-menu-group-pills" role="tablist" aria-label="Lọc nhóm chức năng">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={selectedMenuGroup === null}
                      className={`v2-subtab${selectedMenuGroup === null ? ' is-active' : ''}`}
                      onClick={() => setSelectedMenuGroup(null)}
                    >
                      Tất cả
                    </button>
                    {orderedGroups.map((group) => (
                      <button
                        key={group}
                        type="button"
                        role="tab"
                        aria-selected={selectedMenuGroup === group}
                        className={`v2-subtab${selectedMenuGroup === group ? ' is-active' : ''}`}
                        onClick={() => setSelectedMenuGroup(group)}
                      >
                        {formatGroupLabel(group)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {availableFeatures.length === 0 ? (
                <p className="empty-feature-message">
                  Chưa có chức năng nào được bật cho vai trò tài khoản này.
                </p>
              ) : (
                <nav className="dashboard-groups" aria-label="Menu chức năng">
                  {(selectedMenuGroup ? orderedGroups.filter((g) => g === selectedMenuGroup) : orderedGroups).map((group) => {
                    const groupItems = availableFeatures.filter((feature) => feature.group === group)
                    if (groupItems.length === 0) return null
                    return (
                      <div className="dashboard-group-block" key={group}>
                        {!selectedMenuGroup && (
                          <div className="dashboard-group-header">
                            <h2>{formatGroupLabel(group)}</h2>
                          </div>
                        )}
                        <div className="feature-grid v2-menu-grid">
                          {groupItems.map((feature) => (
                            <button
                              className="feature-card v2-menu-tile"
                              key={feature.page}
                              type="button"
                              onClick={() => navigateTo(feature.page)}
                            >
                              <span className="feature-card-icon"><FeatureIcon page={feature.page} /></span>
                              <strong>{feature.title}</strong>
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </nav>
              )}
            </section>
          ) : (
            <section className="feature-workspace v2-stage" key={`page-${currentPage}`} aria-labelledby="page-title">
              {activeFeature && (
                <>
                  <div className="feature-page-header">
                    <div className="feature-page-header-left">
                      <button
                        className="back-pill-button"
                        type="button"
                        onClick={() => {
                          setSelectedMenuGroup(null)
                          navigateTo('dashboard')
                        }}
                      >
                        <span aria-hidden="true">←</span> Menu
                      </button>
                      <div className="feature-page-title-inline">
                        <span className="feature-card-icon feature-card-icon-sm"><FeatureIcon page={activeFeature.page} /></span>
                        <div className="feature-page-title-row">
                          <h1 id="page-title" ref={pageTitleRef} tabIndex={-1}>
                            {activeFeature.title}
                          </h1>
                          <span className="feature-group-badge">{formatGroupLabel(activeFeature.group)}</span>
                        </div>
                      </div>
                    </div>
                    {currentPage !== 'quick-help' && (
                      <button className="feature-help-shortcut" type="button" onClick={() => navigateTo('quick-help')}>
                        <span aria-hidden="true">?</span> Hướng dẫn
                      </button>
                    )}
                  </div>
                  {(() => {
                    const siblings = availableFeatures.filter((f) => f.group === activeFeature.group)
                    if (siblings.length < 2) return null
                    return (
                      <nav className="v2-group-subnav" aria-label={`Chức năng trong nhóm ${formatGroupLabel(activeFeature.group)}`}>
                        {siblings.map((sibling) => (
                          <a
                            key={sibling.page}
                            href={`#${sibling.page}`}
                            className={`v2-group-subnav-item${currentPage === sibling.page ? ' is-active' : ''}`}
                            aria-current={currentPage === sibling.page ? 'page' : undefined}
                            onClick={(event) => {
                              event.preventDefault()
                              navigateTo(sibling.page)
                            }}
                          >
                            <FeatureIcon page={sibling.page} className="v2-group-subnav-icon" />
                            <span>{sibling.title}</span>
                          </a>
                        ))}
                      </nav>
                    )
                  })()}
                  <div className="feature-page-content">
                    <WorkspaceErrorBoundary key={currentPage} onBack={() => navigateTo('dashboard')}>
                      <Suspense fallback={<div className="v2-page-skeleton" role="status" aria-busy="true" aria-label="Đang tải chức năng…"><span className="sr-only">Đang tải chức năng…</span><span className="v2-skel-bar is-short" /><span className="v2-skel-bar" /><span className="v2-skel-bar" /></div>}>
                        {renderFeaturePage()}
                      </Suspense>
                    </WorkspaceErrorBoundary>
                  </div>
                </>
              )}
            </section>
          )}
          <footer className="app-footer">
            <span>{BRAND_NAME} · {BRAND_SUBTITLE}</span>
            <div className="app-footer-links">
              <button
                type="button"
                className="app-footer-link"
                onClick={() => navigateTo('support-center')}
              >
                Trung tâm hỗ trợ
              </button>
              <span aria-hidden="true">·</span>
              <span>{getRoleLabel(session.user.role)}</span>
            </div>
          </footer>
        </main>
      </div>
      {session.user.role !== 'ADMIN' && (
        <Suspense fallback={null}>
          <FloatingSupportWidget
            accessToken={session.accessToken}
            role={session.user.role as 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'}
            onNavigate={(page) => {
              navigateTo(page)
              setIsMobileNavOpen(false)
            }}
          />
        </Suspense>
      )}
    </div>
  ) : publicPath !== '/login' && publicPath !== '/register' ? (
    <PublicSite
      route={parsePublicRoute(publicPath)}
      onNavigate={navigatePublic}
      onOpenAuth={(authMode) => navigatePublic(authMode === 'register' ? '/register' : '/login')}
      themePreference={themePreference}
      onChangeTheme={setThemePreference}
    />
  ) : (
    <main className="auth-page auth-page-redesign">
      <div className="auth-toolbar">
        <a
          className="auth-brand"
          href="/"
          aria-label={`Về trang chủ ${BRAND_NAME}`}
          onClick={(event) => {
            event.preventDefault()
            navigatePublic('/')
          }}
        >
          <BrandLogoMark />
          <span><strong>{BRAND_SHORT_UPPER}</strong><small>← Trang chủ</small></span>
        </a>
        <ThemeToggle preference={themePreference} onChange={setThemePreference} />
      </div>
      <div className="auth-layout v2-auth-split">
        <section className="v2-auth-visual" aria-label={`Hình ảnh ${BRAND_NAME}`}>
          <div className="v2-auth-media-frame v2-image-reveal-once">
            <img
              src={AUTH_HERO_VISUAL.src}
              alt={AUTH_HERO_VISUAL.alt}
              width={AUTH_HERO_VISUAL.width}
              height={AUTH_HERO_VISUAL.height}
              fetchPriority="high"
              decoding="async"
              className="v2-auth-hero-img"
            />
          </div>
          <div className="v2-auth-visual-scrim" aria-hidden="true" />
          <div className="v2-auth-visual-copy">
            <h2>Learn. Connect. Grow.</h2>
          </div>
        </section>
        <section className="auth-card auth-card-redesign v2-auth-card" aria-labelledby="page-title">
          <div className="v2-auth-mode-tabs mode-switch" role="tablist" aria-label="Chọn biểu mẫu xác thực">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`v2-auth-mode-tab${mode === 'login' ? ' is-active' : ''}`}
              onClick={() => {
                if (mode !== 'login') toggleMode()
              }}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`v2-auth-mode-tab text-button${mode === 'register' ? ' is-active' : ''}`}
              onClick={() => {
                if (mode !== 'register') toggleMode()
              }}
            >
              Đăng ký
            </button>
          </div>
          <div className="v2-auth-form-stage" key={mode}>
            <h1 id="page-title" ref={pageTitleRef} tabIndex={-1}>
              {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản học viên'}
            </h1>
            {notice && <p className="success-message" role="status">{notice}</p>}
            <form className="login-form" onSubmit={handleSubmit}>
              {mode === 'register' && (
                <>
                  <label htmlFor="fullName">Họ và tên <span className="required-mark" aria-hidden="true">*</span></label>
                  <input
                    id="fullName"
                    type="text"
                    autoComplete="name"
                    placeholder="Nguyễn Minh Anh"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    minLength={2}
                    maxLength={100}
                    required
                  />
                  <label htmlFor="phone">Số điện thoại (không bắt buộc)</label>
                  <input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="0901 234 567"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    maxLength={20}
                  />
                </>
              )}
              <label htmlFor="email">Email <span className="required-mark" aria-hidden="true">*</span></label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="ban@example.com"
                maxLength={254}
                required
              />
              <label htmlFor="password">Mật khẩu <span className="required-mark" aria-hidden="true">*</span></label>
              <div className="password-input-wrap">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Ít nhất 8 ký tự"
                  minLength={8}
                  maxLength={100}
                  required
                />
                <button
                  className="password-toggle-button"
                  type="button"
                  aria-pressed={showPassword}
                  title={showPassword ? 'Ẩn ký tự' : 'Hiện ký tự'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
              {error && <p className="error-message" role="alert">{error}</p>}
              <button className="primary-button" type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? 'Đang xử lý…'
                  : mode === 'login'
                    ? 'Đăng nhập'
                    : 'Tạo tài khoản'}
              </button>
            </form>
          </div>
        </section>
      </div>
      <p className="page-caption">{BRAND_NAME} · {BRAND_TAGLINE}</p>
    </main>
  )
}

export default App
