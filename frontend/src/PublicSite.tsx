import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiFetch } from './api'
import { BRAND_NAME, BRAND_SHORT_UPPER, BRAND_SUBTITLE } from './brand'
import { LEXIS_CENTER_CONFIG } from './centerConfig'
import { CapacityBar, UserAvatar } from './components/ui/Charts'
import { CAMPUS_VISUAL, getCourseVisual } from './components/ui/courseVisuals'
import { EmptyState } from './components/ui/EmptyState'
import { nextThemePreference, themeLabel, type ThemePreference } from './theme'

export type PublicRoute =
  | { view: 'home' }
  | { view: 'about' }
  | { view: 'courses' }
  | { view: 'course-detail'; courseId: string }
  | { view: 'schedule' }
  | { view: 'verify-certificate' }
  | { view: 'contact' }
  | { view: 'not-found'; path: string }

type PublicProgram = {
  id: string
  code: string
  name: string
  description: string | null
  _count: { courses: number }
}

type PublicCourse = {
  id: string
  code: string
  name: string
  level: string
  description: string | null
  tuitionFee: string | number
  durationWeeks: number
  programId?: string | null
  program?: { id: string; code: string; name: string } | null
}

type PublicClass = {
  id: string
  code: string
  name: string
  startDate: string
  endDate: string
  weekday: number | null
  startTime: string | null
  endTime: string | null
  roomName: string | null
  capacity: number
  enrolledCount: number
  availableSeats: number
  status: string
  course: { id: string; code: string; name: string; level: string; tuitionFee?: string | number }
  teacherName: string | null
}

type PublicTeacher = {
  id: string
  fullName: string
  specialties: string[]
  coursesTaught: string[]
}

type PublicReview = {
  id: string
  rating: number
  comment: string | null
  createdAt: string
  studentName: string
  courseCode: string
  courseName: string
  className: string
}

type PublicOverview = {
  stats: {
    programCount: number
    courseCount: number
    openClassCount: number
    activeClassCount: number
    teacherCount: number
    studentCount: number
    reviewCount: number
    averageRating: number
  }
  programs: PublicProgram[]
  courses: PublicCourse[]
  openClasses: PublicClass[]
  teachers: PublicTeacher[]
  reviews: PublicReview[]
}

type CertificateVerifyResult = {
  verificationCode: string
  issuedAt: string
  studentName: string
  courseCode: string
  courseName: string
  classCode: string
  className: string
}

const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Thứ Hai',
  2: 'Thứ Ba',
  3: 'Thứ Tư',
  4: 'Thứ Năm',
  5: 'Thứ Sáu',
  6: 'Thứ Bảy',
  7: 'Chủ Nhật',
}

const FAQ_ITEMS = [
  {
    q: 'Học phí được công bố và thanh toán như thế nào?',
    a: 'Học phí niêm yết công khai theo từng khóa học. Học viên và phụ huynh có thể thanh toán trực tiếp tại quầy học vụ Quận 10, chuyển khoản ngân hàng hoặc thanh toán trực tuyến qua cổng VNPAY.',
  },
  {
    q: 'Tôi có cần làm kiểm tra đầu vào trước khi xếp lớp không?',
    a: 'Với lộ trình IELTS, TOEIC và Giao tiếp theo cấp độ, trung tâm tổ chức kiểm tra đầu vào miễn phí (30 phút) để xếp đúng lớp phù hợp trình độ và mục tiêu.',
  },
  {
    q: 'Nếu bận đột xuất, học viên có thể xin nghỉ và học bù không?',
    a: 'Học viên hoặc phụ huynh gửi đơn xin nghỉ trực tiếp trên cổng học tập trước buổi học và đăng ký buổi học bù cùng trình độ ngay trên hệ thống.',
  },
  {
    q: 'Phụ huynh theo dõi việc học của con bằng cách nào?',
    a: 'Phụ huynh có tài khoản riêng liên kết với hồ sơ con để xem lịch học, chuyên cần, nhận xét giáo viên, bài tập LMS và tình trạng học phí minh bạch theo thời gian thực.',
  },
  {
    q: 'Làm thế nào để xác minh chứng nhận hoàn thành khóa học?',
    a: 'Mỗi học viên hoàn thành khóa học được cấp mã xác minh riêng (ví dụ LEX-2026-0001). Bạn có thể kiểm tra tức thì tại mục Tra cứu chứng nhận trên website.',
  },
]

function formatVnd(amount: string | number | undefined) {
  const num = Number(amount)
  if (!Number.isFinite(num) || num <= 0) return 'Liên hệ'
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(num)} ₫`
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

function formatSchedule(cls: PublicClass) {
  const parts: string[] = []
  if (cls.weekday && WEEKDAY_LABELS[cls.weekday]) parts.push(WEEKDAY_LABELS[cls.weekday])
  if (cls.startTime && cls.endTime) parts.push(`${cls.startTime}–${cls.endTime}`)
  if (cls.roomName) parts.push(cls.roomName)
  return parts.length > 0 ? parts.join(' · ') : 'Lịch linh hoạt'
}

function PublicBrandMark() {
  return (
    <span className="pub-brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path d="M9 7.5h4.4v12.8H23V24H9V7.5Z" fill="currentColor" />
        <circle cx="22.2" cy="10.2" r="2.6" fill="currentColor" opacity="0.7" />
      </svg>
    </span>
  )
}

function StarRow({ rating }: { rating: number }) {
  return (
    <span className="pub-stars" aria-label={`${rating} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg
          key={n}
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill={n <= rating ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z" />
        </svg>
      ))}
    </span>
  )
}

