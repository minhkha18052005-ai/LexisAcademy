import { useEffect, useState } from 'react'
import {
  getNotificationPreferences,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationTarget,
  NOTIFICATIONS_CHANGED_EVENT,
  updateNotificationPreference,
  type NotificationItem,
  type NotificationPage,
  type NotificationPreference,
  type NotificationType,
} from './notifications'
import type { PortalPage } from './portalFeatures'

type Props = {
  accessToken: string
  allowedPages: readonly PortalPage[]
  onNavigate: (page: PortalPage) => void
}

const typeLabels: Record<NotificationType, string> = {
  ENROLLMENT_REQUESTED: 'Yêu cầu ghi danh',
  ENROLLMENT_CONFIRMED: 'Ghi danh được xác nhận',
  ENROLLMENT_REJECTED: 'Ghi danh bị từ chối',
  ENROLLMENT_CANCELLED: 'Ghi danh đã hủy',
  PAYMENT_REQUESTED: 'Phiếu học phí mới',
  PAYMENT_RECORDED: 'Học phí đã ghi nhận',
  ATTENDANCE_UPDATED: 'Điểm danh cập nhật',
  GRADE_UPDATED: 'Kết quả học tập cập nhật',
  CLASS_ASSIGNMENT_UPDATED: 'Phân công lớp',
  LEAVE_REQUESTED: 'Đơn xin nghỉ học mới',
  LEAVE_APPROVED: 'Đơn xin nghỉ học được duyệt',
  LEAVE_REJECTED: 'Đơn xin nghỉ học chưa được duyệt',
  CLASS_TRANSFER_REQUESTED: 'Yêu cầu chuyển lớp mới',
  CLASS_TRANSFER_DECIDED: 'Kết quả chuyển lớp',
  LEARNING_MATERIAL_PUBLISHED: 'Tài liệu học tập mới',
  ASSIGNMENT_PUBLISHED: 'Bài tập mới',
  ASSIGNMENT_SUBMITTED: 'Bài tập đã nộp',
  QUIZ_PUBLISHED: 'Bài kiểm tra mới',
  QUIZ_SUBMITTED: 'Bài kiểm tra đã hoàn thành',
  CLASS_SESSION_UPDATED: 'Lịch buổi học thay đổi',
  CLASS_SESSION_CANCELLED: 'Buổi học bị hủy',
  SESSION_CHANGE_REQUESTED: 'Đề xuất đổi lịch buổi học',
  SESSION_CHANGE_DECIDED: 'Kết quả đề xuất đổi lịch',
  MAKEUP_REQUESTED: 'Yêu cầu học bù mới',
  MAKEUP_DECIDED: 'Kết quả yêu cầu học bù',
  MAKEUP_COMPLETED: 'Hoàn thành buổi học bù',
  SUPPORT_TICKET_CREATED: 'Yêu cầu hỗ trợ mới',
  SUPPORT_TICKET_UPDATED: 'Cập nhật yêu cầu hỗ trợ',
}

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Thời điểm không hợp lệ'
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export default function NotificationsInbox({ accessToken, allowedPages, onNavigate }: Props) {
  const [data, setData] = useState<NotificationPage | null>(null)
  const [preferences, setPreferences] = useState<NotificationPreference[]>([])
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [inbox, savedPreferences] = await Promise.all([
        getNotifications(accessToken, page, 20, unreadOnly),
        getNotificationPreferences(accessToken),
      ])
      setData(inbox)
      setPreferences(savedPreferences)
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải thông báo.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void load() }, 0)
    const handleChanged = () => { void load() }
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged)
    return () => {
      window.clearTimeout(initialLoad)
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged)
    }
    // Load is scoped to the active identity and inbox filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, page, unreadOnly])

  async function markRead(item: NotificationItem) {
    if (item.readAt) return
    setBusyId(item.id)
    try {
      await markNotificationRead(accessToken, item.id)
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể đánh dấu đã đọc.')
    } finally {
      setBusyId('')
    }
  }

  async function markAllRead() {
    setBusyId('all')
    setNotice('')
    try {
      const result = await markAllNotificationsRead(accessToken)
      setNotice(`Đã đánh dấu ${result.updatedCount} thông báo là đã đọc.`)
      await load()
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể cập nhật trạng thái thông báo.')
    } finally {
      setBusyId('')
    }
  }

  async function openNotification(item: NotificationItem) {
    const target = notificationTarget(item.href, allowedPages)
    await markRead(item)
    if (target) onNavigate(target)
  }

  async function togglePreference(preference: NotificationPreference) {
    const next = { ...preference, enabled: !preference.enabled }
    setPreferences((current) => current.map((item) => item.type === next.type ? next : item))
    setError('')
    try {
      const saved = await updateNotificationPreference(accessToken, next)
      setPreferences(saved)
    } catch (caughtError) {
      setPreferences((current) => current.map((item) => item.type === preference.type ? preference : item))
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể lưu tùy chọn thông báo.')
    }
  }

  return (
    <section className="notifications-inbox" aria-label="Hộp thông báo">
      <div className="notifications-toolbar">
        <div>
          {data && <p className="notifications-summary">{data.unreadCount} chưa đọc · {data.total} tất cả</p>}
        </div>
        <div className="action-center-heading-actions">
          <label className="notifications-filter">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(event) => { setUnreadOnly(event.target.checked); setPage(1) }}
            />
            Chỉ chưa đọc
          </label>
          <button className="secondary-button" type="button" disabled={!data?.unreadCount || busyId !== ''} onClick={() => void markAllRead()}>
            {busyId === 'all' ? 'Đang cập nhật…' : 'Đánh dấu tất cả đã đọc'}
          </button>
          <button className="secondary-button" type="button" disabled={loading} onClick={() => void load()}>
            Làm mới
          </button>
        </div>
      </div>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="error-message" role="alert">{error}</p>}
      {loading ? (
        <p className="notifications-empty" role="status">Đang tải thông báo…</p>
      ) : data?.items.length ? (
        <ul className="notifications-list">
          {data.items.map((item) => {
            const target = notificationTarget(item.href, allowedPages)
            return (
              <li className={`notification-item${item.readAt ? '' : ' is-unread'}`} key={item.id}>
                <div className="notification-item-copy">
                  <div className="notification-item-heading">
                    <span className="notification-type-label">{typeLabels[item.type]}</span>
                    {!item.readAt && <span className="notification-unread-dot" aria-label="Chưa đọc" />}
                    <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                  </div>
                  <strong>{item.title}</strong>
                  <p>{item.message}</p>
                </div>
                <div className="notification-item-actions">
                  {target && (
                    <button className="secondary-button" type="button" onClick={() => void openNotification(item)}>
                      Mở chức năng
                    </button>
                  )}
                  {!item.readAt && (
                    <button className="text-button" type="button" disabled={busyId === item.id} onClick={() => void markRead(item)}>
                      {busyId === item.id ? 'Đang lưu…' : 'Đánh dấu đã đọc'}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="notifications-empty">{unreadOnly ? 'Bạn đã đọc hết thông báo.' : 'Chưa có thông báo nào.'}</p>
      )}

      {data && data.totalPages > 1 && (
        <nav className="notifications-pagination" aria-label="Phân trang thông báo">
          <button className="secondary-button" type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Trước</button>
          <span>Trang {data.page}/{data.totalPages}</span>
          <button className="secondary-button" type="button" disabled={page >= data.totalPages || loading} onClick={() => setPage((current) => current + 1)}>Sau</button>
        </nav>
      )}

      <details className="notification-preferences">
        <summary>Tùy chọn nhận thông báo</summary>
        <p>Tắt một loại thông báo sẽ chỉ ẩn các thông báo mới thuộc loại đó.</p>
        <ul>
          {preferences.map((preference) => (
            <li key={preference.type}>
              <label>
                <input type="checkbox" checked={preference.enabled} onChange={() => void togglePreference(preference)} />
                {typeLabels[preference.type]}
              </label>
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}
