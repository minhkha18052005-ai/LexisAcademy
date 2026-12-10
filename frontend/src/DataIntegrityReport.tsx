import { useEffect, useMemo, useState } from 'react'
import { LEXIS_CENTER_CONFIG } from './centerConfig'
import { downloadCsv } from './csv'
import type { PortalPage } from './portalFeatures'
import {
  getDataIntegrityReport,
  getTuitionBalancesReport,
  type DataIntegrityReport as DataIntegrityReportData,
  type TuitionBalanceItem,
} from './reports'
import {
  getManagedTrainingClassPage,
  type ManagedTrainingClass,
} from './trainingClasses'

type QualitySeverity = 'CRITICAL' | 'ACTION' | 'WARNING' | 'INFO'

type QualityIssue = {
  id: string
  severity: QualitySeverity
  category: string
  title: string
  detail: string
  actionPage?: PortalPage
  actionLabel?: string
}

const severityMeta: Record<QualitySeverity, { label: string; className: string }> = {
  CRITICAL: { label: 'Nghiêm trọng', className: 'v2-severity-critical' },
  ACTION: { label: 'Cần xử lý', className: 'v2-severity-action' },
  WARNING: { label: 'Cảnh báo', className: 'v2-severity-warning' },
  INFO: { label: 'Thông tin', className: 'v2-severity-info' },
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

function formatDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

function formatVnd(value: string | null) {
  if (!value) return '0 ₫'
  const num = Number(value)
  if (!Number.isFinite(num)) return value
  return `${new Intl.NumberFormat('vi-VN').format(num)} ₫`
}

export default function DataIntegrityReport({
  accessToken,
  onNavigate,
}: {
  accessToken: string
  onNavigate?: (page: PortalPage) => void
}) {
  const [report, setReport] = useState<DataIntegrityReportData | null>(null)
  const [classes, setClasses] = useState<ManagedTrainingClass[]>([])
  const [tuitionItems, setTuitionItems] = useState<TuitionBalanceItem[]>([])
  const [severityFilter, setSeverityFilter] = useState<'ALL' | QualitySeverity>('ALL')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let isActive = true
    Promise.all([
      getDataIntegrityReport(accessToken),
      getManagedTrainingClassPage(accessToken, { page: 1, pageSize: 100 }).catch(() => null),
      getTuitionBalancesReport(accessToken, { page: 1, pageSize: 100 }).catch(() => null),
    ])
      .then(([integrityResult, classPage, tuitionReport]) => {
        if (!isActive) return
        setReport(integrityResult)
        setClasses(classPage?.items ?? [])
        setTuitionItems(tuitionReport?.items ?? [])
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Không thể kiểm tra tính toàn vẹn dữ liệu',
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [accessToken, refreshKey])

  const qualityIssues = useMemo<QualityIssue[]>(() => {
    const list: QualityIssue[] = []

    if (report) {
      for (const group of report.groups) {
        list.push({
          id: `dup-${group.trainingClassId}-${group.sessionDate}`,
          severity: 'CRITICAL',
          category: 'Buổi học trùng',
          title: `${group.classCode} · ${group.className} có ${group.sessionCount} buổi ngày ${formatDate(group.sessionDate)}`,
          detail: 'Phát hiện nhiều buổi học trong cùng ngày cho một lớp. Cần kiểm tra trước khi điểm danh.',
          actionPage: 'session-operations',
          actionLabel: 'Mở vận hành buổi học',
        })
      }
    }

    for (const cls of classes) {
      const isOperational = cls.status === 'OPEN' || cls.status === 'IN_PROGRESS'
      if (cls.capacity > LEXIS_CENTER_CONFIG.maxClassCapacity) {
        list.push({
          id: `cap-center-${cls.id}`,
          severity: 'CRITICAL',
          category: 'Sĩ số lớp',
          title: `${cls.code} vượt giới hạn tối đa ${LEXIS_CENTER_CONFIG.maxClassCapacity} học viên/lớp`,
          detail: `Sĩ số cấu hình hiện tại là ${cls.capacity}. Cần điều chỉnh về tối đa ${LEXIS_CENTER_CONFIG.maxClassCapacity}.`,
          actionPage: 'staff-classes',
          actionLabel: 'Điều chỉnh lớp học',
        })
      }
      if (cls.room && cls.capacity > cls.room.capacity) {
        list.push({
          id: `cap-room-${cls.id}`,
          severity: 'CRITICAL',
          category: 'Sức chứa phòng',
          title: `${cls.code} có sĩ số (${cls.capacity}) lớn hơn phòng ${cls.room.code} (${cls.room.capacity})`,
          detail: 'Sĩ số lớp vượt sức chứa thực tế của phòng học đang gán.',
          actionPage: 'staff-classes',
          actionLabel: 'Mở quản lý lớp',
        })
      }
      if (isOperational && !cls.teacher) {
        list.push({
          id: `no-teacher-${cls.id}`,
          severity: 'ACTION',
          category: 'Phân công giáo viên',
          title: `${cls.code} · ${cls.name} chưa có giáo viên phụ trách`,
          detail: `Lớp đang ở trạng thái ${cls.status === 'OPEN' ? 'Đang mở đăng ký' : 'Đang học'} nhưng chưa gán giáo viên.`,
          actionPage: 'staff-classes',
          actionLabel: 'Gán giáo viên',
        })
      }
      if (isOperational && !cls.room && !cls.roomName) {
        list.push({
          id: `no-room-${cls.id}`,
          severity: 'ACTION',
          category: 'Phòng học',
          title: `${cls.code} · ${cls.name} chưa được gán phòng học`,
          detail: 'Cần gán phòng học vật lý để đồng bộ lịch học và kiểm soát sức chứa.',
          actionPage: 'staff-classes',
          actionLabel: 'Gán phòng học',
        })
      }
      if (isOperational && (!cls.weekday || !cls.startTime || !cls.endTime)) {
        list.push({
          id: `no-schedule-${cls.id}`,
          severity: 'WARNING',
          category: 'Lịch học',
          title: `${cls.code} chưa cấu hình đầy đủ khung giờ học định kỳ`,
          detail: 'Thiếu thứ trong tuần hoặc giờ bắt đầu/kết thúc.',
          actionPage: 'staff-classes',
          actionLabel: 'Cập nhật lịch',
        })
      }
      if (cls.status === 'PLANNED') {
        list.push({
          id: `planned-${cls.id}`,
          severity: 'INFO',
          category: 'Kế hoạch mở lớp',
          title: `${cls.code} · ${cls.name} đang ở trạng thái Dự kiến`,
          detail: `Khai giảng dự kiến ${formatDate(cls.startDate.slice(0, 10))}.`,
          actionPage: 'staff-classes',
          actionLabel: 'Xem lớp',
        })
      }
    }

    const unmatchedCount = tuitionItems.filter((item) => item.unmatchedPaymentCount > 0).length
    if (unmatchedCount > 0) {
      list.push({
        id: 'tuition-unmatched',
        severity: 'ACTION',
        category: 'Đối soát tài chính',
        title: `${unmatchedCount} ghi danh có phiếu thu chưa khớp loại tiền/đối soát`,
        detail: 'Cần rà soát lịch sử thanh toán để tránh sai lệch công nợ học viên.',
        actionPage: 'staff-tuition-balances',
        actionLabel: 'Mở đối soát công nợ',
      })
    }

    const unverifiedTuitionCount = tuitionItems.filter((item) => item.baseTuition === null).length
    if (unverifiedTuitionCount > 0) {
      list.push({
        id: 'tuition-unverified',
        severity: 'ACTION',
        category: 'Học phí gốc',
        title: `${unverifiedTuitionCount} ghi danh chưa chốt học phí chuẩn VND`,
        detail: 'Cần xác nhận học phí cho ghi danh lịch sử để tính chính xác công nợ.',
        actionPage: 'staff-tuition-balances',
        actionLabel: 'Xác nhận học phí',
      })
    }

    const outstandingItems = tuitionItems.filter((item) => Number(item.outstandingAmount ?? 0) > 0)
    if (outstandingItems.length > 0) {
      const totalOutstanding = outstandingItems.reduce(
        (sum, item) => sum + Number(item.outstandingAmount ?? 0),
        0,
      )
      list.push({
        id: 'tuition-outstanding',
        severity: 'WARNING',
        category: 'Công nợ học phí',
        title: `${outstandingItems.length} ghi danh còn công nợ chưa thanh toán đủ`,
        detail: `Tổng công nợ ghi nhận trên mẫu hiện tại: ${formatVnd(String(totalOutstanding))}.`,
        actionPage: 'staff-payments',
        actionLabel: 'Mở thu học phí',
      })
    }

    return list
  }, [report, classes, tuitionItems])

  const counts = useMemo(() => {
    const map: Record<QualitySeverity, number> = {
      CRITICAL: 0,
      ACTION: 0,
      WARNING: 0,
      INFO: 0,
    }
    for (const issue of qualityIssues) map[issue.severity] += 1
    return map
  }, [qualityIssues])

  const filteredIssues = severityFilter === 'ALL'
    ? qualityIssues
    : qualityIssues.filter((issue) => issue.severity === severityFilter)

  function refreshReport() {
    setIsLoading(true)
    setError('')
    setReport(null)
    setRefreshKey((current) => current + 1)
  }

  function exportReport() {
    if (!report || report.groups.length === 0) return
    const headers = [
      'Mã lớp',
      'Tên lớp',
      'Ngày học',
      'Số buổi trùng trong ngày',
      'Mã buổi',
      'Chủ đề',
      'Thời điểm tạo',
      'Số lượt điểm danh',
      'Có mặt',
      'Trễ',
      'Vắng',
      'Có phép',
      'Chưa điểm danh',
    ]
    const rows = report.groups.flatMap((group) =>
      group.sessions.map((session) => [
        group.classCode,
        group.className,
        group.sessionDate,
        group.sessionCount,
        session.id,
        session.topic ?? '',
        session.createdAt,
        session.attendanceRecordCount,
        session.attendanceStatusCounts.present,
        session.attendanceStatusCounts.late,
        session.attendanceStatusCounts.absent,
        session.attendanceStatusCounts.excused,
        session.attendanceStatusCounts.unmarked,
      ]),
    )
    downloadCsv('kiem-tra-buoi-hoc-trung.csv', headers, rows)
  }

  return (
    <section className="enrollments-panel" aria-labelledby="data-integrity-title">
      <div className="enrollments-heading">
        <div>
          <h2 id="data-integrity-title">Trung tâm kiểm soát chất lượng dữ liệu</h2>
        </div>
        <div className="integrity-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={exportReport}
            disabled={!report || report.groups.length === 0 || isLoading}
          >
            Xuất CSV buổi trùng
          </button>
          <button
            className="secondary-button"
            type="button"
            onClick={refreshReport}
            disabled={isLoading}
          >
            Làm mới
          </button>
        </div>
      </div>

      <p className="enrollments-message">
        Tổng hợp bất thường theo mức độ ưu tiên (chỉ đọc, không tự ý sửa hoặc xóa bản ghi).
      </p>

      {error && <p className="enrollments-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="enrollments-message" role="status">Đang kiểm tra dữ liệu…</p>
      ) : report && (
        <>
          <div className="admin-metric-grid payment-report-metrics v2-metric-grid-4" aria-label="Tổng quan kiểm tra dữ liệu">
            <article className={`admin-metric${counts.CRITICAL > 0 ? ' is-critical' : ''}`}>
              <span>Nghiêm trọng</span>
              <strong>{counts.CRITICAL}</strong>
            </article>
            <article className={`admin-metric${counts.ACTION > 0 ? ' is-action' : ''}`}>
              <span>Cần xử lý</span>
              <strong>{counts.ACTION}</strong>
            </article>
            <article className={`admin-metric${counts.WARNING > 0 ? ' is-warning' : ''}`}>
              <span>Cảnh báo</span>
              <strong>{counts.WARNING}</strong>
            </article>
            <article className={`admin-metric${report.summary.duplicateDateCount > 0 ? ' is-critical' : ''}`}>
              <span>Lớp/ngày có buổi trùng</span>
              <strong>{report.summary.duplicateDateCount}</strong>
            </article>
          </div>

          <div className="v2-subtabs" role="tablist" aria-label="Lọc mức độ kiểm soát dữ liệu">
            <button
              type="button"
              role="tab"
              aria-selected={severityFilter === 'ALL'}
              className={`v2-subtab${severityFilter === 'ALL' ? ' is-active' : ''}`}
              onClick={() => setSeverityFilter('ALL')}
            >
              Tất cả <span className="v2-subtab-count">{qualityIssues.length}</span>
            </button>
            {(Object.keys(severityMeta) as QualitySeverity[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={severityFilter === key}
                className={`v2-subtab${severityFilter === key ? ' is-active' : ''}`}
                onClick={() => setSeverityFilter(key)}
              >
                {severityMeta[key].label} <span className="v2-subtab-count">{counts[key]}</span>
              </button>
            ))}
          </div>

          {filteredIssues.length === 0 ? (
            <p className="integrity-clear" role="status">
              Không phát hiện vấn đề nào trong nhóm lọc hiện tại.
            </p>
          ) : (
            <div className="v2-quality-list" aria-label="Danh sách cảnh báo dữ liệu">
              {filteredIssues.map((issue) => (
                <article className="v2-quality-row" key={issue.id}>
                  <div className="v2-quality-row-copy">
                    <div className="v2-quality-row-top">
                      <span className={`v2-severity-pill ${severityMeta[issue.severity].className}`}>
                        {severityMeta[issue.severity].label}
                      </span>
                      <span className="feature-group-badge">{issue.category}</span>
                      <strong>{issue.title}</strong>
                    </div>
                    <p>{issue.detail}</p>
                  </div>
                  {onNavigate && issue.actionPage && (
                    <button
                      type="button"
                      className="v2-btn v2-btn-secondary v2-btn-sm"
                      onClick={() => onNavigate(issue.actionPage!)}
                    >
                      {issue.actionLabel ?? 'Mở để xử lý'} →
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}

          {report.groups.length === 0 ? (
            <p className="integrity-clear" role="status" style={{ marginTop: 14 }}>
              Không phát hiện buổi học trùng lớp/ngày.
            </p>
          ) : (
            <div className="integrity-results" aria-label="Các nhóm buổi học trùng" style={{ marginTop: 16 }}>
              <p className="integrity-warning" role="status">
                Có dữ liệu lịch sử buổi học trùng cần nhân viên rà soát. Không có bản ghi nào bị thay đổi.
              </p>
              {report.groups.map((group) => (
                <article className="integrity-group" key={`${group.trainingClassId}-${group.sessionDate}`}>
                  <div className="integrity-group-heading">
                    <div>
                      <strong>{group.classCode} · {group.className}</strong>
                      <span>Ngày {formatDate(group.sessionDate)}</span>
                    </div>
                    <span className="enrollment-count">{group.sessionCount} buổi</span>
                  </div>
                  <ul className="integrity-session-list">
                    {group.sessions.map((session) => (
                      <li key={session.id}>
                        <div>
                          <strong>{session.topic?.trim() || 'Chưa có chủ đề'}</strong>
                          <span>Mã buổi: <code>{session.id}</code></span>
                          <span>Tạo lúc {formatDateTime(session.createdAt)}</span>
                          <span>
                            Điểm danh: {session.attendanceStatusCounts.present} có mặt ·{' '}
                            {session.attendanceStatusCounts.late} trễ ·{' '}
                            {session.attendanceStatusCounts.absent} vắng ·{' '}
                            {session.attendanceStatusCounts.excused} có phép ·{' '}
                            {session.attendanceStatusCounts.unmarked} chưa điểm danh
                          </span>
                        </div>
                        <span>{session.attendanceRecordCount} lượt điểm danh</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