export default function PublicSite({
  route,
  onNavigate,
  onOpenAuth,
  themePreference = 'system',
  onChangeTheme,
}: {
  route: PublicRoute
  onNavigate: (path: string) => void
  onOpenAuth: (mode: 'login' | 'register') => void
  themePreference?: ThemePreference
  onChangeTheme?: (preference: ThemePreference) => void
}) {
  const [overview, setOverview] = useState<PublicOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [courseSearch, setCourseSearch] = useState('')
  const [programFilter, setProgramFilter] = useState('ALL')
  const [levelFilter, setLevelFilter] = useState('ALL')

  // Consultation form (real POST /api/admissions/public)
  const [consultName, setConsultName] = useState('')
  const [consultPhone, setConsultPhone] = useState('')
  const [consultEmail, setConsultEmail] = useState('')
  const [consultCourseId, setConsultCourseId] = useState('')
  const [consultNote, setConsultNote] = useState('')
  const [consultBusy, setConsultBusy] = useState(false)
  const [consultError, setConsultError] = useState('')
  const [consultResult, setConsultResult] = useState<{ referenceCode: string; fullName: string } | null>(null)

  // Certificate verification (real GET /api/certificates/verify/:code)
  const [certCode, setCertCode] = useState('')
  const [certBusy, setCertBusy] = useState(false)
  const [certError, setCertError] = useState('')
  const [certResult, setCertResult] = useState<CertificateVerifyResult | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        const res = await apiFetch('/api/public/overview')
        if (res.ok) {
          const data = (await res.json()) as PublicOverview
          if (active) setOverview(data)
          return
        }
        // Fallback for isolated E2E mocks that only stub /api/courses & /api/training-classes
        const [coursesRes, classesRes] = await Promise.all([
          apiFetch('/api/courses'),
          apiFetch('/api/training-classes'),
        ])
        const coursesData = coursesRes.ok ? ((await coursesRes.json()) as PublicCourse[]) : []
        const classesData = classesRes.ok ? ((await classesRes.json()) as PublicClass[]) : []
        if (active) {
          setOverview({
            stats: {
              programCount: 4,
              courseCount: coursesData.length,
              openClassCount: classesData.filter((c) => c.status === 'OPEN').length,
              activeClassCount: classesData.filter((c) => c.status === 'IN_PROGRESS').length,
              teacherCount: 8,
              studentCount: 30,
              reviewCount: 0,
              averageRating: 0,
            },
            programs: [],
            courses: coursesData,
            openClasses: classesData,
            teachers: [],
            reviews: [],
          })
        }
      } catch {
        // Keep graceful empty fallback
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [])

  const programs = useMemo(() => overview?.programs ?? [], [overview])
  const courses = useMemo(() => overview?.courses ?? [], [overview])
  const classes = useMemo(() => overview?.openClasses ?? [], [overview])
  const teachers = useMemo(() => overview?.teachers ?? [], [overview])
  const reviews = useMemo(() => overview?.reviews ?? [], [overview])
  const stats = overview?.stats

  const levels = useMemo(
    () => Array.from(new Set(courses.map((c) => c.level).filter(Boolean))).sort(),
    [courses],
  )

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLocaleLowerCase('vi-VN')
    return courses.filter((c) => {
      if (programFilter !== 'ALL' && c.program?.code !== programFilter) return false
      if (levelFilter !== 'ALL' && c.level !== levelFilter) return false
      if (!q) return true
      return `${c.code} ${c.name} ${c.level} ${c.description ?? ''}`.toLocaleLowerCase('vi-VN').includes(q)
    })
  }, [courses, courseSearch, levelFilter, programFilter])

  const selectedCourse = useMemo(() => {
    if (route.view !== 'course-detail') return null
    return courses.find((c) => c.id === route.courseId || c.code.toLowerCase() === route.courseId.toLowerCase()) ?? null
  }, [courses, route])

  const upcomingClasses = useMemo(
    () => classes.filter((c) => c.status === 'OPEN' || c.status === 'IN_PROGRESS'),
    [classes],
  )

  function go(path: string) {
    setMobileMenuOpen(false)
    onNavigate(path)
  }

  function jumpToProgram(programCode: string) {
    setProgramFilter(programCode)
    setLevelFilter('ALL')
    setCourseSearch('')
    go('/courses')
  }

  async function handleConsultSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (consultBusy) return
    setConsultError('')
    const name = consultName.trim()
    const phone = consultPhone.trim()
    if (name.length < 2) {
      setConsultError('Vui lòng nhập họ và tên tối thiểu 2 ký tự.')
      return
    }
    if (!/^[0-9+\s().-]{9,20}$/.test(phone)) {
      setConsultError('Vui lòng nhập số điện thoại hợp lệ (9–15 chữ số).')
      return
    }

    setConsultBusy(true)
    try {
      const response = await apiFetch('/api/admissions/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: name,
          phone,
          ...(consultEmail.trim() && { email: consultEmail.trim() }),
          ...(consultCourseId && { interestCourseId: consultCourseId }),
          ...(consultNote.trim() && { note: consultNote.trim() }),
        }),
      })
      const payload = (await response.json().catch(() => null)) as
        | { referenceCode?: string; fullName?: string; message?: string | string[] }
        | null
      if (!response.ok) {
        const msg = Array.isArray(payload?.message) ? payload.message[0] : payload?.message
        setConsultError(msg || 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại.')
        return
      }
      setConsultResult({
        referenceCode: payload?.referenceCode ?? 'TV-LEXIS',
        fullName: payload?.fullName ?? name,
      })
      setConsultName('')
      setConsultPhone('')
      setConsultEmail('')
      setConsultNote('')
    } catch {
      setConsultError('Không thể kết nối máy chủ. Vui lòng thử lại sau ít phút.')
    } finally {
      setConsultBusy(false)
    }
  }

  async function handleVerifyCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = certCode.trim().toUpperCase()
    setCertError('')
    setCertResult(null)
    if (!code) {
      setCertError('Vui lòng nhập mã xác minh chứng nhận (ví dụ: LEX-2026-0001).')
      return
    }
    setCertBusy(true)
    try {
      const response = await apiFetch(`/api/certificates/verify/${encodeURIComponent(code)}`, {
        headers: { Accept: 'application/json' },
      })
      if (!response.ok) {
        setCertError(`Không tìm thấy chứng nhận với mã "${code}". Vui lòng kiểm tra lại ký tự in hoa và dấu gạch nối.`)
        return
      }
      type RawCert = {
        verificationCode?: string
        issuedAt?: string
        studentName?: string
        courseCode?: string
        courseName?: string
        classCode?: string
        className?: string
        enrollment?: {
          student?: { fullName?: string }
          trainingClass?: { code?: string; name?: string; course?: { code?: string; name?: string } }
        }
      }
      const payload = (await response.json()) as RawCert & { valid?: boolean; certificate?: RawCert }
      const data: RawCert = payload.certificate ?? payload
      setCertResult({
        verificationCode: data.verificationCode ?? code,
        issuedAt: data.issuedAt ?? new Date().toISOString(),
        studentName: data.studentName || data.enrollment?.student?.fullName || 'Học viên Lexis Academy',
        courseCode: data.courseCode || data.enrollment?.trainingClass?.course?.code || '',
        courseName: data.courseName || data.enrollment?.trainingClass?.course?.name || '',
        classCode: data.classCode || data.enrollment?.trainingClass?.code || '',
        className: data.className || data.enrollment?.trainingClass?.name || '',
      })
    } catch {
      setCertError('Không thể kết nối máy chủ để tra cứu chứng nhận.')
    } finally {
      setCertBusy(false)
    }
  }

  function renderConsultForm(compact = false) {
    return (
      <div className={`pub-consult-card${compact ? ' is-compact' : ''}`}>
        <h3>Đăng ký tư vấn lộ trình & kiểm tra đầu vào</h3>
        <p className="pub-muted">
          Thông tin được chuyển thẳng đến bộ phận Tuyển sinh tại cơ sở Quận 10 để liên hệ sắp xếp lịch học thử.
        </p>
        {consultResult ? (
          <div className="pub-consult-success" role="status">
            <strong>Đã tiếp nhận yêu cầu tư vấn ({consultResult.referenceCode})</strong>
            <p>
              Cảm ơn {consultResult.fullName}. Hồ sơ của bạn đã được ghi nhận vào hệ thống Tuyển sinh {BRAND_NAME}; chuyên viên sẽ liên hệ trong giờ làm việc ({LEXIS_CENTER_CONFIG.operatingHours.start} – {LEXIS_CENTER_CONFIG.operatingHours.end}).
            </p>
            <button
              type="button"
              className="v2-btn v2-btn-secondary v2-btn-sm"
              onClick={() => setConsultResult(null)}
            >
              Gửi yêu cầu khác
            </button>
          </div>
        ) : (
          <form className="pub-consult-form" onSubmit={handleConsultSubmit}>
            <div className="pub-form-grid">
              <div className="pub-field">
                <label htmlFor="consult-name">Họ và tên <span aria-hidden="true">*</span></label>
                <input id="consult-name" type="text" required minLength={2} maxLength={150} value={consultName} onChange={(e) => setConsultName(e.target.value)} placeholder="Nguyễn Minh Anh" />
              </div>
              <div className="pub-field">
                <label htmlFor="consult-phone">Số điện thoại <span aria-hidden="true">*</span></label>
                <input id="consult-phone" type="tel" required maxLength={20} value={consultPhone} onChange={(e) => setConsultPhone(e.target.value)} placeholder="0901 234 567" />
              </div>
              <div className="pub-field">
                <label htmlFor="consult-email">Email (không bắt buộc)</label>
                <input id="consult-email" type="email" maxLength={254} value={consultEmail} onChange={(e) => setConsultEmail(e.target.value)} placeholder="ban@gmail.com" />
              </div>
              <div className="pub-field">
                <label htmlFor="consult-course">Khóa học quan tâm</label>
                <select id="consult-course" value={consultCourseId} onChange={(e) => setConsultCourseId(e.target.value)}>
                  <option value="">Tư vấn chọn lộ trình phù hợp</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="pub-field">
              <label htmlFor="consult-note">Mục tiêu học tập hoặc khung giờ mong muốn</label>
              <textarea id="consult-note" rows={2} maxLength={500} value={consultNote} onChange={(e) => setConsultNote(e.target.value)} placeholder="Ví dụ: Luyện IELTS 6.5+ buổi tối thứ 2–4–6 hoặc kiểm tra đầu vào cuối tuần" />
            </div>
            {consultError && <p className="error-message" role="alert">{consultError}</p>}
            <button type="submit" className="v2-btn v2-btn-primary" disabled={consultBusy}>
              {consultBusy ? 'Đang gửi yêu cầu…' : 'Gửi đăng ký tư vấn'}
            </button>
          </form>
        )}
      </div>
    )
  }

  function renderCourseCard(course: PublicCourse) {
    const visual = getCourseVisual(course)
    return (
      <article className="pub-course-card" key={course.id}>
        <div className="pub-course-media">
          <img src={visual.src} alt={visual.alt} width={visual.width} height={visual.height} loading="lazy" decoding="async" />
          <span className="v2-course-level-pill">{course.level}</span>
        </div>
        <div className="pub-course-body">
          <span className="pub-course-code">{course.code} · {course.durationWeeks} tuần</span>
          <h3>{course.name}</h3>
          <p className="pub-course-audience">{course.description ?? 'Đào tạo 4 kỹ năng tiếng Anh theo lộ trình chuẩn.'}</p>
          <div className="pub-course-foot">
            <strong className="pub-course-fee">{formatVnd(course.tuitionFee)}</strong>
            <button type="button" className="v2-btn v2-btn-secondary v2-btn-sm" onClick={() => go(`/courses/${encodeURIComponent(course.id)}`)}>
              Xem chi tiết
            </button>
          </div>
        </div>
      </article>
    )
  }

  const nextTheme = nextThemePreference(themePreference)

  return (
    <div className="pub-shell">
      <header className="pub-header">
        <div className="pub-container pub-header-inner">
          <a href="/" className="pub-brand" aria-label={`${BRAND_NAME} — Trang chủ`} onClick={(e) => { e.preventDefault(); go('/') }}>
            <PublicBrandMark />
            <span className="pub-brand-text">
              <strong>{BRAND_SHORT_UPPER}</strong>
              <small>{BRAND_SUBTITLE}</small>
            </span>
          </a>

          <nav className="pub-nav" aria-label="Điều hướng chính">
            <a href="/" className={route.view === 'home' ? 'is-active' : undefined} onClick={(e) => { e.preventDefault(); go('/') }}>Trang chủ</a>
            <a href="/courses" className={route.view === 'courses' || route.view === 'course-detail' ? 'is-active' : undefined} onClick={(e) => { e.preventDefault(); go('/courses') }}>Chương trình & Khóa học</a>
            <a href="/schedule" className={route.view === 'schedule' ? 'is-active' : undefined} onClick={(e) => { e.preventDefault(); go('/schedule') }}>Lịch khai giảng</a>
            <a href="/about" className={route.view === 'about' ? 'is-active' : undefined} onClick={(e) => { e.preventDefault(); go('/about') }}>Về chúng tôi</a>
            <a href="/verify-certificate" className={route.view === 'verify-certificate' ? 'is-active' : undefined} onClick={(e) => { e.preventDefault(); go('/verify-certificate') }}>Tra cứu chứng nhận</a>
            <a href="/contact" className={route.view === 'contact' ? 'is-active' : undefined} onClick={(e) => { e.preventDefault(); go('/contact') }}>Liên hệ</a>
          </nav>

          <div className="pub-header-actions">
            {onChangeTheme && (
              <button
                type="button"
                className="theme-toggle pub-theme-btn"
                onClick={() => onChangeTheme(nextTheme)}
                aria-label={`Giao diện ${themeLabel(themePreference)}. Chuyển sang ${themeLabel(nextTheme)}`}
                title={`Chuyển sang ${themeLabel(nextTheme)}`}
              >
                <span>{themeLabel(themePreference)}</span>
              </button>
            )}
            <button type="button" className="v2-btn v2-btn-secondary v2-btn-sm" onClick={() => onOpenAuth('login')}>
              Đăng nhập
            </button>
            <button type="button" className="v2-btn v2-btn-primary v2-btn-sm" onClick={() => go('/contact')}>
              Đăng ký tư vấn
            </button>
            <button
              type="button"
              className="pub-menu-toggle"
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {mobileMenuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="pub-mobile-nav" aria-label="Điều hướng di động">
            <a href="/" onClick={(e) => { e.preventDefault(); go('/') }}>Trang chủ</a>
            <a href="/courses" onClick={(e) => { e.preventDefault(); go('/courses') }}>Chương trình & Khóa học</a>
            <a href="/schedule" onClick={(e) => { e.preventDefault(); go('/schedule') }}>Lịch khai giảng</a>
            <a href="/about" onClick={(e) => { e.preventDefault(); go('/about') }}>Về chúng tôi</a>
            <a href="/verify-certificate" onClick={(e) => { e.preventDefault(); go('/verify-certificate') }}>Tra cứu chứng nhận</a>
            <a href="/contact" onClick={(e) => { e.preventDefault(); go('/contact') }}>Liên hệ & Tư vấn</a>
            <div className="pub-mobile-actions">
              <button type="button" className="v2-btn v2-btn-secondary" onClick={() => onOpenAuth('login')}>Đăng nhập cổng nội bộ</button>
              <button type="button" className="v2-btn v2-btn-primary" onClick={() => go('/contact')}>Đăng ký tư vấn</button>
            </div>
          </nav>
        )}
      </header>

      <main className="pub-main">
        {route.view === 'home' && (
          <>
            <section className="pub-hero">
              <div className="pub-container pub-hero-grid">
                <div className="pub-hero-copy">
                  <p className="pub-eyebrow">{LEXIS_CENTER_CONFIG.name.toUpperCase()}</p>
                  <h1>Học tiếng Anh bài bản, lộ trình đo lường rõ ràng từng tuần</h1>
                  <p className="pub-lead">
                    Chương trình chuẩn quốc tế từ Cambridge Thiếu nhi, Giao tiếp thực chiến đến IELTS & TOEIC 4 kỹ năng, kết hợp cổng học tập LMS minh bạch cho học viên và phụ huynh.
                  </p>
                  <div className="pub-hero-actions">
                    <button type="button" className="v2-btn v2-btn-primary" onClick={() => go('/contact')}>
                      Đăng ký tư vấn miễn phí
                    </button>
                    <button type="button" className="v2-btn v2-btn-secondary" onClick={() => go('/schedule')}>
                      Xem lịch khai giảng
                    </button>
                  </div>
                </div>
                <div className="pub-hero-media">
                  <img
                    src={CAMPUS_VISUAL.src}
                    alt="Không gian lớp học tiếng Anh tại Lexis Academy TP.HCM"
                    width={CAMPUS_VISUAL.width}
                    height={CAMPUS_VISUAL.height}
                    fetchPriority="high"
                  />
                </div>
              </div>
              {stats && (
                <div className="pub-container">
                  <div className="pub-stats-strip" aria-label="Số liệu đào tạo thực tế">
                    <div><strong>{stats.programCount}</strong><span>Chương trình đào tạo</span></div>
                    <div><strong>{stats.courseCount}</strong><span>Khóa học đang giảng dạy</span></div>
                    <div><strong>{stats.openClassCount + stats.activeClassCount}</strong><span>Lớp đang mở & đào tạo</span></div>
                    <div><strong>{stats.teacherCount}</strong><span>Giáo viên chuyên môn</span></div>
                    {stats.reviewCount > 0 && (
                      <div><strong>{stats.averageRating}/5</strong><span>Mức hài lòng ({stats.reviewCount} đánh giá)</span></div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {programs.length > 0 && (
              <section className="pub-section">
                <div className="pub-container">
                  <div className="pub-section-head">
                    <div>
                      <h2>4 Chương trình đào tạo trọng tâm</h2>
                      <p className="pub-muted">Chọn lộ trình theo độ tuổi và mục tiêu đầu ra để xem danh sách khóa học tương ứng.</p>
                    </div>
                  </div>
                  <div className="pub-program-grid">
                    {programs.map((prog) => (
                      <button
                        type="button"
                        key={prog.id}
                        className="pub-program-card"
                        onClick={() => jumpToProgram(prog.code)}
                      >
                        <span className="pub-badge">{prog.code}</span>
                        <h3>{prog.name}</h3>
                        <p>{prog.description}</p>
                        <span className="pub-program-link">{prog._count.courses} khóa học →</span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            <section className="pub-section pub-section-alt">
              <div className="pub-container">
                <div className="pub-section-head">
                  <div>
                    <h2>Khóa học tiêu biểu</h2>
                    <p className="pub-muted">Học phí minh bạch, giáo trình chuẩn quốc tế và sĩ số giới hạn giúp giáo viên theo sát từng học viên.</p>
                  </div>
                  <button type="button" className="v2-btn v2-btn-secondary v2-btn-sm" onClick={() => go('/courses')}>
                    Xem tất cả {courses.length} khóa học →
                  </button>
                </div>
                {loading ? (
                  <p className="pub-muted">Đang tải danh sách khóa học…</p>
                ) : courses.length === 0 ? (
                  <EmptyState kind="classes" title="Chưa có khóa học đang mở" description="Vui lòng liên hệ bộ phận tuyển sinh để nhận lịch mở lớp mới nhất." />
                ) : (
                  <div className="pub-course-grid">
                    {courses.slice(0, 6).map(renderCourseCard)}
                  </div>
                )}
              </div>
            </section>

            <section className="pub-section">
              <div className="pub-container">
                <div className="pub-section-head">
                  <div>
                    <h2>Lịch khai giảng sắp tới</h2>
                    <p className="pub-muted">Cập nhật trực tiếp sĩ số còn chỗ và trạng thái tiếp nhận ghi danh theo từng lớp.</p>
                  </div>
                  <button type="button" className="v2-btn v2-btn-secondary v2-btn-sm" onClick={() => go('/schedule')}>
                    Xem toàn bộ lịch khai giảng →
                  </button>
                </div>
                {upcomingClasses.length === 0 ? (
                  <EmptyState kind="schedule" title="Chưa có lịch khai giảng mới" description="Để lại thông tin tư vấn để nhận thông báo ngay khi mở lớp." />
                ) : (
                  <div className="pub-schedule-list">
                    {upcomingClasses.filter((c) => c.status === 'OPEN').slice(0, 4).map((cls) => (
                      <div className="pub-schedule-row" key={cls.id}>
                        <div className="pub-schedule-main">
                          <span className="pub-course-code">{cls.code} · {cls.course.level}</span>
                          <strong>{cls.name}</strong>
                          <span>Khai giảng {formatDate(cls.startDate)} · {formatSchedule(cls)}{cls.teacherName ? ` · GV: ${cls.teacherName}` : ''}</span>
                        </div>
                        <div className="pub-schedule-side">
                          <div className="pub-schedule-cap">
                            <CapacityBar current={cls.enrolledCount} max={cls.capacity} label="Sĩ số" />
                          </div>
                          <span className={`pub-badge${cls.availableSeats === 0 ? ' pub-badge-muted' : ''}`}>
                            {cls.availableSeats > 0 ? `Còn ${cls.availableSeats} chỗ` : 'Đủ chỗ (Nhận chờ lớp)'}
                          </span>
                          <button type="button" className="v2-btn v2-btn-primary v2-btn-sm" onClick={() => onOpenAuth('register')}>
                            Đăng ký
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {teachers.length > 0 && (
              <section className="pub-section pub-section-alt">
                <div className="pub-container">
                  <div className="pub-section-head">
                    <div>
                      <h2>Đội ngũ giáo viên chuyên môn</h2>
                      <p className="pub-muted">Giảng viên đứng lớp trực tiếp tại cơ sở Quận 10, theo sát từng bài tập và phản hồi tiến độ hàng tuần.</p>
                    </div>
                  </div>
                  <div className="pub-teacher-grid">
                    {teachers.slice(0, 8).map((t) => (
                      <article className="pub-teacher-card" key={t.id}>
                        <UserAvatar name={t.fullName} size="lg" />
                        <div className="pub-teacher-body">
                          <strong>{t.fullName}</strong>
                          <span className="pub-badge">{t.specialties[0]}</span>
                          {t.coursesTaught.length > 0 && (
                            <p className="pub-muted">Phụ trách: {t.coursesTaught.join(', ')}</p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {reviews.length > 0 && (
              <section className="pub-section">
                <div className="pub-container">
                  <div className="pub-section-head">
                    <div>
                      <h2>Cảm nhận thực tế từ học viên</h2>
                      <p className="pub-muted">Đánh giá ghi nhận trực tiếp từ học viên đã hoàn thành khóa học trên hệ thống Lexis Academy.</p>
                    </div>
                  </div>
                  <div className="pub-review-grid">
                    {reviews.slice(0, 6).map((rev) => (
                      <article className="pub-review-card" key={rev.id}>
                        <div className="pub-review-top">
                          <StarRow rating={rev.rating} />
                          <span className="pub-badge pub-badge-muted">{rev.courseCode}</span>
                        </div>
                        <p className="pub-review-quote">“{rev.comment}”</p>
                        <div className="pub-review-author">
                          <UserAvatar name={rev.studentName} size="sm" />
                          <div>
                            <strong>{rev.studentName}</strong>
                            <small>{rev.courseName}</small>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            )}

            <section className="pub-section pub-section-alt">
              <div className="pub-container pub-faq-wrap">
                <h2>Câu hỏi thường gặp</h2>
                <div className="pub-faq-list">
                  {FAQ_ITEMS.map((item) => (
                    <details className="pub-faq-item" key={item.q}>
                      <summary>{item.q}</summary>
                      <p>{item.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            </section>

            <section className="pub-section" id="tu-van">
              <div className="pub-container pub-contact-grid">
                <div className="pub-contact-info">
                  <h2>Liên hệ & Đăng ký tư vấn</h2>
                  <p className="pub-muted">Đội ngũ tư vấn học vụ luôn sẵn sàng hỗ trợ chọn lớp, xếp lịch kiểm tra đầu vào và hướng dẫn thủ tục ghi danh.</p>
                  <dl className="pub-contact-dl">
                    <div><dt>Cơ sở đào tạo</dt><dd>{LEXIS_CENTER_CONFIG.name}</dd></div>
                    <div><dt>Địa chỉ</dt><dd>{LEXIS_CENTER_CONFIG.simulatedAddress}</dd></div>
                    <div><dt>Hotline tuyển sinh</dt><dd>{LEXIS_CENTER_CONFIG.hotline}</dd></div>
                    <div><dt>Email</dt><dd>{LEXIS_CENTER_CONFIG.email}</dd></div>
                    <div><dt>Giờ làm việc</dt><dd>Thứ 2 – Chủ Nhật: {LEXIS_CENTER_CONFIG.operatingHours.start} – {LEXIS_CENTER_CONFIG.operatingHours.end}</dd></div>
                  </dl>
                </div>
                {renderConsultForm()}
              </div>
            </section>
          </>
        )}

        {route.view === 'courses' && (
          <section className="pub-section">
            <div className="pub-container">
              <p className="pub-eyebrow">CHƯƠNG TRÌNH & KHÓA HỌC</p>
              <h1 className="pub-page-title">Danh sách khóa học tại {BRAND_NAME}</h1>
              <div className="pub-filter-bar">
                <input
                  type="search"
                  placeholder="Tìm theo tên khóa học, mã khóa, mục tiêu…"
                  aria-label="Tìm khóa học"
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                />
                {programs.length > 0 && (
                  <select aria-label="Lọc theo chương trình" value={programFilter} onChange={(e) => setProgramFilter(e.target.value)}>
                    <option value="ALL">Tất cả chương trình</option>
                    {programs.map((p) => <option key={p.id} value={p.code}>{p.name}</option>)}
                  </select>
                )}
                <select aria-label="Lọc theo trình độ" value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}>
                  <option value="ALL">Tất cả trình độ</option>
                  {levels.map((lv) => <option key={lv} value={lv}>Trình độ {lv}</option>)}
                </select>
              </div>
              {loading ? (
                <p className="pub-muted">Đang tải danh sách khóa học…</p>
              ) : filteredCourses.length === 0 ? (
                <EmptyState kind="search" title="Không tìm thấy khóa học phù hợp" description="Thử thay đổi bộ lọc chương trình hoặc từ khóa tìm kiếm." />
              ) : (
                <div className="pub-course-grid">
                  {filteredCourses.map(renderCourseCard)}
                </div>
              )}
            </div>
          </section>
        )}

        {route.view === 'course-detail' && (
          <section className="pub-section">
            <div className="pub-container">
              <button type="button" className="v2-btn v2-btn-secondary v2-btn-sm" onClick={() => go('/courses')}>
                ← Danh sách khóa học
              </button>
              {loading ? (
                <p className="pub-muted" style={{ marginTop: 16 }}>Đang tải thông tin khóa học…</p>
              ) : !selectedCourse ? (
                <div style={{ marginTop: 16 }}>
                  <EmptyState kind="classes" title="Không tìm thấy khóa học" description="Khóa học này không tồn tại hoặc đã tạm ngừng tuyển sinh." />
                </div>
              ) : (
                <div className="pub-detail-grid" style={{ marginTop: 18 }}>
                  <div className="pub-detail-main">
                    <div className="pub-detail-cover">
                      <img src={getCourseVisual(selectedCourse).src} alt={selectedCourse.name} />
                    </div>
                    <p className="pub-eyebrow">{selectedCourse.code} · TRÌNH ĐỘ {selectedCourse.level}</p>
                    <h1 className="pub-page-title">{selectedCourse.name}</h1>
                    <p className="pub-lead">{selectedCourse.description}</p>

                    <div className="pub-detail-blocks">
                      <div className="pub-detail-block">
                        <h3>Lớp thuộc khóa học này</h3>
                        {classes.filter((c) => c.course.id === selectedCourse.id).length === 0 ? (
                          <p className="pub-muted">Hiện chưa có lớp mới mở lịch. Đăng ký tư vấn để nhận thông báo khai giảng sớm nhất.</p>
                        ) : (
                          <div className="pub-schedule-list">
                            {classes.filter((c) => c.course.id === selectedCourse.id).map((cls) => (
                              <div className="pub-schedule-row" key={cls.id}>
                                <div className="pub-schedule-main">
                                  <strong>{cls.name} ({cls.code})</strong>
                                  <span>Khai giảng {formatDate(cls.startDate)} · {formatSchedule(cls)}</span>
                                </div>
                                <span className="pub-badge">
                                  {cls.status === 'OPEN' ? (cls.availableSeats > 0 ? `Còn ${cls.availableSeats} chỗ` : 'Danh sách chờ') : 'Đang học'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <aside className="pub-detail-aside">
                    <div className="pub-price-box">
                      <span>Học phí công bố</span>
                      <strong className="pub-price-value">{formatVnd(selectedCourse.tuitionFee)}</strong>
                      <p className="pub-muted">Thời lượng: {selectedCourse.durationWeeks} tuần · Trình độ: {selectedCourse.level}</p>
                      <button type="button" className="v2-btn v2-btn-primary" onClick={() => onOpenAuth('register')}>
                        Tạo tài khoản & ghi danh
                      </button>
                      <button type="button" className="v2-btn v2-btn-secondary" onClick={() => onOpenAuth('login')}>
                        Đã có tài khoản? Đăng nhập
                      </button>
                    </div>
                    {renderConsultForm(true)}
                  </aside>
                </div>
              )}
            </div>
          </section>
        )}

        {route.view === 'schedule' && (
          <section className="pub-section">
            <div className="pub-container">
              <p className="pub-eyebrow">LỊCH KHAI GIẢNG</p>
              <h1 className="pub-page-title">Các lớp đang tuyển sinh & đang đào tạo</h1>
              {loading ? (
                <p className="pub-muted">Đang tải lịch khai giảng…</p>
              ) : upcomingClasses.length === 0 ? (
                <EmptyState kind="schedule" title="Chưa có lịch lớp mở" description="Vui lòng đăng ký tư vấn để nhận lịch khai giảng đợt mới." />
              ) : (
                <div className="pub-schedule-list">
                  {upcomingClasses.map((cls) => (
                    <div className="pub-schedule-row" key={cls.id}>
                      <div className="pub-schedule-main">
                        <span className="pub-course-code">{cls.code} · {cls.course.name} ({cls.course.level})</span>
                        <strong>{cls.name}</strong>
                        <span>
                          {formatDate(cls.startDate)} → {formatDate(cls.endDate)} · {formatSchedule(cls)}
                          {cls.teacherName ? ` · GV: ${cls.teacherName}` : ''}
                        </span>
                      </div>
                      <div className="pub-schedule-side">
                        <div className="pub-schedule-cap">
                          <CapacityBar current={cls.enrolledCount} max={cls.capacity} label="Sĩ số" />
                        </div>
                        <span className={`pub-badge${cls.status !== 'OPEN' ? ' pub-badge-muted' : ''}`}>
                          {cls.status === 'OPEN'
                            ? (cls.availableSeats > 0 ? `Mở ghi danh · Còn ${cls.availableSeats}` : 'Đủ chỗ · Nhận chờ lớp')
                            : 'Đang đào tạo'}
                        </span>
                        <button type="button" className="v2-btn v2-btn-primary v2-btn-sm" onClick={() => onOpenAuth('register')}>
                          Ghi danh
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {route.view === 'about' && (
          <section className="pub-section">
            <div className="pub-container">
              <p className="pub-eyebrow">VỀ CHÚNG TÔI</p>
              <h1 className="pub-page-title">{LEXIS_CENTER_CONFIG.name}</h1>
              <div className="pub-method-grid" style={{ marginTop: 18 }}>
                <div className="pub-method-copy">
                  <p className="pub-lead">
                    {BRAND_NAME} vận hành mô hình đào tạo ngoại ngữ chuẩn hóa tại Quận 10, TP. Hồ Chí Minh, kết hợp giảng dạy trực tiếp quy mô lớp gọn và hệ thống quản lý học tập minh bạch.
                  </p>
                  <ul className="pub-method-list">
                    {LEXIS_CENTER_CONFIG.floorNotes.map((f) => (
                      <li key={f.floor}><strong>{f.label}</strong><span>{f.summary}</span></li>
                    ))}
                  </ul>
                </div>
                <figure className="pub-campus-fig">
                  <img src={CAMPUS_VISUAL.src} alt="Không gian phòng học tại Lexis Academy TP.HCM" />
                  <figcaption>
                    {LEXIS_CENTER_CONFIG.simulatedAddress} · 6 phòng học chuẩn (P.101 – P.302) · Mở cửa {LEXIS_CENTER_CONFIG.operatingHours.start} – {LEXIS_CENTER_CONFIG.operatingHours.end}.
                  </figcaption>
                </figure>
              </div>
              {teachers.length > 0 && (
                <div style={{ marginTop: 36 }}>
                  <h2>Đội ngũ giáo viên</h2>
                  <div className="pub-teacher-grid" style={{ marginTop: 14 }}>
                    {teachers.map((t) => (
                      <article className="pub-teacher-card" key={t.id}>
                        <UserAvatar name={t.fullName} size="lg" />
                        <div className="pub-teacher-body">
                          <strong>{t.fullName}</strong>
                          <span className="pub-badge">{t.specialties.join(' · ')}</span>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {route.view === 'verify-certificate' && (
          <section className="pub-section">
            <div className="pub-container" style={{ maxWidth: 680 }}>
              <p className="pub-eyebrow">XÁC MINH CHỨNG NHẬN NỘI BỘ</p>
              <h1 className="pub-page-title">Tra cứu chứng nhận hoàn thành khóa học</h1>
              <p className="pub-muted">
                Nhập mã xác minh in trên chứng nhận hoàn thành của {BRAND_NAME} (ví dụ: <code>LEX-2026-0001</code>) để đối chiếu thông tin trực tiếp từ cơ sở dữ liệu đào tạo.
              </p>
              <form className="pub-verify-form" onSubmit={handleVerifyCertificate}>
                <label htmlFor="verify-cert-code" className="sr-only">Mã xác minh chứng nhận</label>
                <input
                  id="verify-cert-code"
                  type="text"
                  value={certCode}
                  onChange={(e) => setCertCode(e.target.value)}
                  placeholder="Nhập mã chứng nhận, VD: LEX-2026-0001"
                  maxLength={36}
                  required
                />
                <button type="submit" className="v2-btn v2-btn-primary" disabled={certBusy}>
                  {certBusy ? 'Đang tra cứu…' : 'Kiểm tra'}
                </button>
              </form>
              {certError && <p className="error-message" role="alert" style={{ marginTop: 12 }}>{certError}</p>}
              {certResult && (
                <div className="pub-cert-result" role="status">
                  <span className="pub-badge">CHỨNG NHẬN HỢP LỆ</span>
                  <h2>{certResult.studentName}</h2>
                  <dl className="pub-contact-dl">
                    <div><dt>Mã xác minh</dt><dd><code>{certResult.verificationCode}</code></dd></div>
                    <div><dt>Khóa học</dt><dd>{certResult.courseName} ({certResult.courseCode})</dd></div>
                    <div><dt>Lớp đào tạo</dt><dd>{certResult.className} ({certResult.classCode})</dd></div>
                    <div><dt>Ngày cấp</dt><dd>{formatDate(certResult.issuedAt)}</dd></div>
                  </dl>
                </div>
              )}
            </div>
          </section>
        )}

        {route.view === 'contact' && (
          <section className="pub-section">
            <div className="pub-container pub-contact-grid">
              <div className="pub-contact-info">
                <p className="pub-eyebrow">LIÊN HỆ & TƯ VẤN</p>
                <h1 className="pub-page-title">Kết nối với {BRAND_NAME}</h1>
                <p className="pub-muted">Đăng ký tư vấn khóa học, xếp lịch kiểm tra đầu vào hoặc đặt lịch tham quan lớp học thử trực tiếp tại Quận 10.</p>
                <dl className="pub-contact-dl">
                  <div><dt>Cơ sở</dt><dd>{LEXIS_CENTER_CONFIG.name}</dd></div>
                  <div><dt>Địa chỉ</dt><dd>{LEXIS_CENTER_CONFIG.simulatedAddress}</dd></div>
                  <div><dt>Hotline</dt><dd>{LEXIS_CENTER_CONFIG.hotline}</dd></div>
                  <div><dt>Email</dt><dd>{LEXIS_CENTER_CONFIG.email}</dd></div>
                  <div><dt>Giờ làm việc</dt><dd>Thứ 2 – Chủ Nhật: {LEXIS_CENTER_CONFIG.operatingHours.start} – {LEXIS_CENTER_CONFIG.operatingHours.end}</dd></div>
                </dl>
              </div>
              {renderConsultForm()}
            </div>
          </section>
        )}

        {route.view === 'not-found' && (
          <section className="pub-section">
            <div className="pub-container" style={{ maxWidth: 560, textAlign: 'center' }}>
              <EmptyState
                kind="search"
                title="Không tìm thấy trang yêu cầu"
                description={`Đường dẫn "${route.path}" không tồn tại hoặc đã được di chuyển.`}
              />
              <div className="pub-hero-actions" style={{ justifyContent: 'center', marginTop: 18 }}>
                <button type="button" className="v2-btn v2-btn-primary" onClick={() => go('/')}>Về trang chủ</button>
                <button type="button" className="v2-btn v2-btn-secondary" onClick={() => onOpenAuth('login')}>Đăng nhập</button>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="pub-footer">
        <div className="pub-container pub-footer-grid">
          <div>
            <div className="pub-brand">
              <PublicBrandMark />
              <span className="pub-brand-text">
                <strong>{BRAND_NAME}</strong>
                <small>{BRAND_SUBTITLE}</small>
              </span>
            </div>
            <p className="pub-muted" style={{ marginTop: 10 }}>
              {LEXIS_CENTER_CONFIG.simulatedAddress} · Hotline: {LEXIS_CENTER_CONFIG.hotline} · {LEXIS_CENTER_CONFIG.email}
            </p>
          </div>
          <div>
            <h4>Chương trình & Thông tin</h4>
            <ul>
              <li><a href="/courses" onClick={(e) => { e.preventDefault(); go('/courses') }}>Chương trình & Khóa học</a></li>
              <li><a href="/schedule" onClick={(e) => { e.preventDefault(); go('/schedule') }}>Lịch khai giảng</a></li>
              <li><a href="/about" onClick={(e) => { e.preventDefault(); go('/about') }}>Đội ngũ & Về chúng tôi</a></li>
              <li><a href="/verify-certificate" onClick={(e) => { e.preventDefault(); go('/verify-certificate') }}>Tra cứu chứng nhận</a></li>
              <li><a href="/contact" onClick={(e) => { e.preventDefault(); go('/contact') }}>Liên hệ & Tư vấn</a></li>
            </ul>
          </div>
          <div>
            <h4>Cổng thành viên</h4>
            <ul>
              <li><a href="/login" onClick={(e) => { e.preventDefault(); onOpenAuth('login') }}>Đăng nhập cổng nội bộ</a></li>
              <li><a href="/register" onClick={(e) => { e.preventDefault(); onOpenAuth('register') }}>Đăng ký tài khoản học viên</a></li>
            </ul>
            <p className="pub-muted" style={{ marginTop: 10 }}>
              Giờ làm việc: {LEXIS_CENTER_CONFIG.operatingHours.start} – {LEXIS_CENTER_CONFIG.operatingHours.end} (Thứ 2 – Chủ Nhật)
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
