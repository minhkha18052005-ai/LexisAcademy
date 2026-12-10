import { useEffect, useMemo, useState } from 'react'
import { CapacityBar, UserAvatar } from './components/ui/Charts'
import { EmptyState } from './components/ui/EmptyState'
import { getMyEnrollments, type MyEnrollment } from './enrollments'
import { getMyChildren, type ParentChild } from './parents'
import type { PortalPage } from './portalFeatures'
import {
  formatClassSchedule,
  getAssignedTeachingClasses,
  getManagedTrainingClassPage,
  type ManagedTrainingClass,
  type TeachingClass,
} from './trainingClasses'

type HubTab = 'overview' | 'members' | 'schedule' | 'learning' | 'attendance' | 'grades'

type NormalizedClass = {
  id: string
  code: string
  name: string
  courseName: string
  courseCode: string
  teacherName: string
  scheduleText: string
  roomName: string
  capacity: number
  enrolledCount: number | null
  status: string
  members: Array<{ id: string; fullName: string; email?: string; status: string }>
}

const statusLabels: Record<string, string> = {
  PLANNED: 'Dự kiến',
  OPEN: 'Đang mở đăng ký',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  CONFIRMED: 'Đang học',
  PENDING: 'Chờ xác nhận',
}

export default function ClassHub({
  accessToken,
  role,
  onNavigate,
}: {
  accessToken: string
  role: string
  onNavigate: (page: PortalPage) => void
}) {
  const [classes, setClasses] = useState<NormalizedClass[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [activeTab, setActiveTab] = useState<HubTab>('overview')
  const [memberSearch, setMemberSearch] = useState('')
  const [memberStatus, setMemberStatus] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      if (role === 'ADMIN' || role === 'TRAINING_STAFF') {
        const res = await getManagedTrainingClassPage(accessToken, { page: 1, pageSize: 50 })
        if (!active) return
        setClasses(res.items.map((cls: ManagedTrainingClass) => ({
          id: cls.id,
          code: cls.code,
          name: cls.name,
          courseName: cls.course.name,
          courseCode: cls.course.code,
          teacherName: cls.teacher?.fullName ?? 'Chưa phân công',
          scheduleText: formatClassSchedule(cls) ?? 'Chưa xếp lịch cố định',
          roomName: cls.room?.name ?? cls.roomName ?? 'Chưa gán phòng',
          capacity: cls.capacity,
          enrolledCount: typeof cls.availableSeats === 'number' ? Math.max(0, cls.capacity - cls.availableSeats) : null,
          status: cls.status,
          members: [],
        })))
        return
      }
      if (role === 'TEACHER') {
        const list = await getAssignedTeachingClasses(accessToken)
        if (!active) return
        setClasses(list.map((cls: TeachingClass) => ({
          id: cls.id,
          code: cls.code,
          name: cls.name,
          courseName: cls.course.name,
          courseCode: cls.course.code,
          teacherName: 'Bạn phụ trách',
          scheduleText: formatClassSchedule(cls) ?? 'Chưa xếp lịch cố định',
          roomName: cls.roomName ?? 'Chưa gán phòng',
          capacity: cls.capacity,
          enrolledCount: cls.enrollments.length,
          status: cls.status,
          members: cls.enrollments.map((e) => ({
            id: e.id,
            fullName: e.student.fullName,
            email: e.student.email,
            status: 'CONFIRMED',
          })),
        })))
        return
      }
      if (role === 'STUDENT') {
        const enrollments = await getMyEnrollments(accessToken)
        if (!active) return
        setClasses(enrollments.map((enr: MyEnrollment) => ({
          id: enr.trainingClass.id,
          code: enr.trainingClass.code,
          name: enr.trainingClass.name,
          courseName: enr.trainingClass.course.name,
          courseCode: enr.trainingClass.course.code,
          teacherName: enr.trainingClass.teacher?.fullName ?? 'Đang cập nhật',
          scheduleText: formatClassSchedule(enr.trainingClass) ?? 'Xem trong lịch học',
          roomName: enr.trainingClass.roomName ?? 'Tại cơ sở',
          capacity: 0,
          enrolledCount: null,
          status: enr.status,
          members: [],
        })))
        return
      }
      if (role === 'PARENT') {
        const children = await getMyChildren(accessToken)
        if (!active) return
        const mapped: NormalizedClass[] = children.flatMap((child: ParentChild) =>
          child.enrollments.map((enr) => ({
            id: `${child.id}:${enr.trainingClass.id}`,
            code: enr.trainingClass.code,
            name: `${enr.trainingClass.name} (${child.fullName})`,
            courseName: enr.trainingClass.course.name,
            courseCode: enr.trainingClass.course.code,
            teacherName: 'Theo lịch phân công lớp',
            scheduleText: 'Xem trong lịch học gia đình',
            roomName: 'Tại cơ sở',
            capacity: 0,
            enrolledCount: null,
            status: enr.status,
            members: [{ id: child.id, fullName: child.fullName, status: enr.status }],
          })),
        )
        setClasses(mapped)
      }
    }

    load()
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : 'Không thể tải danh sách lớp học')
      })
      .finally(() => { if (active) setLoading(false) })

    return () => { active = false }
  }, [accessToken, role])

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedId) ?? classes[0] ?? null,
    [classes, selectedId],
  )

  const filteredMembers = useMemo(() => {
    if (!selectedClass) return []
    const q = memberSearch.trim().toLocaleLowerCase('vi-VN')
    return selectedClass.members.filter((m) => {
      if (memberStatus !== 'ALL' && m.status !== memberStatus) return false
      if (!q) return true
      return `${m.fullName} ${m.email ?? ''}`.toLocaleLowerCase('vi-VN').includes(q)
    })
  }, [selectedClass, memberSearch, memberStatus])

  const tabs: Array<{ id: HubTab; label: string }> = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'members', label: role === 'STUDENT' ? 'Giáo viên & Lớp' : 'Thành viên' },
    { id: 'schedule', label: 'Lịch học' },
    { id: 'learning', label: 'Học liệu & Bài tập' },
    { id: 'attendance', label: 'Điểm danh' },
    { id: 'grades', label: 'Kết quả' },
  ]

  if (loading) return <p className="enrollments-message">Đang tải hồ sơ lớp học…</p>
  if (error) return <p className="enrollments-error" role="alert">{error}</p>
  if (!selectedClass) {
    return <EmptyState kind="classes" title="Chưa có lớp học nào trong phạm vi của bạn." />
  }

  return (
    <section className="v2-class-hub" aria-label="Hồ sơ lớp học">
      {classes.length > 1 && (
        <div className="v2-subtabs v2-subtabs-scroll" role="tablist" aria-label="Chọn lớp học">
          {classes.map((cls) => (
            <button
              key={cls.id}
              type="button"
              role="tab"
              aria-selected={cls.id === selectedClass.id}
              className={`v2-subtab${cls.id === selectedClass.id ? ' is-active' : ''}`}
              onClick={() => setSelectedId(cls.id)}
            >
              {cls.code} · {cls.name}
            </button>
          ))}
        </div>
      )}

      <header className="v2-chart-panel" style={{ marginBottom: 14 }}>
        <div className="v2-chart-panel-head">
          <div>
            <span className="code-pill">{selectedClass.code} · {selectedClass.courseCode}</span>
            <h2 style={{ margin: '6px 0 2px', fontSize: 18 }}>{selectedClass.name}</h2>
            <p className="v2-cell-muted" style={{ margin: 0 }}>{selectedClass.courseName}</p>
          </div>
          <span className="status-badge">{statusLabels[selectedClass.status] ?? selectedClass.status}</span>
        </div>
        <div className="v2-kv-grid">
          <div className="v2-kv-item"><span>Giáo viên</span><strong>{selectedClass.teacherName}</strong></div>
          <div className="v2-kv-item"><span>Lịch học</span><strong>{selectedClass.scheduleText}</strong></div>
          <div className="v2-kv-item"><span>Phòng học</span><strong>{selectedClass.roomName}</strong></div>
          {selectedClass.capacity > 0 && (
            <div className="v2-kv-item">
              <span>Sĩ số lớp</span>
              {selectedClass.enrolledCount !== null ? (
                <CapacityBar current={selectedClass.enrolledCount} max={selectedClass.capacity} unit="HV" />
              ) : (
                <strong>Tối đa {selectedClass.capacity} học viên</strong>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="v2-subtabs v2-subtabs-scroll" role="tablist" aria-label="Phân mục hồ sơ lớp học" style={{ marginBottom: 14 }}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`v2-subtab${activeTab === tab.id ? ' is-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="v2-chart-panel">
          <p className="v2-cell-muted" style={{ marginTop: 0 }}>
            Truy cập nhanh các nghiệp vụ thuộc lớp <strong>{selectedClass.code}</strong> theo quyền tài khoản hiện tại.
          </p>
          <div className="v2-inline-actions">
            <button type="button" className="v2-btn v2-btn-primary v2-btn-sm" onClick={() => onNavigate('schedule-calendar')}>Mở lịch học</button>
            <button
              type="button"
              className="v2-btn v2-btn-secondary v2-btn-sm"
              onClick={() => onNavigate(role === 'TEACHER' ? 'teacher-learning' : role === 'STUDENT' ? 'student-learning' : role === 'PARENT' ? 'parent-learning' : 'staff-learning')}
            >
              Học liệu & Bài tập
            </button>
            <button
              type="button"
              className="v2-btn v2-btn-secondary v2-btn-sm"
              onClick={() => onNavigate(role === 'TEACHER' ? 'teacher-attendance' : role === 'STUDENT' ? 'student-attendance' : role === 'PARENT' ? 'parent-attendance' : 'session-operations')}
            >
              Điểm danh
            </button>
            <button
              type="button"
              className="v2-btn v2-btn-secondary v2-btn-sm"
              onClick={() => onNavigate(role === 'TEACHER' ? 'teacher-grades' : role === 'STUDENT' ? 'student-grades' : role === 'PARENT' ? 'parent-grades' : 'staff-academic-reports')}
            >
              Kết quả học tập
            </button>
          </div>
        </div>
      )}

      {activeTab === 'members' && (
        <div className="v2-chart-panel">
          {role === 'STUDENT' ? (
            <div>
              <h3 style={{ marginTop: 0 }}>Giáo viên phụ trách</h3>
              <div className="v2-cell-media">
                <UserAvatar name={selectedClass.teacherName} size="md" />
                <div>
                  <strong>{selectedClass.teacherName}</strong>
                  <p className="v2-cell-muted" style={{ margin: 0 }}>Thông tin thành viên lớp khác được bảo vệ theo quy định quyền riêng tư.</p>
                </div>
              </div>
            </div>
          ) : selectedClass.members.length === 0 ? (
            <div>
              <EmptyState
                kind="classes"
                title={role === 'ADMIN' || role === 'TRAINING_STAFF' ? 'Xem danh sách ghi danh chi tiết theo lớp' : 'Chưa có học viên trong danh sách lớp này.'}
                description={role === 'ADMIN' || role === 'TRAINING_STAFF' ? 'Mở mục Ghi danh để duyệt, lọc trạng thái và quản lý đầy đủ thành viên của lớp.' : undefined}
                compact
              />
              {(role === 'ADMIN' || role === 'TRAINING_STAFF') && (
                <div style={{ marginTop: 12, textAlign: 'center' }}>
                  <button type="button" className="v2-btn v2-btn-primary v2-btn-sm" onClick={() => onNavigate('staff-enrollments')}>
                    Mở quản lý ghi danh lớp →
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="v2-table-toolbar">
                <div className="v2-table-search-wrap">
                  <input
                    type="search"
                    aria-label="Tìm thành viên trong lớp"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Tìm tên thành viên…"
                  />
                </div>
                <select aria-label="Lọc trạng thái thành viên" value={memberStatus} onChange={(e) => setMemberStatus(e.target.value)}>
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="CONFIRMED">Đang học</option>
                  <option value="COMPLETED">Hoàn thành</option>
                </select>
                <span className="v2-cell-muted">Tổng: {filteredMembers.length} thành viên</span>
              </div>
              <div className="v2-ops-rows">
                {filteredMembers.map((member) => (
                  <div className="v2-ops-row" key={member.id}>
                    <div className="v2-cell-media">
                      <UserAvatar name={member.fullName} size="sm" />
                      <div className="v2-ops-row-main">
                        <strong>{member.fullName}</strong>
                        {member.email && <span>{member.email}</span>}
                      </div>
                    </div>
                    <span className="status-badge status-confirmed">{statusLabels[member.status] ?? member.status}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'schedule' && (
        <div className="v2-chart-panel">
          <p><strong>Lịch học cố định:</strong> {selectedClass.scheduleText} · <strong>Phòng:</strong> {selectedClass.roomName}</p>
          <button type="button" className="v2-btn v2-btn-primary v2-btn-sm" onClick={() => onNavigate('schedule-calendar')}>
            Mở lịch học tương tác →
          </button>
        </div>
      )}

      {activeTab === 'learning' && (
        <div className="v2-chart-panel">
          <p className="v2-cell-muted">Mở không gian học liệu, bài tập và bài kiểm tra trực tuyến của lớp {selectedClass.code}.</p>
          <button
            type="button"
            className="v2-btn v2-btn-primary v2-btn-sm"
            onClick={() => onNavigate(role === 'TEACHER' ? 'teacher-learning' : role === 'STUDENT' ? 'student-learning' : role === 'PARENT' ? 'parent-learning' : 'staff-learning')}
          >
            Mở học liệu & bài tập →
          </button>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="v2-chart-panel">
          <p className="v2-cell-muted">Theo dõi và ghi nhận điểm danh các buổi học của lớp {selectedClass.code}.</p>
          <button
            type="button"
            className="v2-btn v2-btn-primary v2-btn-sm"
            onClick={() => onNavigate(role === 'TEACHER' ? 'teacher-attendance' : role === 'STUDENT' ? 'student-attendance' : role === 'PARENT' ? 'parent-attendance' : 'session-operations')}
          >
            Mở điểm danh →
          </button>
        </div>
      )}

      {activeTab === 'grades' && (
        <div className="v2-chart-panel">
          <p className="v2-cell-muted">Xem hoặc cập nhật điểm đánh giá và kết quả tổng kết của lớp {selectedClass.code}.</p>
          <button
            type="button"
            className="v2-btn v2-btn-primary v2-btn-sm"
            onClick={() => onNavigate(role === 'TEACHER' ? 'teacher-grades' : role === 'STUDENT' ? 'student-grades' : role === 'PARENT' ? 'parent-grades' : 'staff-academic-reports')}
          >
            Mở kết quả học tập →
          </button>
        </div>
      )}
    </section>
  )
}
