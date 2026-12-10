import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATIONS_CHANGED_EVENT,
  notificationTarget,
  type NotificationItem,
} from './notifications'
import type { PortalPage } from './portalFeatures'

type Props = {
  accessToken: string
  allowedPages?: readonly PortalPage[]
  onNavigate: (page: PortalPage) => void
}

function formatShortTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export default function NotificationBell({ accessToken, allowedPages = [], onNavigate }: Props) {
  const [unreadCount, setUnreadCount] = useState(0)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [tab, setTab] = useState<'all' | 'unread'>('all')
  const [isLoading, setIsLoading] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const refreshUnreadCount = useCallback(() => {
    getNotifications(accessToken, 1, 1)
      .then((result) => {
        setUnreadCount(result.unreadCount)
        setError('')
      })
      .catch(() => setError('Không tải được số thông báo chưa đọc.'))
  }, [accessToken])

  useEffect(() => {
    refreshUnreadCount()
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refreshUnreadCount)
    window.addEventListener('focus', refreshUnreadCount)
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refreshUnreadCount)
      window.removeEventListener('focus', refreshUnreadCount)
    }
  }, [refreshUnreadCount])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    void getNotifications(accessToken, 1, 8, tab === 'unread')
      .then((result) => {
        if (!active) return
        setItems(result.items)
        setUnreadCount(result.unreadCount)
        setError('')
      })
      .catch(() => {
        if (active) setError('Không tải được danh sách thông báo.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [accessToken, isOpen, tab])

  useEffect(() => {
    if (!isOpen) return
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [isOpen])

  async function handleSelectItem(item: NotificationItem) {
    if (!item.readAt) {
      try {
        await markNotificationRead(accessToken, item.id)
        setItems((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry,
          ),
        )
        setUnreadCount((count) => Math.max(0, count - 1))
      } catch {
        // Keep navigating even if marking read fails silently
      }
    }
    const target = notificationTarget(item.href, allowedPages)
    setIsOpen(false)
    onNavigate(target ?? 'notifications')
  }

  async function handleMarkAllRead() {
    setIsBusy(true)
    try {
      await markAllNotificationsRead(accessToken)
      setUnreadCount(0)
      if (tab === 'unread') {
        setItems([])
      } else {
        const now = new Date().toISOString()
        setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? now })))
      }
    } catch {
      setError('Không thể đánh dấu đã đọc tất cả thông báo.')
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <div className="v2-notif-wrap" ref={containerRef}>
      <button
        className="notification-bell"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={error || (unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Thông báo')}
        title={error || 'Thông báo'}
        onClick={() => setIsOpen((open) => {
          const next = !open
          if (next) setIsLoading(true)
          return next
        })}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        <span>Thông báo</span>
        {unreadCount > 0 && <span className="notification-bell-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>

      {isOpen && (
        <div
          className="v2-notif-popover"
          role="dialog"
          aria-label="Trung tâm thông báo"
        >
          <div className="v2-notif-popover-header">
            <div className="v2-notif-title-row">
              <strong>Thông báo</strong>
              {unreadCount > 0 && <span className="v2-notif-pill">{unreadCount} chưa đọc</span>}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="v2-notif-text-action"
                disabled={isBusy}
                onClick={handleMarkAllRead}
              >
                Đọc tất cả
              </button>
            )}
          </div>

          <div className="v2-notif-tabs" role="tablist" aria-label="Bộ lọc thông báo">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'}
              className={`v2-notif-tab${tab === 'all' ? ' is-active' : ''}`}
              onClick={() => { setIsLoading(true); setTab('all') }}
            >
              Tất cả
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'unread'}
              className={`v2-notif-tab${tab === 'unread' ? ' is-active' : ''}`}
              onClick={() => { setIsLoading(true); setTab('unread') }}
            >
              Chưa đọc
            </button>
          </div>

          <div className="v2-notif-body">
            {error && <p className="v2-notif-empty" role="alert">{error}</p>}
            {isLoading ? (
              <p className="v2-notif-empty">Đang tải thông báo…</p>
            ) : items.length === 0 ? (
              <p className="v2-notif-empty">
                {tab === 'unread' ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo nào.'}
              </p>
            ) : (
              <ul className="v2-notif-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`v2-notif-item${!item.readAt ? ' is-unread' : ''}`}
                      onClick={() => { void handleSelectItem(item) }}
                    >
                      <span className={`v2-notif-dot${!item.readAt ? ' is-visible' : ''}`} aria-hidden="true" />
                      <span className="v2-notif-copy">
                        <strong>{item.title}</strong>
                        <small>{item.message}</small>
                        <time dateTime={item.createdAt}>{formatShortTime(item.createdAt)}</time>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="v2-notif-footer">
            <button
              type="button"
              className="v2-notif-footer-btn"
              onClick={() => {
                setIsOpen(false)
                onNavigate('notifications')
              }}
            >
              Xem toàn bộ thông báo →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
