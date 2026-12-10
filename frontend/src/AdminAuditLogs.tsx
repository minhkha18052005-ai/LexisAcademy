import { useEffect, useMemo, useState } from 'react'
import { getAdminAuditLogs, type AdminAuditLog } from './admin'
import { Drawer } from './components/ui/Drawer'
import { EyeIcon, RefreshIcon } from './components/ui/Icons'

const roleLabels: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  TRAINING_STAFF: 'Nhân viên đào tạo',
  TEACHER: 'Giáo viên',
  STUDENT: 'Học viên',
  PARENT: 'Phụ huynh',
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function classifyAuditModule(route: string): string {
  if (route.startsWith('/admin') || route.startsWith('/users') || route.startsWith('/auth')) return 'Tài khoản & Bảo mật'
  if (route.startsWith('/payments')) return 'Học phí & Thanh toán'
  if (route.startsWith('/enrollments')) return 'Ghi danh'
  if (route.startsWith('/class-transfers')) return 'Chuyển lớp'
  if (route.startsWith('/leave-requests') || route.startsWith('/makeup-requests')) return 'Nghỉ học & Học bù'
  if (route.startsWith('/training-classes') || route.startsWith('/class-sessions') || route.startsWith('/rooms') || route.startsWith('/courses') || route.startsWith('/programs')) return 'Đào tạo & Lịch học'
  if (route.startsWith('/learning') || route.startsWith('/grades') || route.startsWith('/attendance') || route.startsWith('/certificates')) return 'Học tập & Chứng nhận'
  if (route.startsWith('/admissions')) return 'Tuyển sinh'
  if (route.startsWith('/support')) return 'Hỗ trợ'
  return 'Hệ thống'
}

export default function AdminAuditLogs({ accessToken }: { accessToken: string }) {
  const [logs, setLogs] = useState<AdminAuditLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [moduleFilter, setModuleFilter] = useState('ALL')
  const [resultFilter, setResultFilter] = useState<'ALL' | 'OK' | 'ERROR'>('ALL')
  const [selectedLog, setSelectedLog] = useState<AdminAuditLog | null>(null)

  async function refresh() {
    setIsLoading(true)
    setError('')
    try {
      setLogs(await getAdminAuditLogs(accessToken))
    } catch (caughtError) {
      setLogs([])
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải nhật ký thao tác')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getAdminAuditLogs(accessToken)
      .then((result) => { if (active) setLogs(result) })
      .catch((caughtError: unknown) => {
        if (active) setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải nhật ký thao tác')
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [accessToken])

  const moduleOptions = useMemo(
    () => Array.from(new Set(logs.map((log) => classifyAuditModule(log.route)))).sort((a, b) => a.localeCompare(b, 'vi')),
    [logs],
  )

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi')
    return logs.filter((log) => {
      if (roleFilter !== 'ALL' && (log.actorRole ?? '') !== roleFilter) return false
      if (moduleFilter !== 'ALL' && classifyAuditModule(log.route) !== moduleFilter) return false
      const isOk = log.statusCode >= 200 && log.statusCode < 300
      if (resultFilter === 'OK' && !isOk) return false
      if (resultFilter === 'ERROR' && isOk) return false
      if (!q) return true
      const haystack = `${log.actor?.fullName ?? ''} ${log.actor?.email ?? ''} ${log.httpMethod} ${log.route}`.toLocaleLowerCase('vi')
      return haystack.includes(q)
    })
  }, [logs, moduleFilter, query, resultFilter, roleFilter])

  return (
    <section className="enrollments-panel" aria-labelledby="admin-audit-title">
      <div className="enrollments-heading">
        <div>
          <h2 id="admin-audit-title">Nhật ký hoạt động</h2>
        </div>
        <button className="v2-btn v2-btn-secondary" type="button" onClick={() => void refresh()} disabled={isLoading}>
          <RefreshIcon />
          <span>{isLoading ? 'Đang tải…' : 'Làm mới'}</span>
        </button>
      </div>

      <div className="admin-account-filters">
        <label className="admin-account-search">
          <span>Tìm người thực hiện hoặc đường dẫn</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tên, email, route…"
          />
        </label>
        <label>
          <span>Vai trò</span>
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
            <option value="ALL">Tất cả vai trò</option>
            {Object.entries(roleLabels).map(([role, label]) => (
              <option key={role} value={role}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Phân hệ</span>
          <select value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)}>
            <option value="ALL">Tất cả phân hệ</option>
            {moduleOptions.map((mod) => (
              <option key={mod} value={mod}>{mod}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Kết quả</span>
          <select value={resultFilter} onChange={(event) => setResultFilter(event.target.value as 'ALL' | 'OK' | 'ERROR')}>
            <option value="ALL">Tất cả</option>
            <option value="OK">Thành công (2xx)</option>
            <option value="ERROR">Lỗi (4xx/5xx)</option>
          </select>
        </label>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}
      {isLoading ? (
        <p className="enrollments-message" role="status">Đang tải nhật ký…</p>
      ) : filteredLogs.length === 0 ? (
        <p className="enrollments-message">Không có bản ghi nhật ký phù hợp.</p>
      ) : (
        <div className="audit-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời điểm</th>
                <th>Người thực hiện</th>
                <th>Vai trò</th>
                <th>Phân hệ</th>
                <th>Hành động</th>
                <th>Kết quả</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((log) => {
                const isOk = log.statusCode >= 200 && log.statusCode < 300
                return (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDate(log.createdAt)}</td>
                    <td>
                      <strong>{log.actor?.fullName ?? 'Không rõ'}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.actor?.email ?? '—'}</div>
                    </td>
                    <td>{roleLabels[log.actorRole ?? ''] ?? '—'}</td>
                    <td>{classifyAuditModule(log.route)}</td>
                    <td>
                      <code className={`v2-http-badge is-${log.httpMethod.toLowerCase()}`}>{log.httpMethod}</code>
                      <span>{log.route}</span>
                    </td>
                    <td>
                      <span className={`status-badge ${isOk ? 'status-confirmed' : 'status-failed'}`}>
                        HTTP {log.statusCode}
                      </span>
                    </td>
                    <td>
                      <button
                        className="v2-btn v2-btn-icon v2-btn-secondary"
                        type="button"
                        aria-label="Xem chi tiết nhật ký"
                        title="Xem chi tiết"
                        onClick={() => setSelectedLog(log)}
                      >
                        <EyeIcon />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="admin-audit-limit">
        Hiển thị {filteredLogs.length} / {logs.length} thao tác gần nhất (lịch sử nhật ký chỉ đọc, không lưu mật khẩu hay token).
      </p>

      <Drawer
        open={selectedLog !== null}
        title="Chi tiết nhật ký hoạt động"
        subtitle={selectedLog ? `${classifyAuditModule(selectedLog.route)} · ${formatDate(selectedLog.createdAt)}` : undefined}
        onClose={() => setSelectedLog(null)}
        footer={
          <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setSelectedLog(null)}>
            Đóng
          </button>
        }
      >
        {selectedLog && (
          <>
            <div className="v2-kv-grid">
              <div className="v2-kv-item">
                <span>Người thực hiện</span>
                <strong>{selectedLog.actor?.fullName ?? 'Không xác định'}</strong>
              </div>
              <div className="v2-kv-item">
                <span>Vai trò</span>
                <strong>{roleLabels[selectedLog.actorRole ?? ''] ?? 'Không rõ'}</strong>
              </div>
              <div className="v2-kv-item full">
                <span>Email</span>
                <strong>{selectedLog.actor?.email ?? '—'}</strong>
              </div>
              <div className="v2-kv-item">
                <span>Phân hệ</span>
                <strong>{classifyAuditModule(selectedLog.route)}</strong>
              </div>
              <div className="v2-kv-item">
                <span>Mã kết quả</span>
                <strong>HTTP {selectedLog.statusCode}</strong>
              </div>
              <div className="v2-kv-item full">
                <span>Phương thức & Đường dẫn</span>
                <code>{selectedLog.httpMethod} {selectedLog.route}</code>
              </div>
              <div className="v2-kv-item full">
                <span>Thời điểm ghi nhận</span>
                <strong>{formatDate(selectedLog.createdAt)}</strong>
              </div>
            </div>
            <p className="vietqr-note">
              Nhật ký thao tác là lịch sử chỉ đọc. Mật khẩu và thông tin xác thực nhạy cảm không bao giờ được lưu trong nhật ký.
            </p>
          </>
        )}
      </Drawer>
    </section>
  )
}
